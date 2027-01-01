import { esAdministradorGlobal } from '@/features/usuarios/lib/acceso'
import { compararDirectorio } from '@/features/aprobaciones/lib/comparacionDirectorio'
import { claveRoles } from '@/features/parametros/api/perfilesMfa'
import { compararPolitica } from '@/features/aprobaciones/lib/comparacionPolitica'
import { ResumenDirectorio, ResumenPolitica } from '@/features/aprobaciones/components/ResumenAcceso'
import { controlPersonal } from '@/features/parametros/api/politicas'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { formatCurrency } from '@/shared/i18n/formats'
import { CUENTAS_ROLES, PERMISOS, hasAnyRole, useAuthStore, usePuedeFuncion, usePermisos } from '@/features/auth'
import { presentacionSolicitudPlantilla } from '@/features/contabilidad/lib/etiquetas'
import { useState } from 'react'
import { ResumenExcepcion } from '@/features/usuarios/components/ExcepcionMfa'
import { excepcionSchema, mfaDisponible } from '@/features/usuarios/api/excepcionMfa'
import { obtenerContextoAgencias } from '@/features/auth'
import { useQuery } from '@tanstack/react-query'
import { consultarCorte, errorCorte, mensajeMatrizCorte } from '@/features/contabilidad/api/corte.api'
import { CODIGO_CORTE, diferencias, estadosCorte } from '@/features/contabilidad/api/corte.contract'
import { IdentificacionPlan, ManifiestoCorte } from '@/features/contabilidad/components/ManifiestoCorte'
import { NOMBRE_RECLASIFICACION, RUTA_HISTORIAL_RECLASIFICACION } from '@/features/contabilidad/lib/reclasificacion'
import { ResumenUnion } from '@/features/clientes'
import { ResumenNumeracion } from '@/features/organizacion/components/ResumenNumeracion'
import { Link, useLocation, useParams } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import { comentarioObligatorio, comentarioSchema, type Accion } from '@/features/aprobaciones/api/aprobaciones.contract'
import { useClaveAprobaciones, useContextoCorte, useDetalleAprobacion, useResolverAprobacion } from '@/features/aprobaciones/hooks/useAprobaciones'
import { desgloseReverso, esExportacion, esLimiteOperacion, esPagoJudicial, esReversoTransaccion, objetivoExportacion, objetivoLegible, objetivoLimiteOperacion, objetivoPagoJudicial, presentacionAbsorcion, presentacionCancelacionParametro, datosExportacion, presentacionLimiteOperacion, presentacionLevantamientoJudicial, presentacionPagoJudicial, presentacionPlantillaAviso, presentacionReverso, responsable, reversoSinDetalle, rutaPlantillaAviso, valorProgramadoCancelacion } from '@/features/aprobaciones/lib/presentacion'
import { ArrowLeft } from 'lucide-react'
import { Aviso, Badge, Button, Cargando, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Label, TablaPiezas, type FilaPiezas } from '@/shared/ui'
import { ComparadorCambios, mostrarValor } from '@/shared/ui/comparador-cambios'
import { mensajePropio, mensajeRestriccion, toApiError } from '@/shared/api'
import { ErrorApi } from '@/shared/ui/error-api'
import { LineaDeTiempo } from '@/shared/ui/linea-de-tiempo'
import { mensajeAutorizacion, mensajeCodigoAutorizacion, mensajeCodigoOficina, mensajeCodigoOrganigrama, mensajeOficina, mensajeOrganigrama, ResumenAutorizacion, ResumenCambioProducto, ResumenEncargo, ResumenOficina, ResumenReglaCalendario } from '@/features/organizacion'

const etiquetas: Record<Accion, string> = { aprobar: 'Aprobar', rechazar: 'Rechazar', cancelar: 'Cancelar solicitud', revocar: 'Revocar corte', 'cerrar-fallida': 'Cerrar sin aplicar' }
/** Por qué el backend no cierra una aprobada que no se pudo aplicar (E0-08) */
const erroresCierre: Record<string, string> = {
  SIN_PERMISO: 'Debe cerrarla otra persona con permiso para aprobar esta operación.',
  APLICACION_SIN_FALLOS: 'La solicitud todavía no registra intentos fallidos.',
  APROBACION_APLICADA: 'El cambio ya se aplicó. La solicitud pasará a Ejecutada en unos minutos.',
  RESULTADO_INCIERTO: 'No se pudo confirmar que el cambio quedó sin aplicar, así que la solicitud sigue abierta.',
  SOLICITUD_NO_PENDIENTE: 'La solicitud ya no está pendiente de aplicación.',
}
export function DetalleAprobacionPage() {
  const id = Number(useParams().idSolicitud)
  const usuario = useAuthStore(s => s.user)
  return <DetalleAprobacion key={JSON.stringify([id, usuario?.idUsuario, usuario?.idOrganizacion, usuario?.idAgencia])} id={id} />
}

function DetalleAprobacion({ id }: { id: number }) {
  const t = useTranslate()
  const language = useLanguage()
  const translateKnown = useTranslateKnown()
  const { state } = useLocation()
  const permisos = usePermisos()
  const puedeConsultarPlantilla = usePuedeFuncion('contabilidad.plantillas.consultar', permisos.includes(PERMISOS.plantillasEditar))
  const detalle = useDetalleAprobacion(id)
  const mfa = detalle.data?.codigoTransaccion === 'SEG-MFA-EXCEPCION'
  const alcanceMfa = useQuery({
    queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal),
    enabled: mfa && mfaDisponible, retry: false,
  })
  const esCorte = detalle.data?.codigoTransaccion === CODIGO_CORTE
  const contextoCorte = useContextoCorte(esCorte)
  const usuario = useAuthStore(s => s.user)
  const clave = useClaveAprobaciones()
  const puedeRevisarCorte = permisos.includes(PERMISOS.corteAprobar)
  const supervisarCorte = usuario?.roles.includes('ADMIN') ?? false
  const puedeConsultarCorte = supervisarCorte || permisos.includes(PERMISOS.corteAcceder)
  const puedeConsultarManifiesto = supervisarCorte || puedeRevisarCorte
  const idPlan = esCorte ? detalle.data?.idObjetivo : undefined
  const plan = useQuery({
    queryKey: [...clave, 'manifiesto-corte', usuario?.idOrganizacion, id, idPlan],
    queryFn: ({ signal }) => consultarCorte(idPlan!, signal),
    enabled: Boolean(idPlan) && !detalle.isError && contextoCorte.esMatriz && puedeConsultarManifiesto,
    retry: false,
    gcTime: 0,
  })
  const resolver = useResolverAprobacion(id, detalle.data?.codigoTransaccion)
  const [conflicto, setConflicto] = useState<ReturnType<typeof toApiError> | null>(null)
  const [accion, setAccion] = useState<Accion | null>(null)
  const [mensaje, setMensaje] = useState<string | { tipo: 'cierre'; codigo: string } | { tipo: 'aplicado' | 'estado' | 'recuperacion' | 'rechazo'; estado?: import('@/features/aprobaciones/api/aprobaciones.contract').Solicitud['estado'] } | null>(null)
  const [verificar, setVerificar] = useState<'estado' | 'recuperacion' | null>(null)
  const form = useForm<{ comentario: string }>({ resolver: zodResolver(comentarioSchema(accion ?? 'aprobar', esCorte)), defaultValues: { comentario: '' } })
  if (!Number.isSafeInteger(id) || id < 1) return <Aviso tono="error">{t('El número de solicitud no es válido.')}</Aviso>
  if (detalle.isPending) return <Cargando texto={t('Cargando solicitud...')} />
  const errorMatriz = [detalle.error, plan.error, resolver.error].some(error =>
    error && toApiError(error).code === 'ACCESO_EXCLUSIVO_MATRIZ')
  if (errorMatriz) return <Aviso tono="error">{translateKnown(mensajeMatrizCorte)}</Aviso>
  if (detalle.isError) return <ErrorApi error={detalle.error} mensaje={t('No se pudo consultar la solicitud.')} reintentar={() => void detalle.refetch()} />
  const s = detalle.data
  if (esCorte && contextoCorte.pendiente) return <Cargando texto={t('Verificando agencia operativa...')} />
  if (esCorte && !contextoCorte.esMatriz) return <Aviso tono="error">{translateKnown(mensajeMatrizCorte)}</Aviso>
  if (esCorte && !puedeConsultarCorte) return <Aviso tono="error">{t('No tienes permiso para consultar esta solicitud de corte.')}</Aviso>
  const manifiesto = plan.isSuccess ? plan.data : undefined
  const diferenciasPlan = manifiesto && !manifiesto.manifiesto.ContextoSistema ? diferencias(manifiesto.manifiesto) : []
  const directorio = s.codigoTransaccion === 'SEG-DIRECTORIO'
  const perfiles = s.codigoTransaccion === 'PAR-EDITAR' && s.idObjetivo === claveRoles
  const politica = s.codigoTransaccion === 'PAR-EDITAR' ? controlPersonal(s.idObjetivo) : undefined
  const cambioDirectorio = directorio ? compararDirectorio(s) : null
  const incompleta = cambioDirectorio && (!cambioDirectorio.completa || conflicto !== null || (s.puedeAprobar && cambioDirectorio.nueva && !s.persona))
  const cambioPolitica = compararPolitica(politica, s)
  const distinto = !!usuario?.idUsuario && s.solicitante.sujeto !== usuario.idUsuario
  const propuestaMfa = mfa && s.tipoObjetivo === 'Personal' && /^[1-9]\d*$/.test(s.idObjetivo)
    ? excepcionSchema.safeParse(s.despues).data : undefined
  const independiente = mfa ? mfaDisponible && distinto && !!s.solicitante.sujeto && !s.idEncargo && !s.delegante &&
    alcanceMfa.isSuccess && alcanceMfa.data.alcanceGlobal && esAdministradorGlobal(usuario.roles) && usuario.permisos.includes('seg:mfa:aprobar') :
    s.codigoTransaccion === 'SEG-EXPORTAR' ? distinto && usuario.permisos.includes('seg-exportar-aprobar') :
    (politica || perfiles) ? distinto && usuario.permisos.includes('parametros:aprobar') :
    !directorio || (distinto && esAdministradorGlobal(usuario.roles) && usuario.permisos.includes('seg:directorio:aprobar'))
  const puedeAprobar = independiente && (!mfa || !!propuestaMfa) && !incompleta && s.puedeAprobar && (!esCorte || (puedeRevisarCorte && manifiesto && diferenciasPlan.length === 0))
  const puedeRechazar = independiente && s.puedeRechazar && (!esCorte || puedeRevisarCorte)
  const puedeCancelar = s.puedeCancelar && (!esCorte || permisos.includes(PERMISOS.cortePreparar))
  const puedeRevocar = esCorte && puedeRevisarCorte && s.estado === 'Aprobada' && Boolean(usuario?.idUsuario) && s.solicitante.sujeto !== usuario?.idUsuario
  // El detalle no trae los intentos, pero cada intento fallido guarda su código. El permiso sobre la operación lo decide el backend.
  const puedeCerrarFallida = !mfa && !directorio && !esCorte && s.estado === 'Aprobada' && s.codigoError !== null && Boolean(usuario?.idUsuario)
    && s.solicitante.sujeto !== usuario?.idUsuario && (usuario?.roles.some(rol => rol !== 'AUDITOR') ?? false)
  const esPlantilla = s.codigoTransaccion === 'CON-PLANTILLA' || s.tipoObjetivo === 'PlantillaAsiento'
  const esPlantillaAviso = s.codigoTransaccion === 'NOT-PLANTILLA' && s.tipoObjetivo === 'PlantillaAviso'
  const esCancelacionParametro = s.codigoTransaccion === 'PAR-CANCELAR' && s.tipoObjetivo === 'Parametro'
  const valorCancelacion = esCancelacionParametro ? valorProgramadoCancelacion(s.antes) : null
  const esEncargo = s.codigoTransaccion === 'ORG-ENCARGO'
  const falloEncargo = esEncargo ? mensajeCodigoOrganigrama(s.codigoError) : undefined
  const rechazoEncargo = esEncargo && resolver.error ? mensajeOrganigrama(resolver.error) : undefined
  // PAR-I01 · Cierre, reasignación, baja, cambio de tipo y matriz de actividades
  const esOficina = s.codigoTransaccion === 'ORG-AGENCIA-EDITAR' && (s.tipoObjetivo === 'Agencia' || s.tipoObjetivo === 'MatrizOficina')
  const falloOficina = esOficina ? mensajeCodigoOficina(s.codigoError) : undefined
  const rechazoOficina = esOficina && resolver.error ? mensajeOficina(resolver.error) : undefined
  const esAutorizacion = s.codigoTransaccion === 'ORG-AGENCIA-EDITAR' && s.tipoObjetivo === 'AutorizacionOperacion'
  const falloAutorizacion = esAutorizacion ? mensajeCodigoAutorizacion(s.codigoError) : undefined
  const rechazoAutorizacion = esAutorizacion && resolver.error ? mensajeAutorizacion(resolver.error) : undefined
  // PAR-I01: cualquier solicitud que mueva dinero puede fallar por una restricción de la cooperativa
  const falloRestriccion = mensajeRestriccion(s.codigoError)
  const rechazoPropio = resolver.error ? mensajePropio(toApiError(resolver.error)) : undefined
  const esLimiteCaja = s.codigoTransaccion === 'PAR-EDITAR' && s.tipoObjetivo === 'CajaFisica'
  const esReverso = esReversoTransaccion(s)
  const efectivoReverso = esReverso ? desgloseReverso(s.despues) : null
  const pagoJudicial = esPagoJudicial(s)
  const levantamientoJudicial = s.codigoTransaccion === 'CTA-LIBERACION' && s.tipoObjetivo === 'Retencion'
    && typeof s.despues.evidenciaSha256 === 'string'
  const cuentaJudicial = (pagoJudicial || levantamientoJudicial) ? /^([1-9]\d*):[1-9]\d*$/.exec(s.idObjetivo)?.[1] : undefined
  const mismaAgencia = Boolean(s.idAgencia && usuario?.idAgencia === s.idAgencia)
  const revisarOrden = pagoJudicial
    ? t("Coteja la autoridad, la referencia, el beneficiario, la cuenta y el importe con la instrucción del expediente.")
    : t("Coteja la autenticidad y el alcance de la orden de levantamiento con el expediente.")
  const esLimite = esLimiteOperacion(s)
  const exportacion = esExportacion(s)
  const presentacionParametro = {
    campo: (clave: string) => {
      const etiquetas = { cancelado: 'Valor programado', anterior: 'Valor anterior', estado: 'Estado', vigenciaHasta: 'Fin de vigencia', limiteEfectivoCaja: 'Límite máximo de efectivo' } as const
      return Object.hasOwn(etiquetas, clave) ? t(etiquetas[clave as keyof typeof etiquetas]) : presentacionCancelacionParametro.campo(clave)
    },
    valor: (clave: string, valor: string) => {
      if (clave === 'estado' && valor === 'A') return t('Activo')
      if (clave === 'estado' && valor === 'C') return t('Cancelado')
      if (esLimiteCaja && clave === 'limiteEfectivoCaja' && /^\d+(\.\d+)?$/.test(valor)) return formatCurrency(language, Number(valor), 'USD')
      return undefined
    },
  }
  const presentacion = esPlantilla ? {
    campo: (clave: string) => presentacionSolicitudPlantilla.campo(clave, language),
    valor: (clave: string, valor: string, datos: Record<string, unknown>) => presentacionSolicitudPlantilla.valor(clave, valor, datos, language),
  }
    : s.tipoObjetivo === 'Absorcion' ? presentacionAbsorcion(t)
    : esPlantillaAviso ? presentacionPlantillaAviso(t) : esCancelacionParametro || esLimiteCaja ? presentacionParametro : esReverso ? presentacionReverso : levantamientoJudicial ? presentacionLevantamientoJudicial : pagoJudicial ? presentacionPagoJudicial : esLimite ? presentacionLimiteOperacion : undefined
  const objetivo = politica ? t(politica.nombre) : esCorte ? translateKnown(NOMBRE_RECLASIFICACION)
    : exportacion ? objetivoExportacion(s.despues, t)
    : esEncargo ? t('Encargo temporal')
    : esAutorizacion ? t('Autorización de operación')
    : esCancelacionParametro ? t('Cancelación de un valor programado')
    : esReverso ? t('Reverso de la transacción {id}', { id: s.idObjetivo })
      : levantamientoJudicial ? t("Levantamiento de retención judicial")
      : pagoJudicial ? objetivoPagoJudicial(s.idObjetivo, t)
      : esLimite ? objetivoLimiteOperacion(s.despues, Object.keys(s.antes).length === 0, t)
        : esLimiteCaja ? (typeof s.antes.codigoCaja === 'string' ? t('Cambio de límite de efectivo · Caja {codigo}', { codigo: s.antes.codigoCaja }) : t('Cambio de límite de efectivo'))
          : objetivoLegible(s, t)
  const esTarjeta = s.codigoTransaccion === 'TAR-SOLICITAR' && s.tipoObjetivo === 'Tarjeta' && /^[1-9]\d*$/.test(s.idObjetivo)
  const permitido = accion === 'aprobar' ? puedeAprobar : accion === 'rechazar' ? puedeRechazar : accion === 'revocar' ? puedeRevocar : accion === 'cerrar-fallida' ? puedeCerrarFallida : puedeCancelar
  const bloqueado = Boolean(verificar) || s.estado !== (accion === 'revocar' || accion === 'cerrar-fallida' ? 'Aprobada' : 'Pendiente')
  const actualizar = async () => {
    const resultado = await detalle.refetch()
    if (!resultado.isError && resultado.data &&
      (verificar !== 'recuperacion' || resultado.data.estado !== 'Pendiente')) {
      setVerificar(null)
      if (verificar === 'recuperacion') setMensaje(null)
    }
  }
  function abrir(nueva: Accion) { resolver.reset(); form.reset(); setAccion(nueva) }
  const enviar = form.handleSubmit(async ({ comentario }) => {
    if (!accion || !permitido || bloqueado || resolver.isPending) return
    try {
      const resultado = await resolver.mutateAsync({ accion, comentario, hashPlan: esCorte && accion === 'aprobar' ? manifiesto?.hashPlan : undefined })
      setMensaje(esCorte ? null : !mfa && !perfiles && !politica && !directorio && resultado.estado === 'Ejecutada' ? { tipo: 'aplicado' } : { tipo: 'estado', estado: resultado.estado })
      setAccion(null)
    } catch (error) {
      const { code, status } = toApiError(error)
      if (directorio && status === 409 && code === 'COMPARACION_INCOMPLETA') {
        // onSettled ya actualizó el detalle. No se reenvía la decisión.
        setConflicto(toApiError(error))
        resolver.reset()
        setAccion(null)
      } else if (code === 'APROBACION_PENDIENTE_RECUPERACION') {
        setVerificar('recuperacion')
        setMensaje({ tipo: 'recuperacion' })
        setAccion(null)
      } else if (accion === 'cerrar-fallida' && code && Object.hasOwn(erroresCierre, code)) {
        setMensaje({ tipo: 'cierre', codigo: code })
        setAccion(null)
      } else if (accion === 'revocar' && status === 409) {
        setMensaje(toApiError(error).message)
        setAccion(null)
      } else if (code === 'RECHAZO_PENDIENTE_RECUPERACION') {
        setMensaje({ tipo: 'rechazo' })
        setAccion(null)
      } else if (status === null || status >= 500 || code === 'RESPUESTA_APROBACION_INVALIDA') {
        setVerificar('estado')
      }
    }
  })
  return <section className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-6">
    <Button asChild variant="ghost" className="-ml-2.5 w-fit text-muted-foreground">
      {state?.desdeHistorial === 'reclasificacion'
        ? <Link to={RUTA_HISTORIAL_RECLASIFICACION}><ArrowLeft aria-hidden /> {t('Volver al historial de reclasificación')}</Link>
        : <Link to={state?.desdeHistorial ? '/aprobaciones?bandeja=historial' : '/aprobaciones'}><ArrowLeft aria-hidden /> {t('Volver a aprobaciones')}</Link>}
    </Button>
    {politica && <Aviso>{t('El valor aprobado entra en vigor en la fecha indicada.')}</Aviso>}
    {directorio && <Aviso>La baja corta el acceso al ejecutarse. Las altas y los cambios requieren sincronización.</Aviso>}
    {incompleta && <Aviso tono="error" error={conflicto ?? undefined}>
      {s.estado === 'Pendiente'
        ? t('La comparación está incompleta. No se puede aprobar. Si el cambio sigue siendo necesario, presenta otra solicitud después de cerrar esta.')
        : t('La comparación está incompleta. El guion indica que no hay información histórica disponible.')}
    </Aviso>}
    <header><div className="flex flex-wrap items-center gap-3"><h1 className="text-2xl font-semibold text-heading">{t('Solicitud #{id}', { id: s.idSolicitud })}</h1><Badge variant="outline">{t(s.estado)}</Badge></div><p className="mt-2 text-muted-foreground">{cambioDirectorio?.nueva ? t('Usuario nuevo') : objetivo} · {s.idAgencia ? t('Agencia {id}', { id: s.idAgencia }) : t('Alcance institucional')}</p><p className="mt-1 text-sm">{t('Solicitante: {nombre}', { nombre: responsable(s.solicitante) })}</p>{s.resolutor && <p className="text-sm">{t('Responsable de la decisión: {nombre}', { nombre: responsable(s.resolutor) })}</p>}{s.delegante && <p className="text-sm">{t('Decidió como reemplazo de {nombre}', { nombre: responsable(s.delegante) })}</p>}</header>
    {s.persona && (!directorio || (cambioDirectorio?.nueva && independiente)) && <dl aria-label={t('Persona que se daría de alta')} className="grid gap-4 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2">
      {([['Nombre', s.persona.nombre], ['Usuario', s.persona.username], ['Correo', s.persona.email], ['Documento', directorio ? '••••' + s.persona.identificacion.slice(-4) : s.persona.identificacion]] as const).map(([etiqueta, valor]) =>
        <div key={etiqueta} className="min-w-0"><dt className="text-sm text-muted-foreground">{t(etiqueta)}</dt><dd className="break-words font-medium">{valor}</dd></div>)}
    </dl>}
    {valorCancelacion && <dl className="grid gap-4 rounded-2xl border border-border bg-card p-4 sm:grid-cols-3">
      <div className="min-w-0"><dt className="text-sm text-muted-foreground">{t("Parámetro")}</dt><dd className="break-words font-medium">{s.idObjetivo}</dd></div>
      <div className="min-w-0"><dt className="text-sm text-muted-foreground">{t("Valor programado")}</dt><dd className="break-words font-medium">{valorCancelacion.valor}</dd></div>
      {valorCancelacion.fecha && <div><dt className="text-sm text-muted-foreground">{t("Programado desde")}</dt><dd><time dateTime={valorCancelacion.fecha}>{valorCancelacion.fecha}</time></dd></div>}
    </dl>}
    {['SEG-USUARIO-ROLES', 'SEG-ADMIN-ROL'].includes(s.codigoTransaccion) && /^[1-9]\d*$/.test(s.idObjetivo) &&
      <Button asChild variant="outline"><Link to={'/usuarios/' + s.idObjetivo}>{t("Consultar ficha del usuario")}</Link></Button>}
    {esPlantilla && puedeConsultarPlantilla && /^[1-9]\d*$/.test(s.idObjetivo) &&
      <Button asChild variant="outline"><Link to={'/contabilidad/plantillas?version=' + s.idObjetivo}>{t('Consultar movimientos de la versión')}</Link></Button>}
    {esPlantillaAviso && hasAnyRole(usuario?.roles ?? [], ['ADMIN', 'SUPERVISOR', 'AUDITOR']) &&
      <Button asChild variant="outline"><Link to={rutaPlantillaAviso(s.despues)}>{t('Consultar la plantilla y sus adjuntos')}</Link></Button>}
    {esTarjeta && <Button asChild variant="outline"><Link to={`/tarjetas/${s.idObjetivo}`}>{t('Consultar tarjeta {id}', { id: s.idObjetivo })}</Link></Button>}
    {cuentaJudicial && mismaAgencia && hasAnyRole(usuario?.roles ?? [], CUENTAS_ROLES.consultar) &&
      <Button asChild variant="outline"><Link to={'/cuentas/' + cuentaJudicial}>{t("Consultar cuenta de origen")}</Link></Button>}
    {pagoJudicial && cuentaJudicial && s.estado === 'Ejecutada' && mismaAgencia && hasAnyRole(usuario?.roles ?? [], CUENTAS_ROLES.movimientos) &&
      <Button asChild variant="outline"><Link to={'/cuentas/' + cuentaJudicial + '/movimientos?tipo=Ejecucion_Retencion'}>{t("Consultar movimientos y comprobantes")}</Link></Button>}
    {puedeAprobar && (pagoJudicial || levantamientoJudicial) && <Aviso>{revisarOrden}</Aviso>}
    {mensaje && (!esCorte || verificar !== 'recuperacion' || s.estado === 'Pendiente') && <Aviso>{typeof mensaje === 'string' ? mensaje : mensaje.tipo === 'cierre' ? translateKnown(erroresCierre[mensaje.codigo]) : mensaje.tipo === 'aplicado' ? t('Se aplicó el cambio.') : mensaje.tipo === 'recuperacion' ? t('La aprobación está en recuperación. Consulta el estado de esta misma solicitud.') : mensaje.tipo === 'rechazo' ? t('El rechazo quedó registrado. El sistema aplicará la anulación en segundo plano.') : t('Estado de la solicitud: {estado}.', { estado: mensaje.estado ? t(mensaje.estado) : '' })}</Aviso>}
    {esCorte && <Aviso tono={s.estado === 'Fallida' ? 'error' : undefined}>{translateKnown(estadosCorte[s.estado])}</Aviso>}
    {!esCorte && s.estado === 'Aprobada' && <Aviso>{t('El cambio está pendiente de aplicación.')}</Aviso>}
    {s.codigoError && <Aviso tono="error">{falloOficina ? translateKnown(falloOficina) : falloAutorizacion ? translateKnown(falloAutorizacion) : falloEncargo ? t(falloEncargo) : falloRestriccion ? t(falloRestriccion) : esCorte && s.codigoError === 'CORTE_REVOCADO'
      ? t("El corte fue revocado (CORTE_REVOCADO).")
      : esCorte ? t('Código de la solicitud: {codigo}', { codigo: s.codigoError }) : t('No se pudo completar la solicitud ({codigo}).', { codigo: s.codigoError })}</Aviso>}
    {esCorte && puedeConsultarManifiesto && <>
      {plan.isPending && <Cargando texto={t('Cargando manifiesto del corte...')} />}
      {plan.isError && <Aviso tono="error">{errorCorte(plan.error, false, translateKnown)} <Button variant="outline" onClick={() => void plan.refetch()}>{t("Reintentar consulta")}</Button></Aviso>}
      {manifiesto && <><IdentificacionPlan plan={manifiesto} /><ManifiestoCorte datos={manifiesto.manifiesto} /></>}
      {diferenciasPlan.length > 0 && <Aviso tono="error">{diferenciasPlan.join(' ')}</Aviso>}
    </>}
    {mfa && (propuestaMfa ? <ResumenExcepcion datos={propuestaMfa} /> : <Aviso tono="error">{t('No se pudo verificar la excepción temporal para usar contraseña y segundo factor.')}</Aviso>)}
    {!mfa && (!esCorte || !puedeConsultarManifiesto) && (s.codigoTransaccion === 'PRD-NUMERACION' && s.tipoObjetivo === 'SubProducto' ? <ResumenNumeracion solicitud={s} /> : s.codigoTransaccion === 'PRD-CONDICION' && s.tipoObjetivo === 'SubProducto' ? <ResumenCambioProducto solicitud={s} /> : s.tipoObjetivo === 'SubProductoCalendario' ? <ResumenReglaCalendario solicitud={s} /> : esEncargo ? <ResumenEncargo datos={s.despues} /> : esOficina ? <ResumenOficina solicitud={s} /> : esAutorizacion ? <ResumenAutorizacion solicitud={s} /> : <section className="space-y-3" aria-label={t('Cambio propuesto')}><h2 className="text-lg font-semibold">{t('Cambios solicitados')}</h2>{esReverso && reversoSinDetalle(s.despues) && <Aviso>{t("Esta solicitud es anterior al detalle del reverso: no trae el motivo ni el desglose.")}</Aviso>}{exportacion ? <dl className="grid gap-4 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2">
      {datosExportacion(s, t).map(({ clave, etiqueta, valor }) => <div key={clave} className={clave === 'idObjetivo' ? 'min-w-0 sm:col-span-2' : 'min-w-0'}>
        <dt className="text-sm text-muted-foreground">{etiqueta}</dt><dd className="font-medium break-words">{mostrarValor(valor, undefined, translateKnown)}</dd></div>)}
    </dl> : cambioDirectorio ? <ResumenDirectorio cambio={cambioDirectorio} /> : cambioPolitica ? <ResumenPolitica cambio={cambioPolitica} /> : s.tipoObjetivo === 'ClienteFusion' ? <ResumenUnion antes={s.antes} despues={s.despues} /> : <ComparadorCambios antes={s.antes} despues={efectivoReverso?.resto ?? s.despues} presentacion={presentacion} />}{efectivoReverso && <EfectivoReverso {...efectivoReverso} />}</section>)}
    <div className="flex flex-wrap gap-3">{!bloqueado && puedeAprobar && <Button onClick={() => abrir('aprobar')}>{t('Aprobar')}</Button>}{!bloqueado && puedeRechazar && <Button variant="outline" onClick={() => abrir('rechazar')}>{t('Rechazar')}</Button>}{!bloqueado && puedeCancelar && <Button variant="outline" onClick={() => abrir('cancelar')}>{t('Cancelar solicitud')}</Button>}{!verificar && puedeRevocar && <Button variant="outline" onClick={() => abrir('revocar')}>{translateKnown('Revocar corte')}</Button>}{!verificar && puedeCerrarFallida && <Button variant="outline" onClick={() => abrir('cerrar-fallida')}>{t('Cerrar sin aplicar')}</Button>}<Button variant="outline" disabled={detalle.isFetching} onClick={() => void actualizar()}>{t('Actualizar estado')}</Button></div>
    <section className="space-y-4"><h2 className="text-lg font-semibold">{t('Historial')}</h2><LineaDeTiempo eventos={s.eventos.map((e, i) => ({ clave: `${i}-${e.fechaEvento}`, etiqueta: t(e.estadoNuevo), fecha: e.fechaEvento, responsable: e.responsable ? responsable(e.responsable) : t('Sistema'), comentario: e.comentario }))} /></section>
    <Dialog open={accion !== null} onOpenChange={(open) => { if (!open && !resolver.isPending) setAccion(null) }}><DialogContent><DialogHeader><DialogTitle>{accion ? translateKnown(etiquetas[accion]) : t('Resolver solicitud')}</DialogTitle><DialogDescription>{accion === 'aprobar' ? (esCorte ? t("Confirma que revisaste el manifiesto. La aprobación inicia la ejecución del corte.") : pagoJudicial || levantamientoJudicial ? revisarOrden : t('Revisa los cambios antes de aprobar.')) : accion === 'revocar' ? t("Indica el motivo. El corte solo se revoca si el sistema confirma que sigue sin efecto contable.") : accion === 'cerrar-fallida' ? t('Indica el motivo. La solicitud quedará como Fallida y el cambio no se aplicará.') : accion === 'rechazar' ? (esTarjeta ? t('Indica el motivo. Se anulará la solicitud de tarjeta.') : t('Indica el motivo del rechazo.')) : t('El cambio solicitado quedará sin efecto.')}</DialogDescription></DialogHeader>
      <form onSubmit={enviar} className="space-y-4"><div className="space-y-2"><Label htmlFor="comentario-aprobacion">{accion && comentarioObligatorio(accion, esCorte) ? t('Comentario obligatorio') : t('Comentario opcional')}</Label><textarea id="comentario-aprobacion" maxLength={300} rows={3} {...form.register('comentario')} aria-invalid={Boolean(form.formState.errors.comentario)} aria-describedby={form.formState.errors.comentario ? 'comentario-error' : undefined} className="w-full rounded-lg border border-input bg-field p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />{form.formState.errors.comentario && <p id="comentario-error" role="alert" className="text-sm text-destructive">{translateKnown(form.formState.errors.comentario.message ?? '')}</p>}</div>
        {resolver.isError && <ErrorApi error={resolver.error} mensaje={directorio && toApiError(resolver.error).code === 'VINCULO_CAMBIO'
          ? t('El vínculo cambió. Revisa la identidad del solicitante.')
          : verificar
          ? t('Consulta la solicitud para confirmar el resultado.')
          : rechazoEncargo ? t(rechazoEncargo)
          : rechazoAutorizacion ? translateKnown(rechazoAutorizacion)
          : rechazoOficina ? [translateKnown(rechazoOficina), ...toApiError(resolver.error).bloqueos].join(' · ')
          : rechazoPropio ? t(rechazoPropio)
          : toApiError(resolver.error).code === 'APROBADOR_ES_PARTE'
            ? t('Ni el titular ni el reemplazo pueden aprobar su encargo.')
          : toApiError(resolver.error).code === 'SOLICITUD_DESACTUALIZADA'
            ? t('El objetivo cambió desde que se creó la solicitud.')
            : t('No se pudo completar la acción.')} />}
        {verificar && <Button type="button" variant="outline" disabled={detalle.isFetching} onClick={() => void actualizar()}>{t('Consultar estado de la solicitud')}</Button>}<DialogFooter><Button type="button" variant="outline" disabled={resolver.isPending} onClick={() => setAccion(null)}>{t('Volver')}</Button><Button type="submit" disabled={resolver.isPending || bloqueado || !permitido}>{resolver.isPending ? t('Procesando...') : accion ? translateKnown(etiquetas[accion]) : t('Confirmar')}</Button></DialogFooter></form>
    </DialogContent></Dialog>
  </section>
}

/** E7-08 · Billetes y monedas que mueve el reverso en ventanilla, como los declaró quien lo solicita */
function EfectivoReverso({ filas, total }: { filas: FilaPiezas[]; total: string }) {
  const t = useTranslate()
  return <div className="space-y-2">
    <h3 className="font-semibold">{t("Desglose del efectivo")}</h3>
    <TablaPiezas titulo={t('Desglose del efectivo del reverso')} filas={filas} />
    <p className="text-sm">{t("Total del desglose:")} <span className="font-medium tabular-nums">{total}</span></p>
  </div>
}
