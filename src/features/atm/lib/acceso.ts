/* Roles de la administración de ATM. El servidor vuelve a validar cada operación. */
export const ATM_ROLES = {
  terminales: ['SUPERVISOR', 'ADMIN'],
  /** Alta de ATM y configuración de gavetas: solo ADMIN (ATM11 y ATM13) */
  administrarTerminales: ['ADMIN'],
  /** Pedir abastecimiento o descarga: SUPERVISOR y ADMIN (ATM14) */
  pedirEfectivo: ['SUPERVISOR', 'ADMIN'],
  solicitudes: ['SUPERVISOR', 'ADMIN'],
  cuadres: ['SUPERVISOR', 'CONTADOR', 'AUDITOR', 'ADMIN'],
  operarCuadre: ['SUPERVISOR', 'ADMIN'],
  acceso: ['SUPERVISOR', 'CONTADOR', 'AUDITOR', 'ADMIN'],
} as const satisfies Record<string, readonly string[]>

export type OperacionAtm = Exclude<keyof typeof ATM_ROLES, 'acceso'>

export function accesoAtm(roles: readonly string[]): Record<OperacionAtm, boolean> {
  const propios = roles.map((rol) => rol.trim().toUpperCase())
  const puede = (op: OperacionAtm) => propios.some((rol) => (ATM_ROLES[op] as readonly string[]).includes(rol))
  return { terminales: puede('terminales'), administrarTerminales: puede('administrarTerminales'), pedirEfectivo: puede('pedirEfectivo'), solicitudes: puede('solicitudes'), cuadres: puede('cuadres'), operarCuadre: puede('operarCuadre') }
}

export const formatearMonto = (valor: number | null | undefined) =>
  valor === null || valor === undefined ? '—' : new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(valor)
