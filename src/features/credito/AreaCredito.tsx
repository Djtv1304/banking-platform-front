import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Link, Navigate, useSearchParams } from 'react-router'
import { CREDITOS_ROLES, AvisoReemplazo, hasAnyRole, hasPermission, rutaDelegada, useAuthStore, useEncargosVigentes, usePermisos } from '@/features/auth'
import { DecisionesRefinanciacion } from '@/features/credito/DecisionesRefinanciacion'
import { BandejaRevisionCredito } from '@/features/credito/BandejaRevisionCredito'
import { DesembolsoCredito } from '@/features/credito/DesembolsoCredito'
import { CREDITOS_NAVEGACION } from '@/features/credito/navegacion'

const aprobaciones = '/creditos/aprobaciones'
const vistas = [
  { id: 'todas', texto: 'Todas', destino: aprobaciones },
  { id: 'solicitudes', texto: 'Solicitudes de crédito', destino: aprobaciones + '?vista=solicitudes' },
  { id: 'condiciones', texto: 'Revisiones de condiciones', destino: aprobaciones + '?vista=condiciones' },
] as const

const accesosPrioritarios = [
  { roles: ['APROBADOR_CREDITO'], rutas: [aprobaciones] },
  { roles: ['SUPERVISOR'], rutas: ['/creditos/desembolsos', '/creditos/evidencias'] },
  { roles: ['CAJERO'], rutas: ['/creditos/cobros'] },
  { roles: ['CONTADOR', 'AUDITOR'], rutas: ['/creditos/seguimiento'] },
  { roles: ['ASESOR'], rutas: ['/creditos/solicitudes', '/creditos/simulador', '/creditos/seguimiento'] },
  { roles: ['ADMIN'], rutas: ['/creditos/configuracion'] },
]

export function InicioCredito() {
  const t = useTranslate()
  const usuario = useAuthStore(estado => estado.user)
  const permisos = usePermisos()
  const roles = usuario?.roles ?? []
  const { acciones: delegadas, cargando } = useEncargosVigentes()
  const autorizadas = CREDITOS_NAVEGACION.filter(accion =>
    rutaDelegada(accion.to, delegadas) || (hasAnyRole(roles, accion.roles) && (!accion.permiso || hasPermission(permisos, accion.permiso))),
  )
  const prioritaria = accesosPrioritarios
    .filter(grupo => hasAnyRole(roles, grupo.roles))
    .flatMap(grupo => grupo.rutas)
    .find(ruta => autorizadas.some(accion => accion.to === ruta))
  const destino = prioritaria ?? autorizadas[0]?.to
  if (!destino && cargando) return null
  return destino ? <Navigate replace to={destino} /> : <p>{t("No hay operaciones de crédito autorizadas para tu perfil.")}</p>
}

export function AprobacionesCredito() {
  const localize = useTranslateKnown()
  const t = useTranslate()
  const agencia = useAuthStore(estado => estado.user?.idAgencia)
  const propio = useAuthStore(estado => Boolean(estado.user?.permisos.includes('cre-solicitar:aprobar')))
  const { acciones: delegadas } = useEncargosVigentes()
  const resuelve = propio || delegadas.has('creditos.solicitud.resolver')
  const condiciones = propio || delegadas.has('creditos.refinanciacion.decidir')
  // Las dos pestañas solo tienen sentido si hay algo que ver en ambas
  const puedeDecidir = resuelve && condiciones
  // Con rol de aprobación la bandeja se ofrece aunque falte el permiso: ahí solo se consulta
  const aprobador = useAuthStore(estado => hasAnyRole(estado.user?.roles ?? [], CREDITOS_ROLES.revision))
  // Solo se oculta a quien entra únicamente para decidir refinanciaciones por encargo
  const verSolicitudes = resuelve || aprobador || !delegadas.has('creditos.refinanciacion.decidir')
  const [params] = useSearchParams()
  const solicitada = params.get('vista')
  const vista = puedeDecidir && (solicitada === 'solicitudes' || solicitada === 'condiciones') ? solicitada : 'todas'
  return <div className="mx-auto grid w-full max-w-6xl min-w-0 grid-cols-1 gap-5">
    <header className="grid gap-2">
      <h1 className="text-3xl font-bold text-heading">{t("Aprobaciones de crédito")}</h1>
      {agencia && <p className="text-sm text-muted-foreground">{t("Agencia operativa")} <strong>{agencia}</strong></p>}
    </header>
    {agencia ? <div key={agencia} className="grid min-w-0 grid-cols-1 gap-5">
      {puedeDecidir && <nav aria-label={t("Vistas de aprobaciones")}><ul className="flex w-full flex-wrap gap-1 rounded-2xl border border-border bg-field p-1 sm:w-fit">
        {vistas.map(({ id, texto, destino }) => <li key={id}>
          <Link to={destino} aria-current={vista === id ? 'page' : undefined}
            className="flex min-h-10 items-center rounded-xl px-4 py-2 text-sm font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-card aria-[current=page]:text-heading aria-[current=page]:shadow-sm">
            {localize(texto)}
          </Link>
        </li>)}
      </ul></nav>}
      {!propio && <AvisoReemplazo acciones={['creditos.solicitud.resolver', 'creditos.refinanciacion.decidir']} />}
      {verSolicitudes && vista !== 'condiciones' && <BandejaRevisionCredito agencia={agencia} />}
      {condiciones && vista !== 'solicitudes' && <DecisionesRefinanciacion agencia={agencia} />}
    </div>
      : <p role="status">{t("Selecciona una agencia operativa para revisar solicitudes.")}</p>}
  </div>
}

export function DesembolsosCredito() {
  const t = useTranslate()
  const agencia = useAuthStore(estado => estado.user?.idAgencia)
  const usuario = useAuthStore(estado => estado.user?.idUsuario)
  return <div className="grid gap-4">
    <h1 className="text-3xl font-bold text-heading">{t("Desembolsos")}</h1>
    {agencia ? <DesembolsoCredito key={`${usuario}:${agencia}`} agencia={agencia} /> : <p role="status">{t("Selecciona una agencia operativa para desembolsar.")}</p>}
  </div>
}
