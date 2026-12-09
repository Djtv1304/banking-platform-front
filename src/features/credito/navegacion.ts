import { Banknote, Calculator, FilePenLine, ClipboardCheck, FilePlus, HandCoins, LayoutDashboard, ScrollText, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import { CREDITOS_ROLES, PERMISOS, type Permiso } from '@/features/auth'

export const CREDITOS_NAVEGACION: {
  to: string; label: string; Icon: typeof Banknote; roles: readonly string[]; permiso?: Permiso; end?: boolean
}[] = [
  { to: '/creditos', label: 'Resumen de créditos', Icon: LayoutDashboard, roles: CREDITOS_ROLES.modulo, end: true },
  { to: '/creditos/simulador', label: 'Simulador', Icon: Calculator, roles: CREDITOS_ROLES.consultar },
  { to: '/creditos/solicitudes', label: 'Solicitudes', Icon: FilePlus, roles: CREDITOS_ROLES.consultar },
  { to: '/creditos/aprobaciones', label: 'Aprobaciones de crédito', Icon: ClipboardCheck, roles: CREDITOS_ROLES.revision },
  { to: '/creditos/desembolsos', label: 'Desembolsos', Icon: Banknote, roles: CREDITOS_ROLES.desembolso, permiso: PERMISOS.creditosDesembolsar },
  { to: '/creditos/seguimiento', label: 'Seguimiento de créditos', Icon: ScrollText, roles: CREDITOS_ROLES.seguimiento },
  { to: '/creditos/cobros', label: 'Pagos de créditos', Icon: HandCoins, roles: CREDITOS_ROLES.pagarCuota, permiso: PERMISOS.creditosCobrar },
  { to: '/creditos/evidencias', label: 'Validación de evidencias', Icon: ShieldCheck, roles: CREDITOS_ROLES.validarEvidencia, permiso: PERMISOS.creditosValidarEvidencia },
  { to: '/creditos/refinanciaciones', label: 'Refinanciamiento y reestructuración', Icon: FilePenLine, roles: CREDITOS_ROLES.consultar, permiso: PERMISOS.creditosRefinanciar },
  { to: '/creditos/configuracion', label: 'Configuración de créditos', Icon: SlidersHorizontal, roles: CREDITOS_ROLES.consultar },
]
