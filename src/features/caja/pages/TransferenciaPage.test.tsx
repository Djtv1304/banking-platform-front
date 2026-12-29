import type { ComponentProps, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/shared/api'
import type { Language } from '@/shared/i18n/language-store'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import type { DialogoConfirmacionProps } from '@/shared/ui'

const h = vi.hoisted(() => ({
  envio: {} as Record<string, unknown>,
  registrar: null as null | (() => Promise<unknown>),
  botones: new Map<string, () => void>(),
  dialogo: null as DialogoConfirmacionProps | null,
  registrarTransferencia: vi.fn(),
}))

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/features/caja/hooks/useOperacionVentanilla', () => ({
  useEnvioVentanilla: (registrar: () => Promise<unknown>) => {
    h.registrar = registrar
    return h.envio
  },
}))
vi.mock('@/features/caja/api/caja.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/caja/api/caja.api')>()),
  registrarTransferencia: h.registrarTransferencia,
}))
vi.mock('@/shared/ui', async (importOriginal) => {
  const texto = (n: ReactNode): string => Array.isArray(n) ? n.map(texto).join('') : typeof n === 'string' ? n : ''
  return {
    ...(await importOriginal<typeof import('@/shared/ui')>()),
    Button: ({ children, disabled, onClick }: ComponentProps<'button'>) => {
      h.botones.set(texto(children), onClick as never)
      return <button disabled={disabled}>{children}</button>
    },
    DialogoConfirmacion: (props: DialogoConfirmacionProps) => {
      h.dialogo = props
      return null
    },
  }
})

import { ConfirmarTransferencia } from '@/features/caja/pages/TransferenciaPage'

const datos = {
  idCuenta: 501, numeroCuentaDestino: '0010000602', monto: 20, registroUnico: 'ABCDEFGHI123',
  idClientePresentante: 8, tipoDocumentoVerificado: 'CED', numeroDocumentoVerificado: '1234567890',
}
const espera = { idOperacion: 12, estado: 'PendienteCliente', vence: '2026-12-30T10:15:00-05:00', requiereConfirmacionCliente: true }
const mutate = vi.fn()
const alNuevo = vi.fn()

function html({ error, isPending = false, ...estado }: { error?: ApiError; isPending?: boolean; espera?: unknown; solicitud?: unknown; envioIncierto?: boolean } = {}, idioma: Language = 'es') {
  h.envio = { solicitud: undefined, espera: undefined, envioIncierto: false, ...estado, envio: { mutate, isPending, isError: !!error, error: error ?? null } }
  h.botones.clear()
  h.dialogo = null
  return renderToStaticMarkup(
    <TranslationScope.Provider value={idioma}>
      <RouterProvider router={createMemoryRouter([{ path: '/', element: (
        <ConfirmarTransferencia idJornada={55} revision={{ origen: '0020000501', titularDestino: 'A*** P***', presentante: 'Persona de prueba', datos }}
          alEditar={vi.fn()} alNuevo={alNuevo} alCompletar={vi.fn()} />
      ) }])} />
    </TranslationScope.Provider>,
  )
}
const botones = () => [...h.botones.keys()]

beforeEach(() => vi.clearAllMocks())

describe('transferencia que espera al cliente', () => {
  it('antes de enviar confirma como siempre', () => {
    expect(html()).toContain('>Confirmar transferencia</h2>')
    expect(botones()).toEqual(['Volver a editar', 'Confirmar transferencia'])
  })

  it('muestra la referencia del aviso, el plazo y cómo consultar, sin editar ni darla por hecha', () => {
    const salida = html({ espera })
    expect(salida).toContain('>Transferencia en espera</h2>')
    expect(salida).toContain('Esperando la confirmación del cliente')
    expect(salida).toContain('OPI-00000012')
    expect(salida).toMatch(/30 dic 2026, 10:15/)
    expect(botones()).toEqual(['Nueva transferencia', 'Consultar respuesta'])
    expect(salida).not.toMatch(/Solicitud de transferencia|Confirmar transferencia|Transferencia registrada|comprobante/i)
  })

  it('tras una aprobación ejecutada muestra la espera y no la solicitud', () => {
    const salida = html({ espera, solicitud: { idSolicitud: 7, estado: 'Pendiente' } })
    expect(salida).not.toContain('Solicitud #')
    expect(botones()).not.toContain('Consultar aprobación')
  })

  it('consultar reenvía el mismo cuerpo con la misma clave', async () => {
    html({ espera })
    h.botones.get('Consultar respuesta')?.()
    expect(mutate).toHaveBeenCalledTimes(1)
    await h.registrar?.()
    await h.registrar?.()
    expect(h.registrarTransferencia.mock.calls).toEqual([[55, datos], [55, datos]])
  })

  it('mientras consulta no admite otra pulsación', () => {
    const salida = html({ espera, isPending: true })
    expect(salida.match(/<button disabled/g)).toHaveLength(1)
    h.botones.get('Consultando…')?.()
    expect(mutate).not.toHaveBeenCalled()
  })

  it('avisa antes de iniciar otra transferencia', () => {
    html({ espera })
    h.botones.get('Nueva transferencia')?.()
    expect(alNuevo).not.toHaveBeenCalled()
    expect(h.dialogo?.descripcion).toContain('OPI-00000012 sigue pendiente')
    void h.dialogo?.onConfirmar()
    expect(alNuevo).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['sin red', new ApiError('Network Error', null, 'network_error'), 'No pudimos consultar la respuesta del cliente.'],
    ['con la función apagada', new ApiError('Fallo', 404, 'FUNCION_NO_DISPONIBLE'), 'Las transferencias internas no están habilitadas'],
  ])('un fallo al consultar %s conserva la espera', (_, error, mensaje) => {
    const salida = html({ espera, error })
    expect(salida).toContain(mensaje)
    expect(salida).toContain('OPI-00000012')
    expect(botones()).toContain('Consultar respuesta')
  })

  it('un fallo al consultar enseña el código de soporte', () => {
    expect(html({ espera, error: new ApiError('Fallo', 503, 'server_error', [], 'traza-de-prueba') })).toContain('traza-de-prueba')
  })

  it.each([
    ['OPERACION_RECHAZADA_POR_CLIENTE', 'El cliente rechazó la operación.'],
    ['OPERACION_EXPIRADA', 'Venció el plazo'],
    ['OPERACION_NO_COMPLETADA', 'no se pudo completar'],
  ])('%s cierra la transferencia sin reintento', (code, mensaje) => {
    for (const previo of [{ espera }, { envioIncierto: true }]) {
      const salida = html({ ...previo, error: new ApiError('Fallo', 409, code) })
      expect(salida).toContain('>Transferencia no realizada</h2>')
      expect(salida).toContain(mensaje)
      expect(salida).toContain('el saldo reservado volvió a estar disponible')
      expect(botones()).toEqual(['Nueva transferencia'])
    }
    h.botones.get('Nueva transferencia')?.()
    expect(alNuevo).toHaveBeenCalledTimes(1)
  })

  it('otro error conserva su mensaje y su reintento', () => {
    expect(html({ error: new ApiError('Fallo', 422, 'FONDOS_INSUFICIENTES') })).toContain('no tiene saldo disponible suficiente')
    expect(botones()).toEqual(['Volver a editar', 'Confirmar transferencia'])
    html({ envioIncierto: true, error: new ApiError('Network Error', null, 'network_error') })
    expect(botones()).toEqual(['Reintentar envío'])
  })

  it('se lee en inglés', () => {
    expect(html({ espera }, 'en')).toContain('Waiting for the customer’s confirmation')
    expect(botones()).toEqual(['New transfer', 'Check response'])
  })
})
