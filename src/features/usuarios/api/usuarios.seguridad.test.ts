import { describe, expect, it, vi } from 'vitest'
import { ApiError, apiClient } from '@/shared/api'
import { cambiarRolUsuario, cambioSinConfirmar, crearUsuario, listarUsuarios, mensajeErrorCambio, solicitudSinConfirmar } from '@/features/usuarios/api/usuarios.api'

describe('E1-03 alta de usuario', () => {
  const datos = {
    username: 'usuario.qa', nombres: 'Persona', apellidos: 'Sintética',
    email: 'usuario-qa@example.com', cedula: '1712345675', idAgencia: '001', rol: 'ADMIN' as const,
  }

  it('distingue alta en aprobación de una invitación enviada', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      status: 202, data: { idSolicitud: 123, estado: 'Pendiente', requiereAprobacion: true },
    })
    try {
      await expect(crearUsuario(datos)).resolves.toEqual({
        tipo: 'solicitud', solicitud: { idSolicitud: 123, estado: 'Pendiente', requiereAprobacion: true },
      })
    } finally {
      post.mockRestore()
    }
  })

  it('rechaza una respuesta 202 que carece de solicitud verificable', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ status: 202, data: {} })
    try {
      await expect(crearUsuario(datos)).rejects.toMatchObject({ code: 'creacion_sin_confirmar' })
    } finally {
      post.mockRestore()
    }
  })
})

describe('E1-04 respuestas simuladas', () => {
  it('envia los filtros personales y controles tipados solo en el cuerpo', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      status: 200, data: { items: [], page: 2, pageSize: 20, total: 0 },
    })
    try {
      await listarUsuarios({ q: 'qa@example.invalid', nombre: 'Persona QA', page: '2', pageSize: '20', vinculado: 'false' })
      expect(post).toHaveBeenCalledWith('/api/v1/usuarios/busqueda', {
        q: 'qa@example.invalid', nombre: 'Persona QA', page: 2, pageSize: 20, vinculado: false,
      }, { signal: undefined })
    } finally {
      post.mockRestore()
    }
  })

  it('valida el 202 como solicitud pendiente', async () => {
    const put = vi.spyOn(apiClient, 'put').mockResolvedValueOnce({
      status: 202, data: { idSolicitud: 123, estado: 'Pendiente', requiereAprobacion: true },
    })
    try {
      await expect(cambiarRolUsuario(32, ['CAJERO'])).resolves.toMatchObject({
        tipo: 'solicitud', solicitud: { idSolicitud: 123, estado: 'Pendiente' },
      })
      expect(put).toHaveBeenCalledWith('/api/v1/usuarios/32/roles', { roles: ['CAJERO'] })
    } finally {
      put.mockRestore()
    }
  })

  it('trata un 202 sin ID como una escritura sin confirmar', async () => {
    const put = vi.spyOn(apiClient, 'put').mockResolvedValueOnce({ status: 202, data: {} })
    try {
      const error = await cambiarRolUsuario(32, ['CAJERO']).catch((error: unknown) => error)
      expect(error).toMatchObject({ status: 202, code: 'respuesta_invalida' })
      expect(cambioSinConfirmar(error)).toBe(true)
      expect(put).toHaveBeenCalledTimes(1)
    } finally {
      put.mockRestore()
    }
  })

  it.each([
    [503, 'CORREO_EN_CONCILIACION', true],
    [503, 'ROLES_PENDIENTES_CONFIRMACION', true],
    [503, 'WORKOS_NO_DISPONIBLE', true],
    [409, 'USUARIO_EN_CONCILIACION', true],
    [409, 'ASIGNACIONES_CAJA_OCUPADAS', true],
    [503, 'POLITICA_ROLES_NO_CONFIGURADA', false],
    [503, 'OPERACION_NO_CONFIGURADA', false],
    [403, 'SIN_PERMISO', false],
    [409, 'ROLES_DESINCRONIZADOS', false],
    [409, 'SOLICITUD_YA_PENDIENTE', false],
    [409, 'USUARIO_NO_HABILITADO', false],
    [409, 'USUARIO_PENDIENTE_DE_VINCULO', false],
    [422, 'ROLES_INCOMPATIBLES', false],
    [422, 'NIVEL_INSUFICIENTE', false],
  ] as const)('maneja %s %s', (status, code, requiereConsulta) => {
    const error = new ApiError('respuesta del servidor', status, code)
    expect(cambioSinConfirmar(error)).toBe(requiereConsulta)
    expect(mensajeErrorCambio(error)).not.toBe(error.message)
  })

  it.each([
    [null, 'sin_conexion', true], [502, 'ERROR', true], [202, 'respuesta_invalida', true],
    [503, 'WORKOS_NO_DISPONIBLE', false], [409, 'SOLICITUD_YA_PENDIENTE', false], [403, 'SIN_PERMISO', false],
  ] as const)('solicitud de roles sin confirmar: %s %s', (status, code, sinConfirmar) => {
    expect(solicitudSinConfirmar(new ApiError('', status, code))).toBe(sinConfirmar)
  })

  it('ante otra modificación de asignaciones en curso pide reintentar', () => {
    const error = new ApiError('Hay un cambio concurrente de agencias.', 409, 'ASIGNACIONES_CAJA_OCUPADAS')
    expect(mensajeErrorCambio(error)).toMatch(/otra modificación de asignaciones en curso.*vuelve a intentarlo/)
  })
})
