import { CUENTAS_ROLES, PERMISOS, hasAnyRole, useAuthStore, usePuedeFuncion, usePermisos } from '@/features/auth'
import { etiquetaContable, presentacionSolicitudPlantilla } from '@/features/contabilidad/lib/etiquetas'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { consultarCorte, errorCorte, mensajeMatrizCorte } from '@/features/contabilidad/api/corte.api'
import { CODIGO_CORTE, diferencias, estadosCorte } from '@/features/contabilidad/api/corte.contract'
import { IdentificacionPlan, ManifiestoCorte } from '@/features/contabilidad/components/ManifiestoCorte'
import { ResumenNumeracion } from '@/features/organizacion/components/ResumenNumeracion'
import { Link, useParams } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import { comentarioObligatorio, comentarioSchema, type Accion } from '@/features/aprobaciones/api/aprobaciones.contract'
import { useClaveAprobaciones, useContextoCorte, useDetalleAprobacion, useResolverAprobacion } from '@/features/aprobaciones/hooks/useAprobaciones'
import { desgloseReverso, esLimiteOperacion, esPagoJudicial, esReversoTransaccion, objetivoLimiteOperacion, objetivoPagoJudicial, presentacionCancelacionParametro, presentacionLimiteEfectivo, presentacionLimiteOperacion, presentacionLevantamientoJudicial, presentacionPagoJudicial, presentacionReverso, responsable, reversoSinDetalle, valorProgramadoCancelacion } from '@/features/aprobaciones/lib/presentacion'
import { ArrowLeft } from 'lucide-react'
import { Aviso, Badge, Button, Cargando, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Label, TablaPiezas, type FilaPiezas } from '@/shared/ui'
import { ComparadorCambios } from '@/shared/ui/comparador-cambios'
import { toApiError } from '@/shared/api'
import { ErrorApi } from '@/shared/ui/error-api'
import { LineaDeTiempo } from '@/shared/ui/linea-de-tiempo'
import { ResumenCambioProducto } from '@/features/organizacion'

const etiquetas: Record<Accion, string> = { aprobar: 'Aprobar', rechazar: 'Rechazar', cancelar: 'Cancelar solicitud', revocar: 'Revocar corte' }
export function DetalleAprobacionPage() {
  const id = Number(useParams().idSolicitud)
  const usuario = useAuthStore(s => s.user)
  return <DetalleAprobacion key={JSON.stringify([id, usuario?.idUsuario, usuario?.idOrganizacion, usuario?.idAgencia])} id={id} />
}

function DetalleAprobacion({ id }: { id: number }) {
  const permisos = usePermisos()
  const puedeConsultarPlantilla = usePuedeFuncion('contabilidad.plantillas.consultar', permisos.includes(PERMISOS.plantillasEditar))
  const detalle = useDetalleAprobacion(id)
  const esCorte = detalle.data?.codigoTransaccion === CODIGO_CORTE
  const contextoCorte = useContextoCorte(esCorte)
  const usuario = useAuthStore(s => s.user)
  const clave = useClaveAprobaciones()
  const puedeRevisarCorte = permisos.includes(PERMISOS.corteAprobar)
  const puedeGestionarCorte = contextoCorte.esMatriz && permisos.includes(PERMISOS.corteAcceder)
  const idPlan = esCorte ? detalle.data?.idObjetivo : undefined
  const plan = useQuery({
    queryKey: [...clave, 'manifiesto-corte', id, idPlan],
    queryFn: ({ signal }) => consultarCorte(idPlan!, signal),
    enabled: Boolean(idPlan) && !detalle.isError && puedeGestionarCorte && puedeRevisarCorte,
    retry: false,
    gcTime: 0,
  })
  const resolver = useResolverAprobacion(id, detalle.data?.codigoTransaccion)
  const [accion, setAccion] = useState<Accion | null>(null)
  const [mensaje, setMensaje] = useState('')
  const [verificar, setVerificar] = useState<'estado' | 'recuperacion' | null>(null)
  const form = useForm<{ comentario: string }>({ resolver: zodResolver(comentarioSchema(accion ?? 'aprobar', esCorte)), defaultValues: { comentario: '' } })
  if (!Number.isSafeInteger(id) || id < 1) return <Aviso tono="error">El número de solicitud no es válido.</Aviso>
  if (detalle.isPending) return <Cargando texto="Cargando solicitud..." />
  const errorMatriz = [detalle.error, plan.error, resolver.error].some(error =>
    error && toApiError(error).code === 'ACCESO_EXCLUSIVO_MATRIZ')
  if (errorMatriz) return <Aviso tono="error">{mensajeMatrizCorte}</Aviso>
  if (detalle.isError) return <ErrorApi error={detalle.error} reintentar={() => void detalle.refetch()} />
  const s = detalle.data
  if (esCorte && contextoCorte.pendiente) return <Cargando texto="Verificando agencia operativa..." />
  if (esCorte && !contextoCorte.esMatriz) return <Aviso tono="error">{mensajeMatrizCorte}</Aviso>
  if (esCorte && !puedeGestionarCorte) return <Aviso tono="error">Se requiere el rol CONTADOR y permiso de corte contable.</Aviso>
  const manifiesto = plan.isSuccess ? plan.data : undefined
  const diferenciasPlan = manifiesto ? diferencias(manifiesto.manifiesto) : []
  const puedeAprobar = s.puedeAprobar && (!esCorte || (puedeRevisarCorte && manifiesto && diferenciasPlan.length === 0))
  const puedeRechazar = s.puedeRechazar && (!esCorte || puedeRevisarCorte)
  const puedeCancelar = s.puedeCancelar && (!esCorte || permisos.includes(PERMISOS.cortePreparar))
  const puedeRevocar = esCorte && puedeRevisarCorte && s.estado === 'Aprobada' && Boolean(usuario?.idUsuario) && s.solicitante.sujeto !== usuario?.idUsuario
  const esPlantilla = s.codigoTransaccion === 'CON-PLANTILLA' || s.tipoObjetivo === 'PlantillaAsiento'
  const esCancelacionParametro = s.codigoTransaccion === 'PAR-CANCELAR' && s.tipoObjetivo === 'Parametro'
  const valorCancelacion = esCancelacionParametro ? valorProgramadoCancelacion(s.antes) : null
  const esLimiteCaja = s.codigoTransaccion === 'PAR-EDITAR' && s.tipoObjetivo === 'CajaFisica'
  const esReverso = esReversoTransaccion(s)
  const efectivoReverso = esReverso ? desgloseReverso(s.despues) : null
  const pagoJudicial = esPagoJudicial(s)
  const levantamientoJudicial = s.codigoTransaccion === 'CTA-LIBERACION' && s.tipoObjetivo === 'Retencion'
    && typeof s.despues.evidenciaSha256 === 'string'
  const cuentaJudicial = (pagoJudicial || levantamientoJudicial) ? /^([1-9]\d*):[1-9]\d*$/.exec(s.idObjetivo)?.[1] : undefined
  const mismaAgencia = Boolean(s.idAgencia && usuario?.idAgencia === s.idAgencia)
  const revisarOrden = pagoJudicial
    ? 'Coteja la autoridad, la referencia, el beneficiario, la cuenta y el importe con la instrucción del expediente.'
    : 'Coteja la autenticidad y el alcance de la orden de levantamiento con el expediente.'
  const esLimite = esLimiteOperacion(s)
  const presentacion = esPlantilla ? presentacionSolicitudPlantilla
    : esCancelacionParametro ? presentacionCancelacionParametro
      : esLimiteCaja ? presentacionLimiteEfectivo
        : esReverso ? presentacionReverso
          : levantamientoJudicial ? presentacionLevantamientoJudicial
            : pagoJudicial ? presentacionPagoJudicial
            : esLimite ? presentacionLimiteOperacion : undefined
  const objetivo = esCorte ? 'Corte y reclasificación contable'
    : esCancelacionParametro ? 'Cancelación de un valor programado'
    : esReverso ? `Reverso de la transacción ${s.idObjetivo}`
      : levantamientoJudicial ? 'Levantamiento de retención judicial'
      : pagoJudicial ? objetivoPagoJudicial(s.idObjetivo)
      : esLimite ? objetivoLimiteOperacion(s.despues, Object.keys(s.antes).length === 0)
        : esLimiteCaja ? `Cambio de límite de efectivo${typeof s.antes.codigoCaja === 'string' ? ` · Caja ${s.antes.codigoCaja}` : ''}`
      : `${esPlantilla ? etiquetaContable(s.tipoObjetivo) : s.tipoObjetivo}: ${s.idObjetivo}`
  const esTarjeta = s.codigoTransaccion === 'TAR-SOLICITAR' && s.tipoObjetivo === 'Tarjeta' && /^[1-9]\d*$/.test(s.idObjetivo)
  const permitido = accion === 'aprobar' ? puedeAprobar : accion === 'rechazar' ? puedeRechazar : accion === 'revocar' ? puedeRevocar : puedeCancelar
  const bloqueado = Boolean(verificar) || s.estado !== (accion === 'revocar' ? 'Aprobada' : 'Pendiente')
  const actualizar = async () => {
    const resultado = await detalle.refetch()
    if (!resultado.isError && resultado.data &&
      (verificar !== 'recuperacion' || resultado.data.estado !== 'Pendiente')) {
      setVerificar(null)
      if (verificar === 'recuperacion') setMensaje('')
    }
  }
  function abrir(nueva: Accion) { resolver.reset(); form.reset(); setAccion(nueva) }
  const enviar = form.handleSubmit(async ({ comentario }) => {
    if (!accion || !permitido || bloqueado || resolver.isPending) return
    try {
      const resultado = await resolver.mutateAsync({ accion, comentario, hashPlan: esCorte && accion === 'aprobar' ? manifiesto?.hashPlan : undefined })
      setMensaje(esCorte ? '' : resultado.estado === 'Ejecutada' ? 'Se aplicó el cambio.' : `La solicitud quedó ${resultado.estado.toLowerCase()}.`)
      setAccion(null)
    } catch (error) {
      const { code, status } = toApiError(error)
      if (code === 'APROBACION_PENDIENTE_RECUPERACION') {
        setVerificar('recuperacion')
        setMensaje('La aprobaci\u00f3n est\u00e1 en recuperaci\u00f3n. Consulta el estado de esta misma solicitud.')
        setAccion(null)
      } else if (accion === 'revocar' && status === 409) {
        setMensaje(toApiError(error).message)
        setAccion(null)
      } else if (code === 'RECHAZO_PENDIENTE_RECUPERACION') {
        setMensaje('El rechazo quedó registrado. El sistema aplicará la anulación en segundo plano.')
        setAccion(null)
      } else if (status === null || status >= 500 || code === 'RESPUESTA_APROBACION_INVALIDA') {
        setVerificar('estado')
      }
    }
  })
  return <section className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-6">
    <Button asChild variant="ghost" className="-ml-2.5 w-fit text-muted-foreground"><Link to="/aprobaciones"><ArrowLeft aria-hidden /> Volver a aprobaciones</Link></Button>
    <header><div className="flex flex-wrap items-center gap-3"><h1 className="text-2xl font-semibold text-heading">Solicitud #{s.idSolicitud}</h1><Badge variant="outline">{s.estado}</Badge></div><p className="mt-2 text-muted-foreground">{objetivo} · {s.idAgencia ? `Agencia ${s.idAgencia}` : 'Alcance institucional'}</p><p className="mt-1 text-sm">Solicitante: {responsable(s.solicitante)}</p>{s.resolutor && <p className="text-sm">Responsable de la decisión: {responsable(s.resolutor)}</p>}</header>
    {valorCancelacion && <dl className="grid gap-4 rounded-2xl border border-border bg-card p-4 sm:grid-cols-3">
      <div className="min-w-0"><dt className="text-sm text-muted-foreground">Parámetro</dt><dd className="break-words font-medium">{s.idObjetivo}</dd></div>
      <div className="min-w-0"><dt className="text-sm text-muted-foreground">Valor programado</dt><dd className="break-words font-medium">{valorCancelacion.valor}</dd></div>
      {valorCancelacion.fecha && <div><dt className="text-sm text-muted-foreground">Programado desde</dt><dd><time dateTime={valorCancelacion.fecha}>{valorCancelacion.fecha}</time></dd></div>}
    </dl>}
    {s.codigoTransaccion === 'SEG-USUARIO-ROLES' && /^[1-9]\d*$/.test(s.idObjetivo) &&
      <Button asChild variant="outline"><Link to={'/usuarios/' + s.idObjetivo}>Consultar ficha del usuario</Link></Button>}
    {esPlantilla && puedeConsultarPlantilla && /^[1-9]\d*$/.test(s.idObjetivo) &&
      <Button asChild variant="outline"><Link to={'/contabilidad/plantillas?version=' + s.idObjetivo}>Consultar movimientos de la versión</Link></Button>}
    {esTarjeta && <Button asChild variant="outline"><Link to={`/tarjetas/${s.idObjetivo}`}>Consultar tarjeta {s.idObjetivo}</Link></Button>}
    {cuentaJudicial && mismaAgencia && hasAnyRole(usuario?.roles ?? [], CUENTAS_ROLES.consultar) &&
      <Button asChild variant="outline"><Link to={'/cuentas/' + cuentaJudicial}>Consultar cuenta de origen</Link></Button>}
    {pagoJudicial && cuentaJudicial && s.estado === 'Ejecutada' && mismaAgencia && hasAnyRole(usuario?.roles ?? [], CUENTAS_ROLES.movimientos) &&
      <Button asChild variant="outline"><Link to={'/cuentas/' + cuentaJudicial + '/movimientos?tipo=Ejecucion_Retencion'}>Consultar movimientos y comprobantes</Link></Button>}
    {puedeAprobar && (pagoJudicial || levantamientoJudicial) && <Aviso>{revisarOrden}</Aviso>}
    {mensaje && (!esCorte || verificar !== 'recuperacion' || s.estado === 'Pendiente') && <Aviso>{mensaje}</Aviso>}
    {esCorte && <Aviso tono={s.estado === 'Fallida' ? 'error' : undefined}>{estadosCorte[s.estado]}</Aviso>}
    {!esCorte && s.estado === 'Aprobada' && <Aviso>El cambio está pendiente de aplicación.</Aviso>}
    {s.codigoError && <Aviso tono="error">{esCorte && s.codigoError === 'CORTE_REVOCADO'
      ? 'El corte fue revocado (CORTE_REVOCADO).'
      : esCorte ? 'Código de la solicitud: ' + s.codigoError : 'No se pudo completar la solicitud (' + s.codigoError + ').'}</Aviso>}
    {esCorte && puedeRevisarCorte && <>
      {plan.isPending && <Cargando texto="Cargando manifiesto del corte..." />}
      {plan.isError && <Aviso tono="error">{errorCorte(plan.error, false)} <Button variant="outline" onClick={() => void plan.refetch()}>Reintentar consulta</Button></Aviso>}
      {manifiesto && <><IdentificacionPlan plan={manifiesto} /><ManifiestoCorte datos={manifiesto.manifiesto} /></>}
      {diferenciasPlan.length > 0 && <Aviso tono="error">{diferenciasPlan.join(' ')}</Aviso>}
    </>}
    {(!esCorte || !puedeRevisarCorte) && (s.codigoTransaccion === 'PRD-NUMERACION' && s.tipoObjetivo === 'SubProducto' ? <ResumenNumeracion solicitud={s} /> : s.codigoTransaccion === 'PRD-CONDICION' && s.tipoObjetivo === 'SubProducto' ? <ResumenCambioProducto solicitud={s} /> : <section className="space-y-3" aria-label="Cambio propuesto"><h2 className="text-lg font-semibold">Cambios solicitados</h2>{esReverso && reversoSinDetalle(s.despues) && <Aviso>Esta solicitud es anterior al detalle del reverso: no trae el motivo ni el desglose.</Aviso>}<ComparadorCambios antes={s.antes} despues={efectivoReverso?.resto ?? s.despues} presentacion={presentacion} />{efectivoReverso && <EfectivoReverso {...efectivoReverso} />}</section>)}
    <div className="flex flex-wrap gap-3">{!bloqueado && puedeAprobar && <Button onClick={() => abrir('aprobar')}>Aprobar</Button>}{!bloqueado && puedeRechazar && <Button variant="outline" onClick={() => abrir('rechazar')}>Rechazar</Button>}{!bloqueado && puedeCancelar && <Button variant="outline" onClick={() => abrir('cancelar')}>Cancelar solicitud</Button>}{!verificar && puedeRevocar && <Button variant="outline" onClick={() => abrir('revocar')}>Revocar corte</Button>}<Button variant="outline" disabled={detalle.isFetching} onClick={() => void actualizar()}>Actualizar estado</Button></div>
    <section className="space-y-4"><h2 className="text-lg font-semibold">Historial</h2><LineaDeTiempo eventos={s.eventos.map((e, i) => ({ clave: `${i}-${e.fechaEvento}`, etiqueta: e.estadoNuevo, fecha: e.fechaEvento, responsable: e.responsable ? responsable(e.responsable) : 'Sistema', comentario: e.comentario }))} /></section>
    <Dialog open={accion !== null} onOpenChange={(open) => { if (!open && !resolver.isPending) setAccion(null) }}><DialogContent><DialogHeader><DialogTitle>{accion ? etiquetas[accion] : 'Resolver solicitud'}</DialogTitle><DialogDescription>{accion === 'aprobar' ? (esCorte ? 'Confirma que revisaste el manifiesto. La aprobación inicia la ejecución del corte.' : pagoJudicial || levantamientoJudicial ? revisarOrden : 'Revisa los cambios antes de aprobar.') : accion === 'revocar' ? 'Indica el motivo. El corte solo se revoca si el sistema confirma que sigue sin efecto contable.' : accion === 'rechazar' ? (esTarjeta ? 'Indica el motivo. Se anulará la solicitud de tarjeta.' : 'Indica el motivo del rechazo.') : 'El cambio solicitado quedará sin efecto.'}</DialogDescription></DialogHeader>
      <form onSubmit={enviar} className="space-y-4"><div className="space-y-2"><Label htmlFor="comentario-aprobacion">Comentario{accion && comentarioObligatorio(accion, esCorte) ? ' obligatorio' : ' opcional'}</Label><textarea id="comentario-aprobacion" maxLength={300} rows={3} {...form.register('comentario')} aria-invalid={Boolean(form.formState.errors.comentario)} aria-describedby={form.formState.errors.comentario ? 'comentario-error' : undefined} className="w-full rounded-lg border border-input bg-field p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />{form.formState.errors.comentario && <p id="comentario-error" role="alert" className="text-sm text-destructive">{form.formState.errors.comentario.message}</p>}</div>
        {resolver.isError && <ErrorApi error={resolver.error} />}
        {verificar && <Button type="button" variant="outline" disabled={detalle.isFetching} onClick={() => void actualizar()}>Consultar estado de la solicitud</Button>}<DialogFooter><Button type="button" variant="outline" disabled={resolver.isPending} onClick={() => setAccion(null)}>Volver</Button><Button type="submit" disabled={resolver.isPending || bloqueado || !permitido}>{resolver.isPending ? 'Procesando...' : accion ? etiquetas[accion] : 'Confirmar'}</Button></DialogFooter></form>
    </DialogContent></Dialog>
  </section>
}

/** E7-08 · Billetes y monedas que mueve el reverso en ventanilla, como los declaró quien lo solicita */
function EfectivoReverso({ filas, total }: { filas: FilaPiezas[]; total: string }) {
  return <div className="space-y-2">
    <h3 className="font-semibold">Desglose del efectivo</h3>
    <TablaPiezas titulo="Desglose del efectivo del reverso" filas={filas} />
    <p className="text-sm">Total del desglose: <span className="font-medium tabular-nums">{total}</span></p>
  </div>
}
