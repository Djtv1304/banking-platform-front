// Archivo Barril (Barrel file): Centraliza y controla la API pública de este módulo.
// Sirve para exportar únicamente los componentes, hooks o tipos que otros módulos necesitan usar, ocultando los archivos internos.

export { CONTABILIDAD_ROLES, PLANTILLAS_ROLES } from '@/features/contabilidad/api/contabilidad.contract'
export type { CuentaContable } from '@/features/contabilidad/api/contabilidad.contract'
export { etiquetaEstadoAsiento } from '@/features/contabilidad/lib/asientos'
export { ConAvisoApertura } from '@/features/contabilidad/components/AvisoApertura'
export { PlanCuentasPage } from '@/features/contabilidad/pages/PlanCuentasPage'
export { AsientosPage } from '@/features/contabilidad/pages/AsientosPage'
export { BalanceComprobacionPage } from '@/features/contabilidad/pages/BalanceComprobacionPage'
export { LibroMayorPage } from '@/features/contabilidad/pages/LibroMayorPage'
export { NuevoAsientoPage } from '@/features/contabilidad/pages/NuevoAsientoPage'
export { FechaContablePage } from '@/features/contabilidad/pages/FechaContablePage'
export { CuentasProductoPage } from '@/features/contabilidad/pages/CuentasProductoPage'
export { TiposConceptosPage } from '@/features/contabilidad/pages/TiposConceptosPage'
export { CuentasSubproducto } from '@/features/contabilidad/components/CuentasSubproducto'
