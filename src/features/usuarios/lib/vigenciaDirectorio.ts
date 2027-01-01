import { rolUsuarioSchema, type UsuarioDetalle } from '@/features/usuarios/api/usuarios.contract'

export function rolesDirectorio(usuario: Pick<UsuarioDetalle, 'roles' | 'rol'>) {
  if (usuario.roles) return usuario.roles
  if (usuario.rol === null) return []
  const rol = rolUsuarioSchema.safeParse(usuario.rol)
  return rol.success ? [rol.data] : undefined
}

/** La vigencia se envía con todos los roles: deben reconocerse y, hasta el primer ingreso, solo cabe uno */
export function admiteCambioDirectorio(usuario: Pick<UsuarioDetalle, 'vinculado' | 'roles' | 'rol'>) {
  const roles = rolesDirectorio(usuario)?.length ?? 0
  return roles === 1 || (roles > 1 && usuario.vinculado)
}

// El control datetime-local usa la hora de Quito, independientemente del navegador.
export function horaQuito(fecha: string | null) {
  if (!fecha) return ''
  return new Date(Date.parse(fecha) - 5 * 3600000).toISOString().slice(0, 16)
}

export function fechaDirectorio(valor: string, original: string | null) {
  if (!valor) return undefined
  // Conservar los segundos y fracciones de los límites que no se editaron.
  return original && valor === horaQuito(original) ? original : valor + ':00-05:00'
}
