import { ApiError } from '@/shared/api'
import { useTranslate } from '@/shared/i18n/use-translate'
import { ErrorApi } from '@/shared/ui'

const mensajesRespuestaInvalida = {
  'La respuesta del servicio de parametros no es valida.': 'La respuesta del servicio de parámetros no es válida.',
  'El servidor no confirmo el registro ni una solicitud de aprobacion.': 'El servidor no confirmó el registro ni una solicitud de aprobación.',
  'No se pudo confirmar la cancelación. Consulta el estado antes de volver a intentarlo.': 'No se pudo confirmar la cancelación. Consulta el estado antes de volver a intentarlo.',
} as const

function esMensajePropio(mensaje: string): mensaje is keyof typeof mensajesRespuestaInvalida {
  return Object.hasOwn(mensajesRespuestaInvalida, mensaje)
}

export function ErrorParametro({ error }: { error: unknown }) {
  const t = useTranslate()
  const mensaje = error instanceof ApiError && error.code === 'respuesta_invalida' && esMensajePropio(error.message)
    ? t(mensajesRespuestaInvalida[error.message])
    : undefined
  return <ErrorApi error={error} mensaje={mensaje} />
}
