import { CODIGO_CORTE } from '@/features/contabilidad/api/corte.contract'
import { etiquetaContable } from '@/features/contabilidad/lib/etiquetas'
import { responsable } from '@/features/aprobaciones/lib/presentacion'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { estadoResueltoSchema, type BandejaNombre, type EstadoResuelto } from '@/features/aprobaciones/api/aprobaciones.contract'
import { useAccesosAprobaciones, useBandejaAprobaciones, useContextoCorte } from '@/features/aprobaciones/hooks/useAprobaciones'
import { Aviso, Badge, Button, Cargando, Paginacion } from '@/shared/ui'
import { ErrorApi } from '@/shared/ui/error-api'
import { ExportarCsvButton } from '@/features/organizacion/components/ExportarCsvButton'
import { PERMISOS, useAuthStore, usePermisos } from '@/features/auth'
import { PestanaHistorialAprobaciones } from '@/features/aprobaciones/components/PestanaHistorialAprobaciones'
import { puedeVerHistorialAprobaciones } from '@/features/aprobaciones/lib/historial'

const nombres: Record<BandejaNombre, string> = { pendientes: 'Pendientes para mi', mias: 'Mis solicitudes', resueltas: 'Resueltas', aprobadas: 'Cortes aprobados' }


export function AprobacionesPage() {
  const soloAuditoria = useAuthStore((state) => {
    const user = state.user
    return !!user && (user.roles.length === 1 && user.roles[0] === 'AUDITOR' || user.roles.length === 0 && user.permisos.includes('org-exportar'))
  })
  const verHistorial = useAuthStore((state) => puedeVerHistorialAprobaciones(state.user?.roles))
  const puedeAprobarCorte = usePermisos().includes(PERMISOS.corteAprobar)
  const contextoCorte = useContextoCorte(puedeAprobarCorte)
  const verCortesAprobados = puedeAprobarCorte && contextoCorte.esMatriz
  const [historial, setHistorial] = useState(false)
  const [parametros] = useSearchParams()
  const [seleccionada, setBandeja] = useState<BandejaNombre>(
    soloAuditoria ? 'resueltas' : parametros.get('bandeja') === 'mias' ? 'mias' : parametros.get('bandeja') === 'aprobadas' ? 'aprobadas' : 'pendientes',
  )
  const bandeja = seleccionada === 'aprobadas' && !verCortesAprobados ? 'pendientes' : seleccionada
  const [page, setPage] = useState(1)
  const [estado, setEstado] = useState<EstadoResuelto>()
  const estadoFiltro = bandeja === 'resueltas' ? estado : undefined
  const [ahora, setAhora] = useState(Date.now)
  const accesos = useAccesosAprobaciones()
  const listado = useBandejaAprobaciones(bandeja, page, accesos.data?.puedeVer === true, estadoFiltro)
  if (accesos.isPending) return <Cargando texto="Comprobando acceso a aprobaciones..." />
  if (accesos.isError) return <ErrorApi error={accesos.error} reintentar={() => void accesos.refetch()} />
  if (!accesos.data.puedeVer) return <Aviso>No tienes acceso a esta bandeja.</Aviso>
  return <section className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-semibold text-heading">Aprobaciones</h1><p className="mt-1 text-sm text-muted-foreground">Revisa las solicitudes y sus cambios antes de aprobarlas o rechazarlas.</p></div><Button variant="outline" disabled={listado.isFetching} onClick={() => { setAhora(Date.now()); void listado.refetch(); void accesos.refetch() }}>Actualizar</Button></header>
    <nav aria-label="Bandejas de aprobaciones" className="flex flex-wrap gap-2">{(soloAuditoria ? ['resueltas'] as const : Object.keys(nombres) as BandejaNombre[]).filter(nombre => nombre !== 'aprobadas' || verCortesAprobados).map((nombre) => <Button key={nombre} variant={!historial && nombre === bandeja ? 'default' : 'outline'} aria-pressed={!historial && nombre === bandeja} onClick={() => { setHistorial(false); setBandeja(nombre); setPage(1) }}>{nombres[nombre]}{nombre === 'pendientes' && <Badge variant="secondary">{accesos.data.pendientesParaMi}</Badge>}</Button>)}{verHistorial && <Button variant={historial ? 'default' : 'outline'} aria-pressed={historial} onClick={() => setHistorial(true)}>Historial</Button>}</nav>
    {historial ? <PestanaHistorialAprobaciones /> : <>
    {bandeja === 'resueltas' && <label className="flex w-fit items-center gap-2 text-sm">
      Estado del historial
      <select className="rounded-md border border-border bg-background px-2 py-1" value={estado ?? ''} onChange={(event) => {
        const seleccion = estadoResueltoSchema.safeParse(event.currentTarget.value)
        setEstado(seleccion.success ? seleccion.data : undefined)
        setPage(1)
      }}>
        <option value="">Todos</option>
        {estadoResueltoSchema.options.map((opcion) => <option key={opcion}>{opcion}</option>)}
      </select>
    </label>}
    <ExportarCsvButton ruta="/api/v1/aprobaciones" parametros={{ bandeja, page: String(page), ...(estadoFiltro ? { estado: estadoFiltro } : {}) }} archivo="aprobaciones.csv" etiqueta="Exportar página CSV" />
    {listado.isPending ? <Cargando texto="Cargando solicitudes..." /> : listado.isError ? <ErrorApi error={listado.error} reintentar={() => void listado.refetch()} /> : listado.data.items.length === 0 ? <Aviso>No hay solicitudes en esta bandeja.</Aviso> : <>
      <div className="overflow-x-auto rounded-xl border border-border"><table className="w-full text-left text-sm"><caption className="sr-only">{nombres[bandeja]}</caption><thead className="bg-muted/50"><tr>{['Solicitud', 'Objetivo', 'Agencia', 'Responsable', 'Estado', 'Creada'].map((t) => <th scope="col" className="p-3" key={t}>{t}</th>)}</tr></thead><tbody>{listado.data.items.map((s) => <tr key={s.idSolicitud} className="border-t border-border"><td className="p-3">{soloAuditoria ? <span>#{s.idSolicitud}</span> : <Link className="rounded font-medium text-link underline focus-visible:outline-2" to={`/aprobaciones/${s.idSolicitud}`}>#{s.idSolicitud}</Link>}{s.estado === 'Pendiente' && Math.max(ahora, listado.dataUpdatedAt) - Date.parse(s.fechaSolicitud) >= listado.data.diasResaltar * 86400000 && <Badge className="ml-2" variant="outline">Antigua</Badge>}</td><td className="p-3">{s.codigoTransaccion === CODIGO_CORTE ? 'Corte contable' : s.tipoObjetivo === 'PlantillaAsiento' ? etiquetaContable(s.tipoObjetivo) : s.tipoObjetivo}: {s.idObjetivo}</td><td className="p-3">{s.idAgencia ?? 'Institucional'}</td><td className="p-3">{responsable(s.solicitante)}</td><td className="p-3"><Badge variant="outline">{s.codigoTransaccion === CODIGO_CORTE && s.estado === 'Aprobada' ? 'Aprobada · En recuperación' : s.estado}</Badge></td><td className="p-3"><time dateTime={s.fechaSolicitud}>{new Date(s.fechaSolicitud).toLocaleString('es-EC', { timeZone: 'America/Guayaquil' })}</time></td></tr>)}</tbody></table></div>
    </>}
    {listado.data && !listado.isError && <Paginacion resumen={`${listado.data.total} solicitudes`} page={page} totalPaginas={Math.max(1, Math.ceil(listado.data.total / listado.data.pageSize))} ocupado={listado.isFetching} onCambiar={setPage} />}
    </>}
  </section>
}
