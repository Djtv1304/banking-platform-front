import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiClient } from '@/shared/api'
import { administradoresSchema, primerAdministradorSchema } from '@/features/organizacion/api/plataforma-entidades'
import { ejecutarAlta, pasosAlta, protegerBorrador, reintentarTalCual } from '@/features/organizacion/lib/alta-cooperativa'
import { AltaCooperativaPage } from '@/features/organizacion/pages/AltaCooperativaPage'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

const entidad = { idEntidad: 3, nombre: 'Cooperativa C', ruc: '1790000000001', estado: 'I', organizacionPendiente: false } as const
const datosEntidad = { nombre: entidad.nombre, ruc: entidad.ruc }
const administrador = { username: 'admin.c', nombres: 'Ana', apellidos: 'Demo', email: 'ana@example.invalid', cedula: '1710034065' } // dato-sintetico
const otra = { username: 'berta.c', nombres: 'Berta', apellidos: 'Demo', email: 'berta@example.invalid', cedula: '0926687856' } // dato-sintetico
const administradores = [administrador, otra]
const inicializada = { entidad, sembrada: true, administradores: administradores.map((persona) => ({ ...persona, estadoInvitacion: 'pending' })) }
const ruta = '/api/v1/plataforma/entidades'

afterEach(() => vi.restoreAllMocks())

describe('Alta de cooperativa', () => {
  it('pide los datos de la entidad y de los dos administradores y muestra los cuatro pasos', () => {
    const salida = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={createMemoryRouter([{ path: '/', element: <AltaCooperativaPage /> }])} />
      </QueryClientProvider>,
    )
    for (const texto of ['Entidad registrada', 'Organización en WorkOS', 'Catálogos iniciales', 'alta-ruc', 'alta-0-cedula', 'alta-1-email']) {
      expect(salida).toContain(texto)
    }
  })

  it('valida al administrador con los límites del backend', () => {
    expect(primerAdministradorSchema.safeParse(administrador).success).toBe(true)
    for (const cambio of [{ username: 'a b' }, { cedula: '1710034060' }, { email: 'sin-arroba' }, { email: `${'a'.repeat(100)}@x.ec` }]) {
      expect(primerAdministradorSchema.safeParse({ ...administrador, ...cambio }).success).toBe(false)
    }
  })

  it('exige dos personas distintas', () => {
    expect(administradoresSchema.safeParse(administradores).success).toBe(true)
    expect(administradoresSchema.safeParse([administrador]).success).toBe(false)
    const repetida = administradoresSchema.safeParse([administrador, { ...otra, email: 'ANA@example.invalid' }])
    expect(repetida.success).toBe(false)
    expect(repetida.error?.issues[0]?.path).toEqual([1, 'email'])
  })

  it('registra, crea la organización pendiente e inicializa, en ese orden', async () => {
    const post = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ data: { ...entidad, organizacionPendiente: true } })
      .mockResolvedValueOnce({ data: entidad })
      .mockResolvedValueOnce({ data: inicializada })
    const vistas: boolean[] = []
    await ejecutarAlta({ entidad: null, datosEntidad, administradores, incierto: { current: false }, onEntidad: (e) => vistas.push(e.organizacionPendiente) })
    expect(post.mock.calls.map(([url]) => url)).toEqual([ruta, `${ruta}/3/organizacion`, `${ruta}/3/inicializacion`])
    expect(post).toHaveBeenLastCalledWith(`${ruta}/3/inicializacion`, { administradores })
    expect(vistas).toEqual([true, false])
  })

  it('al reintentar no repite el alta: ni con la entidad conocida ni si se guardó sin respuesta', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: inicializada })
    await ejecutarAlta({ entidad, datosEntidad, administradores, incierto: { current: false }, onEntidad: vi.fn() })
    expect(post).toHaveBeenCalledExactlyOnceWith(`${ruta}/3/inicializacion`, { administradores })

    post.mockReset().mockRejectedValueOnce(new ApiError('Sin red', null, 'network_error')).mockResolvedValue({ data: inicializada })
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: [entidad] })
    await ejecutarAlta({ entidad: null, datosEntidad, administradores, incierto: { current: false }, onEntidad: vi.fn() })
    expect(post.mock.calls.map(([url]) => url)).toEqual([ruta, `${ruta}/3/inicializacion`])
  })

  it('un RUC ya registrado no adopta la entidad existente', async () => {
    vi.spyOn(apiClient, 'post').mockRejectedValue(new ApiError('Existe', 409, 'RUC_DUPLICADO'))
    const get = vi.spyOn(apiClient, 'get')
    await expect(ejecutarAlta({ entidad: null, datosEntidad, administradores, incierto: { current: false }, onEntidad: vi.fn() }))
      .rejects.toMatchObject({ code: 'RUC_DUPLICADO' })
    expect(get).not.toHaveBeenCalled()
  })

  it('protege el borrador mientras hay algo que perder', () => {
    expect(protegerBorrador({ isDirty: false, enCurso: false, completada: false })).toBe(false)
    expect(protegerBorrador({ isDirty: true, enCurso: false, completada: false })).toBe(true)
    expect(protegerBorrador({ isDirty: false, enCurso: true, completada: false })).toBe(true)
    expect(protegerBorrador({ isDirty: true, enCurso: false, completada: true })).toBe(false)
  })

  it('no llama «sin confirmar» a un rechazo conocido', () => {
    const fallo = (status: number, code: string) => pasosAlta({ entidad, completada: false, enCurso: false, error: new ApiError('x', status, code) })
    for (const code of ['USUARIO_WORKOS_SIN_MEMBRESIA', 'VINCULO_EN_CONFLICTO']) {
      expect(fallo(409, code)).toEqual(['completado', 'completado', 'completado', 'error'])
    }
    for (const [status, code] of [[403, 'SIN_PERMISO'], [422, 'VALIDACION'], [409, 'CONTEXTO_AGENCIA_DESACTUALIZADO']] as const) {
      expect(fallo(status, code)).toEqual(['completado', 'completado', 'pendiente', 'pendiente'])
    }
  })

  it('marca solo lo confirmado en cada paso', () => {
    const fallo = (code: string) => pasosAlta({ entidad, completada: false, enCurso: false, error: new ApiError('x', 503, code) })
    expect(fallo('SIEMBRA_NO_DISPONIBLE')).toEqual(['completado', 'completado', 'error', 'pendiente'])
    expect(fallo('PRIMER_ADMIN_NO_DISPONIBLE')).toEqual(['completado', 'completado', 'completado', 'error'])
    expect(fallo('tiempo_agotado')).toEqual(['completado', 'completado', 'sin_confirmar', 'sin_confirmar'])
    expect(pasosAlta({ entidad: { ...entidad, organizacionPendiente: true }, completada: false, enCurso: true, error: null }))
      .toEqual(['completado', 'en_curso', 'pendiente', 'pendiente'])
    const sinRed = new ApiError('x', null, 'network_error')
    expect(pasosAlta({ entidad: null, completada: false, enCurso: false, error: sinRed }))
      .toEqual(['sin_confirmar', 'pendiente', 'pendiente', 'pendiente'])
    expect(pasosAlta({ entidad: { ...entidad, organizacionPendiente: true }, completada: false, enCurso: false, error: new ApiError('x', 500, 'error') }))
      .toEqual(['completado', 'sin_confirmar', 'pendiente', 'pendiente'])
    expect(reintentarTalCual(sinRed)).toBe(true)
    expect(reintentarTalCual(new ApiError('x', 409, 'USUARIO_DUPLICADO'))).toBe(false)
    expect(pasosAlta({ entidad, completada: true, enCurso: false, error: null })).toEqual(Array(4).fill('completado'))
  })
})
