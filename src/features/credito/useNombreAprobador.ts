import { useAuthStore } from '@/features/auth'
import { nombreCompleto, ROLES_GESTION_USUARIOS, useUsuario } from '@/features/usuarios'
import { useTranslate } from '@/shared/i18n/use-translate'

export function useNombreAprobador(id: number) {
  const t = useTranslate()
  const veUsuarios = useAuthStore(s => s.user?.roles.some(rol => (ROLES_GESTION_USUARIOS as readonly string[]).includes(rol)) ?? false)
  const { data } = useUsuario(id, veUsuarios)
  return data ? nombreCompleto(data) : t('Usuario #{id}', { id })
}
