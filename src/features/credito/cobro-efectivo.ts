/**
 * E9-09 / B26 · Quién cobra un crédito en efectivo, según las rutas del backend:
 * - cuota en ventanilla (`POST /caja/jornadas/{id}/pagos-credito`): rol CAJERO, `cre-pago` y `caj-deposito`;
 * - cancelación en efectivo (`POST /creditos/{id}/pagos/cancelacion/efectivo`): rol CAJERO y `cre-pago`.
 * El backend vuelve a comprobarlo; esto solo evita ofrecer lo que respondería 403.
 */
export const PERMISO_COBRO_CREDITO = 'cre-pago'
export const PERMISO_CUOTA_EFECTIVO = 'caj-deposito'

export function cobroEnEfectivo(roles: readonly string[], permisos: readonly string[]) {
  const cancelacion = roles.includes('CAJERO') && permisos.includes(PERMISO_COBRO_CREDITO)
  return { cuota: cancelacion && permisos.includes(PERMISO_CUOTA_EFECTIVO), cancelacion }
}
