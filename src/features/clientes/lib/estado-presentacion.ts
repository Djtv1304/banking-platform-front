import { ZodError } from 'zod'

import { errorRegistro } from '@/features/clientes/api/registro-cliente'
import { toApiError } from '@/shared/api'

// Códigos para los que errorRegistro proporciona un mensaje propio del frontend.
const codigosErrorRegistro = new Set([
  'DOCUMENTO_DUPLICADO',
  'VENCIMIENTO_REQUERIDO',
  'CLIENTE_DUPLICADO',
  'CLIENTE_ELIMINADO',
  'CLIENTE_NO_ELIMINADO',
  'CLIENTE_NO_ENCONTRADO',
  'DATOS_NO_COINCIDEN',
  'REINCORPORACION_PENDIENTE',
  'DOCUMENTO_INVALIDO',
  'FECHA_NACIMIENTO_INVALIDA',
  'MENOR_SIN_TUTOR',
  'RELACIONADO_INVALIDO',
  'TUTOR_NO_APLICA',
  'CONSENTIMIENTO_REQUERIDO',
  'CATALOGO_INVALIDO',
])

export function mensajeErrorReincorporacion(error: Error, localize: (source: string) => string): string {
  if (error instanceof ZodError) return localize(errorRegistro(error))

  const { code, status, message } = toApiError(error)
  if (codigosErrorRegistro.has(code) || status === 403 || status === null || status >= 500) {
    return localize(errorRegistro(error))
  }
  return message
}
