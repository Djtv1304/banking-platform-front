// Archivo Barril (Barrel file): Centraliza y controla la API pública de este módulo.
// Sirve para exportar únicamente los componentes, hooks o tipos que otros módulos necesitan usar, ocultando los archivos internos.

export { BuscarCuentasPage } from '@/features/cuenta/pages/BuscarCuentasPage'
export { DetalleCuentaPage } from '@/features/cuenta/pages/DetalleCuentaPage'
export { CuposCuentaPage } from '@/features/cuenta/pages/CuposCuentaPage'
export { MovimientosCuentaPage } from '@/features/cuenta/pages/MovimientosCuentaPage'
export { AbrirCuentaPage } from '@/features/cuenta/pages/AbrirCuentaPage'
export { EstadoCuentaBadge } from '@/features/cuenta/components/EstadoCuentaBadge'
export { useAutorizadosCuenta, useBuscarCuentas, useCuenta } from '@/features/cuenta/hooks/useCuentas'
export { etiquetaTipoCuenta } from '@/features/cuenta/lib/formato'
export type { Cuenta } from '@/features/cuenta/api/cuentas.contract'
