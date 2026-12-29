import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/shared/api'

// Entorno sin DOM: un useState persistente entre llamadas y un useMutation mínimo permiten recorrer el envío.
interface Opciones { mutationFn: () => Promise<unknown>; onSuccess: (dato: unknown) => void; onError: (error: unknown) => void }
const h = vi.hoisted(() => ({ estados: [] as unknown[], indice: 0, error: null as unknown, consultarSolicitud: vi.fn() }))

vi.mock('react', async (importOriginal) => {
  const useState = (inicial: unknown) => {
    const i = h.indice++
    if (!(i in h.estados)) h.estados[i] = inicial
    return [h.estados[i], (valor: unknown) => { h.estados[i] = valor }]
  }
  return { ...(await importOriginal<typeof import('react')>()), useState }
})
vi.mock('@tanstack/react-query', () => ({
  useMutation: ({ mutationFn, onSuccess, onError }: Opciones) => ({
    error: h.error,
    isError: h.error !== null,
    mutateAsync: async () => {
      h.error = null
      try {
        onSuccess(await mutationFn())
      } catch (error) {
        h.error = error
        onError(error)
      }
    },
  }),
}))
vi.mock('@/features/catalogos', () => ({ useDenominaciones: vi.fn() }))
vi.mock('@/features/caja/api/caja.api', () => ({
  consultarSolicitudMonetaria: h.consultarSolicitud,
  operacionSinConfirmar: (error: ApiError) => error.status === null,
}))

import { useEnvioVentanilla } from '@/features/caja/hooks/useOperacionVentanilla'

const operacion = { idOperacion: 12, estado: 'PendienteCliente' as const, vence: '2026-12-30T10:15:00-05:00', requiereConfirmacionCliente: true as const }
const comprobante = { idTransaccion: 90 }
const enEspera = { tipo: 'espera' as const, operacion }
const registrada = { tipo: 'comprobante' as const, comprobante }
const solicitud = (estado: 'Pendiente' | 'Ejecutada') => ({ idSolicitud: 7, estado })
const sinRed = new ApiError('Network Error', null, 'network_error')

const registrar = vi.fn()
const alCompletar = vi.fn()
const Sonda = () => useEnvioVentanilla<typeof comprobante>(registrar, alCompletar)
function usar() {
  h.indice = 0
  return Sonda()
}
async function enviar() {
  await usar().envio.mutateAsync()
  return usar()
}

beforeEach(() => {
  vi.resetAllMocks()
  Object.assign(h, { estados: [], indice: 0, error: null })
})

describe('envío de una operación de ventanilla', () => {
  it('un depósito sigue igual: comprobante, solicitud consultada y reenvío al ejecutarse', async () => {
    registrar.mockResolvedValueOnce({ tipo: 'solicitud', solicitud: solicitud('Pendiente') }).mockResolvedValueOnce(registrada)
    expect(await enviar()).toMatchObject({ solicitud: solicitud('Pendiente'), espera: undefined, envioIncierto: false })
    h.consultarSolicitud.mockResolvedValueOnce(solicitud('Pendiente')).mockResolvedValueOnce(solicitud('Ejecutada'))
    await enviar()
    expect(registrar).toHaveBeenCalledTimes(1)
    await enviar()
    expect(registrar).toHaveBeenCalledTimes(2)
    expect(alCompletar).toHaveBeenCalledExactlyOnceWith(comprobante)
  })

  it('sin respuesta en el primer envío queda incierto', async () => {
    registrar.mockRejectedValueOnce(sinRed)
    expect(await enviar()).toMatchObject({ envioIncierto: true, espera: undefined })
  })

  it('espera al cliente y consulta con el mismo envío hasta tener el comprobante', async () => {
    registrar.mockResolvedValueOnce(enEspera).mockResolvedValueOnce(enEspera).mockResolvedValueOnce(registrada)
    expect(await enviar()).toMatchObject({ espera: operacion, solicitud: undefined, envioIncierto: false })
    expect(await enviar()).toMatchObject({ espera: operacion })
    expect(alCompletar).not.toHaveBeenCalled()
    await enviar()
    expect(registrar).toHaveBeenCalledTimes(3)
    expect(h.consultarSolicitud).not.toHaveBeenCalled()
    expect(alCompletar).toHaveBeenCalledExactlyOnceWith(comprobante)
  })

  it('tras la aprobación de un empleado pasa a esperar al cliente y ya no consulta la solicitud', async () => {
    registrar.mockResolvedValueOnce({ tipo: 'solicitud', solicitud: solicitud('Pendiente') }).mockResolvedValue(enEspera)
    await enviar()
    h.consultarSolicitud.mockResolvedValueOnce(solicitud('Ejecutada'))
    expect(await enviar()).toMatchObject({ espera: operacion })
    await enviar()
    expect(h.consultarSolicitud).toHaveBeenCalledTimes(1)
    expect(registrar).toHaveBeenCalledTimes(3)
  })

  it('un fallo de red al consultar no borra la espera', async () => {
    registrar.mockResolvedValueOnce(enEspera).mockRejectedValueOnce(sinRed)
    await enviar()
    const tras = await enviar()
    expect(tras).toMatchObject({ espera: operacion, envioIncierto: false })
    expect(tras.envio.isError).toBe(true)
  })
})
