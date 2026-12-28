import { beforeEach, expect, it, vi } from 'vitest'
import { apiClient } from '@/shared/api'
import { consultarFicha, finalizarFicha, pedirReto, revelarCampo } from '@/features/caja/api/ficha'

vi.mock('@/shared/api', () => ({ apiClient: { post: vi.fn() } }))
const post = vi.mocked(apiClient.post)
const idAtencion = '3875843e-7bc1-4617-a75f-3c6f33d8550e'
const ficha = { idAtencion, nombre: 'Ejemplo', identificacion: '1234567890', cuentas: [], alertas: [], secreto: 'descartar' }
const signal = new AbortController().signal
beforeEach(() => { post.mockReset() })

// REQ asvs 14.2.1
// REQ cruce K-DAT-03
it('envía todos los datos de atención y MFA solo en cuerpos POST y nunca en la URL', async () => {
  const campo = { idAtencion, campo: 'numeroCuenta', indice: 0 } as const
  const reto = { idDesafio: 'reto', comprobante: 'privado' }
  const cedula = { cedula: '1234567890' }
  const cuenta = { numeroCuenta: 'AB-123' }
  post.mockResolvedValueOnce({ data: ficha }).mockResolvedValueOnce({ data: ficha })
    .mockResolvedValueOnce({ data: { ...reto, expiraEn: 'fecha' } }).mockResolvedValueOnce({ data: { valor: 'AB-123' } })
    .mockResolvedValueOnce({ data: { idAtencion, duracionMs: 1500 } })
  await consultarFicha(cedula, signal)
  await consultarFicha(cuenta, signal)
  await revelarCampo(campo, await pedirReto(campo, signal), '123456', signal)
  await finalizarFicha(idAtencion, signal)
  const base = '/api/v1/caja/ficha-socio/'
  const config = { signal, headers: { 'Cache-Control': 'no-store' } }
  expect(post.mock.calls).toEqual([
    [base + 'consulta', cedula, config], [base + 'consulta', cuenta, config],
    [base + 'revelacion/desafio', campo, config],
    [base + 'revelacion', { ...campo, ...reto, codigo: '123456' }, config],
    [base + 'finalizar', { idAtencion }, config],
  ])
})

it('descarta campos adicionales y oculta identificadores recibidos sin máscara', async () => {
  post.mockResolvedValueOnce({ data: ficha })
  expect(await consultarFicha({ numeroCuenta: '123' }, signal)).toEqual({
    idAtencion, nombre: 'Ejemplo', identificacion: '••••', cuentas: [], alertas: [],
  })
})

const campo = { idAtencion, campo: 'identificacion' } as const
const reto = { idDesafio: 'reto', comprobante: 'privado' }
it.each([
  { accion: 'consulta', enviar: (s: AbortSignal) => consultarFicha({ numeroCuenta: '123' }, s), data: ficha },
  { accion: 'desafío', enviar: (s: AbortSignal) => pedirReto(campo, s), data: reto },
  { accion: 'revelación', enviar: (s: AbortSignal) => revelarCampo(campo, reto, '123456', s), data: { valor: '1234567890' } },
  { accion: 'cierre', enviar: (s: AbortSignal) => finalizarFicha(idAtencion, s), data: { idAtencion, duracionMs: 100 } },
])('descarta la respuesta tardía de $accion aunque el transporte ignore la cancelación', async ({ enviar, data }) => {
  const control = new AbortController()
  let responder!: () => void
  post.mockImplementationOnce(() => new Promise(resolve => { responder = () => resolve({ data }) }))
  const resultado = enviar(control.signal)
  expect(post.mock.calls[0][2]?.signal).toBe(control.signal)
  control.abort()
  responder()
  await expect(resultado).rejects.toMatchObject({ name: 'AbortError' })
})
