import { useAuthStore } from '@/features/auth'
import { BandejaRevisionCredito } from '@/features/credito/BandejaRevisionCredito'
import { StaffHome } from '@/features/dashboard/components/StaffHome'

/**
 * Todos los perfiles ven el inicio de funcionario: el sistema lo usa sólo el
 * personal de la cooperativa, no sus clientes.
 */
export function HomePage() {
  const usuario = useAuthStore((estado) => estado.user)
  if (usuario?.roles.some(rol => rol === 'APROBADOR_CREDITO')) {
    return usuario.idAgencia
      ? <BandejaRevisionCredito key={usuario.idAgencia} agencia={usuario.idAgencia} />
      : <p>Selecciona una agencia operativa para revisar solicitudes de crédito.</p>
  }
  return <StaffHome />
}
