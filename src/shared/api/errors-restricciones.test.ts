import { AxiosError, AxiosHeaders } from 'axios'
import { describe, expect, it } from 'vitest'

import { mensajePropio, toApiError } from '@/shared/api/errors'
import { isMessage } from '@/shared/i18n/catalog'

const rechazo = (code: string) => toApiError(new AxiosError('x', 'ERR_BAD_REQUEST', undefined, {}, {
  status: 409, statusText: 'Conflict', headers: {}, config: { headers: new AxiosHeaders() },
  data: { code, detail: 'Cooperativa cerrada: el cliente debe hacerse socio.' },
}))

describe('restricciones de la cooperativa (PAR-I01)', () => {
  it.each(['OPERACION_SOLO_SOCIOS', 'AUTORIZACION_TERCEROS_REQUERIDA', 'OPERACION_NO_AUTORIZADA'])('%s se lee claro, traducible y sin hablar de socios', (code) => {
    const error = rechazo(code)
    expect(error.message).not.toMatch(/socio/i)
    expect(isMessage(error.message)).toBe(true)
    expect(mensajePropio(error)).toBe(error.message)
  })

  it('VIGENCIA_PASADA conserva el texto de cada módulo', () => {
    expect(rechazo('VIGENCIA_PASADA').message).toBe('Cooperativa cerrada: el cliente debe hacerse socio.')
  })
})
