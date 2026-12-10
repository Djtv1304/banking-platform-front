import { Link, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { FileSpreadsheet } from 'lucide-react'
import { listarReportes } from '@/features/reportes/api/reportes.api'
import { hasAnyRole, hasPermission, useAuthStore, usePermisos } from '@/features/auth'
import { DecisionesRefinanciacion } from '@/features/credito/DecisionesRefinanciacion'
import { BandejaRevisionCredito } from '@/features/credito/BandejaRevisionCredito'
import { DesembolsoCredito } from '@/features/credito/DesembolsoCredito'
import { CREDITOS_NAVEGACION } from '@/features/credito/navegacion'
import { apiClient } from '@/shared/api'

const aprobaciones = '/creditos/aprobaciones'
const vistas = [
  { id: 'todas', texto: 'Todas', destino: aprobaciones },
  { id: 'solicitudes', texto: 'Solicitudes de crédito', destino: aprobaciones + '?vista=solicitudes' },
  { id: 'condiciones', texto: 'Revisiones de condiciones', destino: aprobaciones + '?vista=condiciones' },
] as const

const descripciones: Record<string, string> = {
  '/creditos/simulador': 'Compara condiciones y revisa la tabla de amortización.',
  '/creditos/solicitudes': 'Busca al cliente y abre sus solicitudes.',
  '/creditos/aprobaciones': 'Revisa las solicitudes asignadas a tu nivel y agencia.',
  '/creditos/desembolsos': 'Abre el flujo autorizado de desembolso.',
  '/creditos/seguimiento': 'Consulta cuotas, expediente, mora y liquidación.',
  '/creditos/cobros': 'Consulta el crédito y registra un pago autorizado.',
  '/creditos/evidencias': 'Revisa los documentos y requisitos para desembolso.',
  '/creditos/refinanciaciones': 'Compara el plan vigente con una revisión de las condiciones.',
  '/creditos/configuracion': 'Consulta las reglas y su vigencia.',
  '/reportes/CRE-01': 'Consulta la cartera conciliada por fecha, agencia y estado.'
}

const accesosPrioritarios = [
  { roles: ['APROBADOR_CREDITO'], rutas: [aprobaciones] },
  { roles: ['SUPERVISOR'], rutas: ['/creditos/desembolsos', '/creditos/evidencias'] },
  { roles: ['CAJERO'], rutas: ['/creditos/cobros'] },
  { roles: ['CONTADOR', 'AUDITOR'], rutas: ['/reportes/CRE-01', '/creditos/seguimiento'] },
  { roles: ['ASESOR'], rutas: ['/creditos/solicitudes', '/creditos/simulador', '/creditos/seguimiento'] },
  { roles: ['ADMIN'], rutas: ['/creditos/configuracion', '/reportes/CRE-01'] },
]

export function ResumenCredito() {
  const usuario = useAuthStore(estado => estado.user)
  const permisos = usePermisos()
  const roles = usuario?.roles ?? []
  const puedeRevisar = hasAnyRole(roles, ['APROBADOR_CREDITO'])
    && !hasAnyRole(roles, ['ASESOR'])
    && usuario?.permisos.includes('cre-solicitar:aprobar')
  const agencia = usuario?.idAgencia
  const pendientes = useQuery({
    queryKey: ['creditos', 'resumen-pendientes', usuario?.idUsuario, agencia],
    queryFn: async ({ signal }) => (await apiClient.get<{ idSolicitud: number }[]>('/api/v1/creditos/solicitudes', {
      params: { pagina: 1, limite: 1 }, signal,
    })).data.length > 0,
    enabled: puedeRevisar && Boolean(agencia),
    gcTime: 0,
    retry: false,
  })
  const reportes = useQuery({
    queryKey: ['reportes', 'catalogo'],
    queryFn: ({ signal }) => listarReportes(signal),
    enabled: hasAnyRole(usuario?.roles ?? [], ['ASESOR', 'ADMIN', 'CONTADOR', 'AUDITOR']),
  })
  const cartera = reportes.data?.find(reporte => reporte.codigo === 'CRE-01')
  const acciones = CREDITOS_NAVEGACION.filter(({ to, roles, permiso }) =>
    to !== '/creditos' && hasAnyRole(usuario?.roles ?? [], roles)
    && (!permiso || hasPermission(permisos, permiso)),
  )
  if (cartera) acciones.push({
    to: '/reportes/CRE-01', label: cartera.nombre, Icon: FileSpreadsheet,
    roles: [],
  })
  const orden = accesosPrioritarios
    .filter(grupo => hasAnyRole(roles, grupo.roles))
    .flatMap(grupo => grupo.rutas)
  const posicion = (ruta: string) => orden.includes(ruta) ? orden.indexOf(ruta) : orden.length
  acciones.sort((a, b) => posicion(a.to) - posicion(b.to))
  return <section className="mx-auto grid max-w-5xl gap-6" aria-labelledby="resumen-creditos">
    <header>
      <h1 id="resumen-creditos" className="text-3xl font-bold text-heading">Resumen de créditos</h1>
      <p className="mt-2 text-muted-foreground">Selecciona la operación que necesitas realizar.</p>
      {agencia && <p className="mt-2 text-sm text-muted-foreground">Agencia operativa <strong>{agencia}</strong></p>}
    </header>
    {pendientes.isSuccess && pendientes.data && <Link
      to={vistas[1].destino}
      className="w-fit rounded-md border border-border bg-card px-4 py-3 font-medium text-link hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2"
    >Hay solicitudes de crédito por revisar</Link>}
    {acciones.length === 0
      ? <p>No hay operaciones de crédito disponibles con tus permisos actuales.</p>
      : <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {acciones.map(({ to, label, Icon }) => <li key={to}>
          <Link to={to} className="flex h-full items-start gap-3 rounded-xl border border-border bg-card p-4 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2">
            <Icon aria-hidden="true" className="mt-1 size-5 shrink-0 text-link" />
            <span><span className="block font-semibold text-heading">{label}</span>
              <span className="mt-1 block text-sm text-muted-foreground">{descripciones[to]}</span>
            </span>
          </Link>
        </li>)}
      </ul>}
  </section>
}

export function AprobacionesCredito() {
  const agencia = useAuthStore(estado => estado.user?.idAgencia)
  const puedeDecidir = useAuthStore(estado => estado.user?.permisos.includes('cre-solicitar:aprobar'))
  const [params] = useSearchParams()
  const solicitada = params.get('vista')
  const vista = puedeDecidir && (solicitada === 'solicitudes' || solicitada === 'condiciones') ? solicitada : 'todas'
  return <div className="grid gap-4">
    <header className="grid gap-2">
      <h1 className="text-3xl font-bold text-heading">Aprobaciones de crédito</h1>
      {agencia && <p className="text-sm text-muted-foreground">Agencia operativa <strong>{agencia}</strong></p>}
    </header>
    {agencia ? <div key={agencia} className="grid gap-5">
      {puedeDecidir && <nav aria-label="Vistas de aprobaciones"><ul className="flex flex-wrap gap-2">
        {vistas.map(({ id, texto, destino }) => <li key={id}>
          <Link to={destino} aria-current={vista === id ? 'page' : undefined}
            className="block rounded-md border border-border px-3 py-2 text-sm text-link hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 aria-[current=page]:bg-muted aria-[current=page]:font-semibold">
            {texto}
          </Link>
        </li>)}
      </ul></nav>}
      {vista !== 'condiciones' && <BandejaRevisionCredito agencia={agencia} />}
      {puedeDecidir && vista !== 'solicitudes' && <DecisionesRefinanciacion agencia={agencia} />}
    </div>
      : <p role="status">Selecciona una agencia operativa para revisar solicitudes.</p>}
  </div>
}

export function DesembolsosCredito() {
  const agencia = useAuthStore(estado => estado.user?.idAgencia)
  return <div className="grid gap-4">
    <h1 className="text-3xl font-bold text-heading">Desembolsos</h1>
    {agencia ? <DesembolsoCredito key={agencia} /> : <p role="status">Selecciona una agencia operativa para desembolsar.</p>}
  </div>
}
