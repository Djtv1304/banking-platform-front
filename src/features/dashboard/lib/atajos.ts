import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Banknote,
  Calculator,
  CalendarCheck,
  ClipboardCheck,
  CreditCard,
  FilePlus,
  FileSpreadsheet,
  HandCoins,
  Landmark,
  ReceiptText,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  UserPlus,
  Vault,
  WalletCards,
  type LucideIcon,
} from 'lucide-react'

import {
  CLIENTES_ROLES,
  CREDITOS_ROLES,
  CUENTAS_ROLES,
  hasAnyRole,
  MAX_ATAJOS,
  permiteFuncion,
  permiteModulo,
  permiteSeccion,
  PERMISOS,
  rutaDelegada,
  TARJETAS_ROLES,
  type MeResponse,
  type Permiso,
} from '@/features/auth'
import { BOVEDA_ROLES } from '@/features/boveda'
import { CAJA_ROLES } from '@/features/caja'
import { PARAMETROS_ROLES } from '@/features/parametros'
import { TRANSACCIONES_ROLES } from '@/features/transacciones'
import { ROLES_GESTION_USUARIOS } from '@/features/usuarios'
import type { Message } from '@/shared/i18n/catalog'

export interface QuickAction {
  clave: string
  label: Message
  Icon: LucideIcon
  to: string
  funcion?: string
  roles?: readonly string[]
  permiso?: Permiso
}

export const DEFAULT_ATAJOS_COUNT = 3

export const QUICK_ACTIONS: readonly QuickAction[] = [
  { clave: 'registrar-cliente', label: 'Registrar cliente', Icon: UserPlus, to: '/registrar-cliente', funcion: 'clientes.registrar', permiso: PERMISOS.clientesEditar },
  { clave: 'buscar-cliente', label: 'Buscar cliente', Icon: Search, to: '/clientes-busqueda', funcion: 'clientes.consultar', roles: CLIENTES_ROLES.consultar },
  { clave: 'abrir-cuenta', label: 'Apertura de cuenta', Icon: WalletCards, to: '/cuentas/abrir', funcion: 'cuentas.abrir', permiso: PERMISOS.cuentasAbrir },
  { clave: 'consultar-cuentas', label: 'Consultar cuentas', Icon: Landmark, to: '/cuentas', funcion: 'cuentas.consultar', roles: CUENTAS_ROLES.consultar },
  { clave: 'consultar-tarjetas', label: 'Consultar tarjetas', Icon: CreditCard, to: '/tarjetas', funcion: 'tarjetas.consultar', roles: TARJETAS_ROLES.consultar },
  { clave: 'solicitar-tarjeta', label: 'Solicitar tarjeta', Icon: FilePlus, to: '/solicitar-tarjeta', funcion: 'tarjetas.emitir', permiso: PERMISOS.tarjetasEmitir },
  { clave: 'mi-ventanilla', label: 'Mi ventanilla', Icon: Store, to: '/caja', roles: CAJA_ROLES.ventanilla },
  { clave: 'caja-depositos', label: 'Depósitos en caja', Icon: ArrowDownToLine, to: '/caja/depositos', roles: CAJA_ROLES.ventanilla },
  { clave: 'caja-retiros', label: 'Retiros en caja', Icon: ArrowUpFromLine, to: '/caja/retiros', roles: CAJA_ROLES.ventanilla },
  { clave: 'caja-transferencias', label: 'Transferencias en caja', Icon: ArrowLeftRight, to: '/caja/transferencias', roles: CAJA_ROLES.ventanilla },
  { clave: 'simulador-credito', label: 'Simulador de crédito', Icon: Calculator, to: '/creditos/simulador', roles: CREDITOS_ROLES.consultar },
  { clave: 'solicitudes-credito', label: 'Solicitudes de crédito', Icon: FilePlus, to: '/creditos/solicitudes', roles: CREDITOS_ROLES.consultar },
  { clave: 'cobros-credito', label: 'Pagos de créditos', Icon: HandCoins, to: '/creditos/cobros', roles: CREDITOS_ROLES.pagarCuota, permiso: PERMISOS.creditosCobrar },
  { clave: 'aprobaciones-credito', label: 'Aprobaciones de crédito', Icon: ClipboardCheck, to: '/creditos/aprobaciones', roles: CREDITOS_ROLES.revision },
  { clave: 'desembolsos-credito', label: 'Desembolsos', Icon: Banknote, to: '/creditos/desembolsos', roles: CREDITOS_ROLES.desembolso, permiso: PERMISOS.creditosDesembolsar },
  { clave: 'transacciones', label: 'Consultar transacciones', Icon: ReceiptText, to: '/transacciones', roles: TRANSACCIONES_ROLES },
  { clave: 'bovedas', label: 'Bóvedas', Icon: Vault, to: '/bovedas', roles: BOVEDA_ROLES.acceso },
  { clave: 'caja-dotaciones', label: 'Dotaciones y devoluciones por confirmar', Icon: Banknote, to: '/caja/dotaciones', roles: CAJA_ROLES.confirmarDotacion },
  { clave: 'caja-cierres', label: 'Cierres por confirmar', Icon: ClipboardCheck, to: '/caja/cierres', roles: CAJA_ROLES.confirmarCierre },
  { clave: 'caja-fin-de-dia', label: 'Fin de día', Icon: CalendarCheck, to: '/caja/fin-de-dia', roles: CAJA_ROLES.finDeDia },
  { clave: 'parametros', label: 'Parámetros', Icon: SlidersHorizontal, to: '/parametros', roles: PARAMETROS_ROLES },
  { clave: 'usuarios', label: 'Usuarios del sistema', Icon: ShieldCheck, to: '/usuarios', funcion: 'usuarios.consultar', roles: ROLES_GESTION_USUARIOS },
  { clave: 'reportes', label: 'Reportes', Icon: FileSpreadsheet, to: '/reportes' },
]

export function filtrarAtajosDisponibles(user: MeResponse, permisos: readonly Permiso[], delegadas: ReadonlySet<string> = new Set()): QuickAction[] {
  return QUICK_ACTIONS.filter((action) =>
    permiteModulo(action.to, user.modulos) && (rutaDelegada(action.to, delegadas) || (action.funcion && user.autorizacion?.activa
      ? permiteFuncion(user.autorizacion, action.funcion, false)
      : (!action.roles || hasAnyRole(user.roles, action.roles)) &&
        (!action.permiso || permisos.includes(action.permiso)) &&
        permiteSeccion(action.to, user.accesosSecciones))),
  )
}

export function resolverAtajosVisibles(disponibles: readonly QuickAction[], clavesGuardadas?: readonly string[]): QuickAction[] {
  if (!clavesGuardadas?.length) return disponibles.slice(0, DEFAULT_ATAJOS_COUNT)
  const porClave = new Map(disponibles.map((accion) => [accion.clave, accion]))
  const vistas = new Set<string>()
  const resueltas: QuickAction[] = []
  for (const clave of clavesGuardadas) {
    if (vistas.has(clave)) continue
    const accion = porClave.get(clave)
    if (!accion) continue
    vistas.add(clave)
    resueltas.push(accion)
    if (resueltas.length >= MAX_ATAJOS) break
  }
  return resueltas.length > 0 ? resueltas : disponibles.slice(0, DEFAULT_ATAJOS_COUNT)
}

export function moverAtajo(claves: readonly string[], indice: number, direccion: 'subir' | 'bajar'): string[] {
  const destino = direccion === 'subir' ? indice - 1 : indice + 1
  if (indice < 0 || indice >= claves.length || destino < 0 || destino >= claves.length) {
    return [...claves]
  }
  const siguiente = [...claves]
  ;[siguiente[indice], siguiente[destino]] = [siguiente[destino], siguiente[indice]]
  return siguiente
}
