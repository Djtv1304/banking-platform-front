import { ApiError } from '@/shared/api'
import type { Message, MessageValues } from '@/shared/i18n/catalog'
import type { RiesgoRegistrado } from '@/features/clientes/api/riesgo'

const resultados = {
  Aprobado: 'Resultado: Aprobado. El cliente puede registrarse (estado {estado}).',
  Observado: 'Resultado: Observado. El cliente no puede registrarse por ahora (estado {estado}).',
  Rechazado: 'Resultado: Rechazado. El cliente no puede registrarse (estado {estado}).',
} as const

function estadoVisible(estado: string, t: (message: Message) => string) {
  switch (estado) {
    case 'Activo':
    case 'Bloqueado':
    case 'Pendiente':
    case 'Inactivo':
    case 'Suspendido':
    case 'Eliminado':
      return t(estado)
    default:
      return estado
  }
}

export function mensajeEvaluacionRegistrada(
  evaluacion: RiesgoRegistrado,
  t: (message: Message, values?: MessageValues) => string,
) {
  return t(resultados[evaluacion.resultadoEvaluacion], { estado: estadoVisible(evaluacion.estadoCliente, t) })
}

export function mensajeErrorRiesgo(error: Error, t: (message: Message) => string, alRegistrar = false): string {
  if (error instanceof ApiError) {
    const { code, status } = error
    if (alRegistrar && (code === 'respuesta_invalida' || code === 'network_error' || status === null || status >= 500)) {
      return t('No pudimos confirmar el resultado. Comprueba el historial antes de volver a registrar la evaluación.')
    }
    if (code === 'respuesta_invalida') return t('No pudimos leer la respuesta del servidor. Inténtalo más tarde.')
    if (code === 'SIN_PERMISO') return t('No tienes permiso para esta operación.')
    if (code === 'VALIDACION' || code === 'validation_error') return t('Revisa los datos: hay valores que no son válidos.')
  }
  return error.message
}
