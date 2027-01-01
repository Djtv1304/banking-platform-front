/**
 * La cuenta que pinta la ventanilla. De otra agencia se prefiere el detalle (trae el titular); si el
 * servidor no lo entrega, se opera con el resumen de la búsqueda. `errorUpdateCount` no vuelve a cero al
 * reintentar, así que un reintento en segundo plano no desmonta el formulario que se está llenando.
 */
export function elegirCuenta<T>(esLocal: boolean, detalle: { data?: T; errorUpdateCount: number }, resumen: T | undefined) {
  if (esLocal) return detalle.data
  return detalle.data ?? (detalle.errorUpdateCount > 0 ? resumen : undefined)
}
