import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { PestanasSubProducto } from '@/features/organizacion/components/PestanasSubProducto'
import { CalendarioSubProducto } from '@/features/organizacion/components/CalendarioSubProducto'
import { ConfiguracionSubProducto } from '@/features/organizacion/components/ConfiguracionSubProducto'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore, usePuedeFuncion } from '@/features/auth'
import { toApiError } from '@/shared/api'
import { Aviso, AvisoRequiereAprobacion, Button, Cargando, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input } from '@/shared/ui'
import { RESTRICCIONES_CREDITO } from '@/features/organizacion/lib/cambios-producto'
import { consultarVigencias, programarConjunto, cancelarConjunto, finalizarRestriccion } from '@/features/organizacion/api/programacion.api'
import { obtenerFicha, obtenerCupos } from '@/features/organizacion/api/productos.api'
import type { ClaseConjunto, VigenciasProducto } from '@/features/organizacion/api/programacion.contract'
import { LineaVigencias, type EventoVigencia } from '@/features/organizacion/components/LineaVigencias'
import { HistorialSolicitudesProducto } from '@/features/organizacion/components/HistorialSolicitudesProducto'
import { AvisoCanalSinCupo } from '@/features/organizacion/components/AvisoCanalSinCupo'
import { ProgramacionForm } from '@/features/organizacion/components/ProgramacionForm'
import type { CupoCanal } from '@/features/organizacion/api/productos.contract'

const NOMBRES: Record<ClaseConjunto, string> = { condiciones: 'Condiciones', cupos: 'Cupos por canal', restricciones: 'Restricciones' }
interface Confirmacion { clase: ClaseConjunto; id: number; accion: 'cancelar' | 'fin'; titulo: string }
export function ProgramacionSubProductoPage() {
  const [busqueda] = useSearchParams()
  const pestana = busqueda.get('tab')
  if (pestana === 'calendario') return <CalendarioSubProducto />
  return pestana === 'configuracion' ? <ConfiguracionSubProducto /> : <ProgramacionConVigencias />
}

function ProgramacionConVigencias() {
  const t = useTranslateKnown()
  const traducir = useTranslate()
  const { idSubProducto = '' } = useParams(), id = Number(idSubProducto)
  const valido = Number.isSafeInteger(id) && id > 0
  const usuario = useAuthStore(s => s.user)
  const permisoCondicion = Boolean(usuario?.roles.includes('ADMIN') && usuario.permisos.includes('prd-condicion'))
  const puedeProgramar = usePuedeFuncion('productos.programar', permisoCondicion) && permisoCondicion
  const cliente = useQueryClient()
  const ficha = useQuery({ queryKey: ['productos', 'ficha', id], queryFn: () => obtenerFicha(id), enabled: valido })
  const vigencias = useQuery({ queryKey: ['productos', 'vigencias', id], queryFn: ({ signal }) => consultarVigencias(id, signal), enabled: valido })
  const canales = useQuery({ queryKey: ['productos', 'cupos', id], queryFn: () => obtenerCupos(id), enabled: valido && ficha.data !== undefined && ficha.data.producto.tipoProducto !== 'Credito' })
  const [busqueda, setBusqueda] = useSearchParams()
  const elegida = busqueda.get('tab')
  const tab: ClaseConjunto = elegida === 'cupos' && ficha.data?.producto.tipoProducto !== 'Credito' ? 'cupos' : elegida === 'restricciones' && ['Cuenta', 'Credito'].includes(ficha.data?.producto.tipoProducto ?? '') ? 'restricciones' : 'condiciones'
  const setTab = (t: ClaseConjunto) => setBusqueda({ tab: t }, { replace: true })
  const [formulario, setFormulario] = useState(false), [solicitud, setSolicitud] = useState<number | null>(null)
  const [confirmacion, setConfirmacion] = useState<Confirmacion | null>(null), [fechaFinal, setFechaFinal] = useState('')
  const refrescar = () => Promise.all([cliente.invalidateQueries({ queryKey: ['productos'] }), cliente.invalidateQueries({ queryKey: ['aprobaciones'] }), cliente.invalidateQueries({ queryKey: ['productosAdmin'] })])
  const enviado = (r: { idSolicitud: number }) => { setSolicitud(r.idSolicitud); setFormulario(false); setConfirmacion(null); void refrescar() }
  const programar = useMutation({ mutationFn: (datos: Record<string, unknown>) => programarConjunto(id, tab, datos), onSuccess: enviado })
  const confirmar = useMutation({ mutationFn: (c: Confirmacion) => c.accion === 'fin' ? finalizarRestriccion(id, c.id, fechaFinal) : cancelarConjunto(id, c.clase, c.id), onSuccess: enviado })
  if (!valido) return <Aviso tono="error">{t("El identificador del subproducto no es válido.")}</Aviso>
  if (ficha.isPending || vigencias.isPending) return <Cargando texto={t("Cargando condiciones del subproducto...")} />
  if (ficha.isError || vigencias.isError) return <Aviso tono="error" error={ficha.error ?? vigencias.error}>{toApiError(ficha.error ?? vigencias.error).message}</Aviso>
  const tipo = ficha.data.producto.tipoProducto
  const data = tipo === 'Credito'
    ? { ...vigencias.data, tiposRestriccion: vigencias.data.tiposRestriccion.filter(r => RESTRICCIONES_CREDITO.includes(r.codigo)) }
    : vigencias.data
  const pendientes = data.solicitudes.filter(s => s.estado === 'Pendiente' || s.estado === 'Aprobada')
  const puede = puedeProgramar && ficha.data.subproducto.estadoCatalogo !== 'Retirado'
  const filas = filasDeVigencia(data, tab, canales.data ?? [], t, traducir)
  const actuales = filas.filter(v => v.estado === 'Vigente')
  const futuros = filas.filter(v => v.estado === 'Programado')
  const cancelar = (idRegistro: number, titulo: string, accion: 'cancelar' | 'fin' = 'cancelar') => { confirmar.reset(); setFechaFinal(data.fechaConsulta); setConfirmacion({ clase: tab, id: idRegistro, titulo, accion }) }
  return <div className="mx-auto flex min-w-0 w-full max-w-6xl flex-col gap-6">
    <Link className="text-link underline" to={`/productos/${ficha.data.producto.idProducto}`}>{t("Volver al producto")}</Link>
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-muted-foreground">{ficha.data.producto.nombreProducto}</p><h1 className="text-3xl font-bold text-heading">{ficha.data.subproducto.nombreSubProducto}</h1><p className="mt-2 text-muted-foreground">{t("Condiciones, cupos y restricciones con vigencia.")}</p></div><Button variant="outline" onClick={() => void refrescar()} disabled={vigencias.isFetching}>{t("Actualizar")}</Button></header>
    {solicitud && <AvisoRequiereAprobacion idSolicitud={solicitud} />}
    {pendientes.map(s => <Aviso key={s.idSolicitud}>{traducir('Hay una solicitud {estado} para este subproducto.', { estado: t(s.estado).toLowerCase() })}{' '}<Link className="underline" to={`/aprobaciones/${s.idSolicitud}`}>{traducir('Ver solicitud #{id}', { id: s.idSolicitud })}</Link></Aviso>)}
    {!puede && <Aviso>{t("Solo tiene permisos de lectura.")}</Aviso>}
    <PestanasSubProducto id={id} tipo={tipo} activa={tab} onSeleccionar={setTab} />
    <section role="tabpanel" aria-label={t(NOMBRES[tab])} className="min-w-0 rounded-3xl border border-border bg-card p-4 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">{t(NOMBRES[tab])}</h2>{puede && <Button className="h-auto min-h-9 whitespace-normal py-2" disabled={pendientes.length > 0 || (tab === 'cupos' && !canales.isSuccess)} onClick={() => { programar.reset(); setFormulario(true) }}>{t("Programar nuevo conjunto")}</Button>}</div>
      {canales.isError && tab === 'cupos' && <Aviso tono="error" error={canales.error}>{toApiError(canales.error).message}</Aviso>}
      {tab === 'cupos' && canales.data && <div className="mb-4 flex flex-col gap-2"><AvisoCanalSinCupo canales={canales.data} idSubProducto={id} enlazar={false} /></div>}
      <h3 className="mb-3 font-semibold">{t("Vigente")}</h3>{actuales.length ? <LineaVigencias eventos={actuales} dobleColumna={tab === 'condiciones'} /> : <p className="text-muted-foreground">{t("No hay un conjunto vigente para este tipo.")}</p>}
      {tab === 'restricciones' && puede && pendientes.length === 0 && actuales.map(v => <Button key={v.id} variant="outline" className="mt-3" onClick={() => cancelar(v.id, v.titulo, 'fin')}>{traducir('Programar fin: {titulo}', { titulo: v.titulo })}</Button>)}
      <h3 className="mb-3 mt-7 font-semibold">{t("Programados")}</h3>{futuros.length ? <LineaVigencias eventos={futuros} acciones={puede && pendientes.length === 0 ? v => {
        const idCancelacion = tab !== 'cupos' ? v.id : v.id < 0 ? -v.id : data.cupos.find(c => c.idProductoCanalCupo === v.id)?.idSolicitud
        return idCancelacion ? <Button variant="outline" onClick={() => cancelar(idCancelacion, v.titulo)}>{t("Cancelar programación")}</Button> : <span className="text-xs text-muted-foreground">{t("Sin solicitud verificable")}</span>
      } : undefined} /> : <p className="text-muted-foreground">{t("Sin conjuntos futuros aprobados.")}</p>}

    </section>
    <section className="min-w-0 rounded-3xl border border-border bg-card p-4 sm:p-6"><h2 className="mb-4 text-xl font-semibold">{t("Historial de cambios")}</h2><HistorialSolicitudesProducto solicitudes={data.solicitudes} /></section>
    <Dialog open={formulario} onOpenChange={v => { if (!programar.isPending) setFormulario(v) }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-5xl"><DialogHeader><DialogTitle>{traducir('Programar {tipo}', { tipo: t(NOMBRES[tab]).toLowerCase() })}</DialogTitle><DialogDescription>{ficha.data.subproducto.nombreSubProducto}</DialogDescription></DialogHeader>{programar.isError && <Aviso tono="error" error={programar.error}>{toApiError(programar.error).message}</Aviso>}<ProgramacionForm key={tab} clase={tab} fecha={data.fechaConsulta} vigencias={data} canales={canales.data ?? []} ocupado={programar.isPending} onEnviar={datos => programar.mutate(datos)} onCerrar={() => setFormulario(false)} /></DialogContent></Dialog>
    <Dialog open={confirmacion !== null} onOpenChange={v => { if (!v && !confirmar.isPending) setConfirmacion(null) }}><DialogContent><DialogHeader><DialogTitle>{confirmacion?.accion === 'fin' ? t("Programar fin de restricción") : t("Cancelar programación futura")}</DialogTitle><DialogDescription>{confirmacion?.titulo}. {t('El cambio requiere aprobación de otra persona y conservara el conjunto vigente.')}</DialogDescription></DialogHeader>{confirmacion?.accion === 'fin' && <label className="flex flex-col gap-2 text-sm">{t("Fecha final")}<Input type="date" min={data.fechaConsulta} value={fechaFinal} onChange={e => setFechaFinal(e.target.value)} /></label>}{confirmar.isError && <Aviso tono="error" error={confirmar.error}>{toApiError(confirmar.error).message}</Aviso>}<div className="flex justify-end gap-3"><Button variant="outline" onClick={() => setConfirmacion(null)} disabled={confirmar.isPending}>{t("Volver")}</Button><Button onClick={() => confirmacion && confirmar.mutate(confirmacion)} disabled={confirmar.isPending || !confirmacion}>{t("Enviar a aprobación")}</Button></div></DialogContent></Dialog>
  </div>
}

function filasDeVigencia(data: VigenciasProducto, clase: ClaseConjunto, canales: CupoCanal[], t: ReturnType<typeof useTranslateKnown>, traducir: ReturnType<typeof useTranslate>): EventoVigencia[] {
  const estado = (activo: boolean, desde: string, hasta: string | null) => !activo ? 'Inactivo o cancelado' : desde > data.fechaConsulta ? 'Programado' : hasta && hasta < data.fechaConsulta ? 'Historico' : 'Vigente'
  if (clase === 'condiciones') return data.condiciones.map(v => ({ id: v.idCondicion, titulo: t('Condiciones del modelo'), valores: { [t('Monto mínimo de apertura (USD)')]: v.montoAperturaMinimo, [t('Saldo minimo (USD)')]: v.saldoMinimo, [t('Tasa anual (%)')]: v.tasaInteresAnual, [t('Periodicidad de interes')]: v.periodicidadInteres ?? t('No definida'), [t('Mantenimiento (USD)')]: v.costoMantenimiento, [t('Periodicidad de mantenimiento')]: v.periodicidadCosto ?? t('No definida'), [t('Inactividad (meses)')]: v.mesesInactividad == null ? t('No definida') : String(v.mesesInactividad), [t('Cuentas existentes')]: v.aplicaACuentasExistentes ? t('Si') : t('No') }, desde: v.vigenciaDesde, hasta: v.vigenciaHasta, estado: estado(v.estado === 'Vigente' || v.estado === 'Programada', v.vigenciaDesde, v.vigenciaHasta), responsable: v.responsable }))
  if (clase === 'cupos') {
    const eventos: EventoVigencia[] = data.cupos.map(v => ({ id: v.idProductoCanalCupo, titulo: canales.find(c => c.idCanal === v.idCanal)?.nombreCanal ?? traducir('Canal {id}', { id: v.idCanal }), valores: { [t('Monto máximo por transacción (USD)')]: v.montoMaxTransaccion, [t('Límite diario (USD)')]: v.cupoDiarioMaximo, [t('Límite mensual (USD)')]: v.cupoMensualMaximo, [t('Número máximo de transacciones por día')]: String(v.maxTransaccionesDia) }, desde: v.vigenciaDesde, hasta: v.vigenciaHasta, estado: estado(v.estadoCupo === 'A', v.vigenciaDesde, v.vigenciaHasta), responsable: v.responsable }))
    for (const s of data.solicitudes) {
      if (s.clase !== 'cupos' || s.accion !== 'programar' || s.estado !== 'Ejecutada' || !s.datos || !Array.isArray(s.datos.cupos) || s.datos.cupos.length !== 0) continue
      const cancelada = data.solicitudes.some(c => c.accion === 'cancelar' && c.estado === 'Ejecutada' && c.idOrigen === s.idSolicitud)
      const desde = String(s.datos.vigenciaDesde), hasta = s.datos.vigenciaHasta == null ? null : String(s.datos.vigenciaHasta)
      eventos.push({ id: -s.idSolicitud, titulo: t('Sin canales habilitados'), desde, hasta, estado: estado(!cancelada, desde, hasta), responsable: s.responsable })
    }
    return eventos
  }
  return data.restricciones.map(v => ({ id: v.idRestriccion, titulo: data.tiposRestriccion.find(t => t.codigo === v.tipoCanonico)?.nombre ?? v.descripcion, valores: { [t('Descripcion')]: v.descripcion, [t('Dias')]: v.dias == null ? t('No aplica') : String(v.dias), [t('Monto (USD)')]: v.monto ?? t('No aplica'), [t('Cantidad')]: v.cantidad == null ? t('No aplica') : String(v.cantidad) }, desde: v.vigenciaDesde, hasta: v.vigenciaHasta, estado: estado(v.estado === 'A', v.vigenciaDesde, v.vigenciaHasta), responsable: v.responsable }))
}
