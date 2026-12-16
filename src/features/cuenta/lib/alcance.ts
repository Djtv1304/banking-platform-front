/** CTA-03 consulta la agencia activa salvo para administradores sin rol operativo. */
export function puedeConsultarDetalle(usuario: { roles: readonly string[]; idAgencia?: string | null } | null | undefined, agencia: string) {
  if (!usuario) return false
  const { roles, idAgencia } = usuario
  return idAgencia === agencia || (roles.includes('ADMIN') && !roles.includes('CAJERO') && !roles.includes('ASESOR'))
}
