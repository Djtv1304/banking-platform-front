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

export function mensajeErrorReincorporacion(error: unknown, localize: (source: string) => string): string {
  if (error instanceof ZodError) return localize(errorRegistro(error))

  const { code, status, message } = toApiError(error)
  const mensajesLocales: Record<string, readonly string[]> = {
    REINCORPORACION_JURIDICA_NO_DISPONIBLE: ['La reincorporación de empresas aún no está disponible en este formulario.'],
    DIRECCION_PRINCIPAL_REQUERIDA: ['Registra una sola dirección principal. Las adicionales se gestionan después.'],
    EMPRESA_INCOMPLETA: ['Completa la representación, el consentimiento y la dirección principal.'],
    RIESGO_REQUERIDO: [
      'Completa la verificación de antecedentes antes de registrar al cliente.',
      'Completa la verificación de antecedentes antes de solicitar la reincorporación.',
    ],
    registro_sin_confirmar: ['No pudimos confirmar el registro. Busca la identificación en Consultar clientes antes de volver a enviarlo.'],
    respuesta_invalida: ['No pudimos leer la respuesta del servidor.'],
  }
  if (mensajesLocales[code]?.includes(message)) return localize(message)
  if (codigosErrorRegistro.has(code) || status === 403 || status === null || status >= 500) {
    return localize(errorRegistro(error))
  }
  return message
}
