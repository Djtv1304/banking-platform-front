/*
 * Roles de la ventanilla. La jornada propia (CAJ-04) y su apertura (CAJ-03) son solo del CAJERO en el
 * backend; la historia habla de permisos `CAJ-*`, pero develop valida por rol.
 *
 * ⚠️ Solo decide qué se MUESTRA: el backend valida el rol en cada endpoint.
 */
export const CAJA_ROLES = {
  cajasFisicas: ['CAJERO', 'SUPERVISOR', 'ADMIN'],
  jornadas: ['SUPERVISOR', 'CONTADOR', 'AUDITOR'],
  /** CAJ-03, CAJ-04, CAJ-08 y CAJ-12 sobre la jornada propia */
  ventanilla: ['CAJERO'],
  /** E7-02 · El supervisor o el administrador confirma o rechaza las dotaciones que piden los cajeros */
  confirmarDotacion: ['SUPERVISOR', 'ADMIN'],
  /** E7-09 · CAJ-15 y CAJ-17: el supervisor o el administrador autorizan la diferencia y confirman el efectivo devuelto */
  confirmarCierre: ['SUPERVISOR', 'ADMIN'],
  /** E7-12 · Fin de día de la agencia (solo consulta) */
  finDeDia: ['SUPERVISOR', 'CONTADOR', 'AUDITOR'],
} as const satisfies Record<string, readonly string[]>
