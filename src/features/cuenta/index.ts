// Archivo Barril (Barrel file): Centraliza y controla la API pública de este módulo.
// Sirve para exportar únicamente los componentes, hooks o tipos que otros módulos necesitan usar, ocultando los archivos internos.

export { EstadoCuentaBadge } from '@/features/cuenta/components/EstadoCuentaBadge'
export { BotonCertificado } from '@/features/cuenta/components/BotonCertificado'
export { useAutorizadosCuenta, useBuscarCuentas, useCuenta } from '@/features/cuenta/hooks/useCuentas'
export { etiquetaTipoCuenta } from '@/features/cuenta/lib/formato'
export type { Cuenta } from '@/features/cuenta/api/cuentas.contract'
