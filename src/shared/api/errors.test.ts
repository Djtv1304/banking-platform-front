import { describe, expect, it } from 'vitest'

import { ApiError, toApiError } from '@/shared/api/errors'

/** Lo mínimo que `isAxiosError` reconoce como error de Axios */
function axiosError(status?: number, data?: unknown) {
  return { isAxiosError: true, message: 'Request failed', response: status ? { status, data } : undefined }
}

describe('toApiError', () => {
  it('lee el ProblemDetails del backend (F-04): detail como mensaje y code', () => {
    const error = toApiError(
      axiosError(409, {
        type: 'about:blank',
        title: 'Conflict',
        status: 409,
        code: 'JORNADA_NO_ABIERTA',
        detail: 'La jornada no está abierta.',
        traceId: 'req-123',
      }),
    )
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(409)
    expect(error.code).toBe('JORNADA_NO_ABIERTA')
    expect(error.message).toBe('La jornada no está abierta.')
  })

  it('APERTURA_REQUERIDA (E4-08) se muestra igual desde cualquier operación', () => {
    const error = toApiError(
      axiosError(409, {
        status: 409,
        code: 'APERTURA_REQUERIDA',
        detail: 'Registre el asiento de apertura o confirme el inicio desde cero antes de operar.',
      }),
    )
    expect(error.code).toBe('APERTURA_REQUERIDA')
    expect(error.message).toBe('Falta el asiento de apertura o confirmar el inicio desde cero.')
  })

  it('lee el ProblemDetails que llega como texto en una descarga CSV', () => {
    const cuerpo = JSON.stringify({ status: 403, code: 'SIN_PERMISO', detail: 'No tiene permiso para exportar listados.' })
    const error = toApiError(axiosError(403, cuerpo))
    expect(error.code).toBe('SIN_PERMISO')
    expect(error.message).toBe('No tiene permiso para exportar listados.')
    expect(toApiError(axiosError(502, '<html>Bad gateway</html>')).code).toBe('http_502')
  })

  it('conserva los errores por campo válidos de ProblemDetails', () => {
    const error = toApiError(
      axiosError(422, {
        status: 422,
        code: 'VALIDACION',
        detail: 'Hay campos inválidos.',
        errors: [{ field: 'email', message: 'Correo inválido' }, { field: 1, message: 'x' }, null],
      }),
    )
    expect(error.message).toBe('Hay campos inválidos.')
    expect(error.fields).toEqual([{ field: 'email', message: 'Correo inválido' }])
    expect(toApiError(axiosError(500, { title: 'Error' })).fields).toEqual([])
  })

  it('conserva los bloqueos operativos válidos de un conflicto', () => {
    const error = toApiError(axiosError(409, {
      code: 'AGENCIA_CON_OPERACION',
      detail: 'La agencia tiene operaciones activas.',
      bloqueos: ['jornadas de caja abiertas', null, 'bóvedas activas', ''],
    }))
    expect(error.bloqueos).toEqual(['jornadas de caja abiertas', 'bóvedas activas'])
    expect(toApiError(error)).toBe(error)
  })

  it('conserva el límite que acompaña a un 422', () => {
    const cuerpo = { code: 'TOPE_APORTES_EXCEDIDO', bloqueos: ['Monto permitido: USD 80.00'] }
    expect(toApiError(axiosError(422, cuerpo)).bloqueos).toEqual(['Monto permitido: USD 80.00'])
    expect(toApiError(axiosError(403, cuerpo)).bloqueos).toEqual([])
  })

  it('conserva el monto requerido sólo si es un decimal', () => {
    const cuerpo = { code: 'FONDOS_INSUFICIENTES', detail: 'El disponible no cubre monto y comisión.' }
    expect(toApiError(axiosError(422, { ...cuerpo, montoRequerido: '50.45' })).montoRequerido).toBe('50.45')
    expect(toApiError(axiosError(422, { ...cuerpo, montoRequerido: '<b>50</b>' })).montoRequerido).toBeUndefined()
    expect(toApiError(axiosError(422, cuerpo)).montoRequerido).toBeUndefined()
  })

  it('lee el 401 del backend sin sesión', () => {
    const error = toApiError(axiosError(401, { status: 401, code: 'NO_AUTENTICADO', detail: 'Inicie sesión para continuar.' }))
    expect(error.status).toBe(401)
    expect(error.code).toBe('NO_AUTENTICADO')
  })

  it('lee el error del Worker cuando el backend no responde', () => {
    const error = toApiError(
      axiosError(502, { detail: { code: 'BACKEND_NO_DISPONIBLE', message: 'El servicio no está disponible.' } }),
    )
    expect(error.code).toBe('BACKEND_NO_DISPONIBLE')
    expect(error.message).toBe('El servicio no está disponible.')
  })

  it('toma el primer mensaje de una validación de FastAPI', () => {
    const error = toApiError(axiosError(422, { detail: [{ msg: 'Campo requerido', loc: ['body', 'monto'] }] }))
    expect(error.code).toBe('validation_error')
    expect(error.message).toBe('Campo requerido')
  })

  it('usa title y un code por status cuando no hay detail', () => {
    const error = toApiError(axiosError(500, { title: 'Internal Server Error' }))
    expect(error.code).toBe('http_500')
    expect(error.message).toBe('Internal Server Error')
  })

  it('sin respuesta es un error de red', () => {
    const error = toApiError(axiosError())
    expect(error.status).toBeNull()
    expect(error.code).toBe('network_error')
  })

  it('un error que no es de Axios queda como desconocido y un ApiError pasa igual', () => {
    expect(toApiError(new Error('x')).code).toBe('unknown')
    const original = new ApiError('m', 400, 'C')
    expect(toApiError(original)).toBe(original)
  })
})
