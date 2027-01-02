/** CTA-03 consulta la agencia activa; el cajero (toda la cooperativa) y el administrador sin rol operativo, cualquiera. */
export function puedeConsultarDetalle(usuario: { roles: readonly string[]; idAgencia?: string | null } | null | undefined, agencia: string) {
  if (!usuario) return false
  const { roles, idAgencia } = usuario
  return idAgencia === agencia || roles.includes('CAJERO') || (roles.includes('ADMIN') && !roles.includes('ASESOR'))
}
