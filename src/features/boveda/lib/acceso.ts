/*
 * Roles de cada operación de bóveda.
 *
 * La agencia operativa y la identidad también se validan en el servidor.
 */
export const BOVEDA_ROLES = {
  /** BOV-01 */
  listar: ['CAJERO', 'SUPERVISOR', 'CONTADOR', 'ADMIN'],
  /** BOV-02 */
  consultar: ['CAJERO', 'SUPERVISOR', 'CONTADOR', 'ADMIN'],
  /** BOV-03 */
  movimientos: ['SUPERVISOR', 'CONTADOR', 'AUDITOR', 'ADMIN'],
  /** BOV-05 */
  registrarArqueo: ['SUPERVISOR', 'ADMIN'],
  aprobarArqueo: ['SUPERVISOR', 'ADMIN'],
  resolverNovedad: ['SUPERVISOR', 'ADMIN'],
  /** BOV-07 */
  arqueos: ['SUPERVISOR', 'CONTADOR', 'AUDITOR', 'ADMIN'],
  /** SMV-01 */
  solicitarMovimiento: ['CAJERO', 'SUPERVISOR', 'ADMIN'],
  /** SMV-02 y SMV-03 */
  solicitudes: ['CAJERO', 'SUPERVISOR', 'CONTADOR', 'AUDITOR', 'ADMIN'],
  /** SMV-04 y SMV-05 */
  resolverSolicitud: ['SUPERVISOR', 'ADMIN'],
  /** SMV-04 y SMV-05 por separado: son lo único de las solicitudes que se delega */
  aprobarSolicitud: ['SUPERVISOR', 'ADMIN'],
  rechazarSolicitud: ['SUPERVISOR', 'ADMIN'],
  /** SMV-06 */
  cancelarSolicitud: ['CAJERO', 'SUPERVISOR', 'ADMIN'],
  /** Menú y rutas: cualquiera que tenga al menos una operación */
  acceso: ['CAJERO', 'SUPERVISOR', 'CONTADOR', 'AUDITOR', 'ADMIN'],
} as const satisfies Record<string, readonly string[]>

export type OperacionBoveda = Exclude<keyof typeof BOVEDA_ROLES, 'acceso'>

export type AccesoBoveda = Record<OperacionBoveda, boolean>

const OPERACIONES = Object.keys(BOVEDA_ROLES).filter((clave): clave is OperacionBoveda => clave !== 'acceso')

/** PAR-I06 · Lo que abre cada acción delegada: la decisión y las lecturas sin las que no puede tomarse */
const DELEGADAS: Readonly<Record<string, readonly OperacionBoveda[]>> = {
  'boveda.arqueo.aprobar': ['listar', 'consultar', 'arqueos', 'aprobarArqueo'],
  'boveda.novedad.resolver': ['listar', 'consultar', 'arqueos', 'resolverNovedad'],
  'boveda.movimiento.aprobar': ['listar', 'consultar', 'solicitudes', 'aprobarSolicitud'],
  'boveda.movimiento.rechazar': ['listar', 'consultar', 'solicitudes', 'rechazarSolicitud'],
}

/** Qué operaciones puede ver el usuario según sus roles y sus encargos vigentes */
export function accesoBoveda(roles: readonly string[], delegadas: ReadonlySet<string> = new Set()): AccesoBoveda {
  const propios = roles.map((rol) => rol.trim().toUpperCase())
  const puede = (operacion: OperacionBoveda) =>
    propios.some((rol) => (BOVEDA_ROLES[operacion] as readonly string[]).includes(rol))
    || [...delegadas].some((accion) => DELEGADAS[accion]?.includes(operacion))
  return Object.fromEntries(OPERACIONES.map((operacion) => [operacion, puede(operacion)])) as AccesoBoveda
}
