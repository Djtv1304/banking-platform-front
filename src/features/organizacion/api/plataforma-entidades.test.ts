import { afterEach, describe, expect, it, vi } from 'vitest'

import { apiClient } from '@/shared/api'
import { obtenerAdministradoresEntidad, reenviarInvitacionAdministrador } from '@/features/organizacion/api/plataforma-entidades'

const ruta = '/api/v1/plataforma/entidades/3/administradores'
const pendiente = { idUsuario: 8, username: 'berta.c', email: 'berta@example.invalid', invitacionVigente: false }

afterEach(() => vi.restoreAllMocks())

describe('Administradores de una entidad', () => {
  it('lee quiénes aún no ingresan', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { vigentes: 3, requeridos: 2, sinIngresar: [pendiente] } })

    await expect(obtenerAdministradoresEntidad(3)).resolves.toEqual({ vigentes: 3, requeridos: 2, sinIngresar: [pendiente] })
  })

  it('reenvía la invitación de una persona', async () => {
    const envio = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { vigentes: 2, requeridos: 2, administrador: { username: 'berta.c', email: pendiente.email } },
    })

    await reenviarInvitacionAdministrador(3, 8)

    expect(envio).toHaveBeenCalledWith(`${ruta}/8/invitacion`)
  })
})
