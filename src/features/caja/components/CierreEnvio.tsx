import { CierreConfirmacion } from '@/features/caja/components/OperacionVentanilla'
import type { useEnvioVentanilla } from '@/features/caja/hooks/useOperacionVentanilla'

interface Props extends ReturnType<typeof useEnvioVentanilla> {
  /** «depósito», «retiro», «aporte»… */
  operacion: string
  mensajeError: (error: unknown, que: string, sinConfirmar: string) => string
  alEditar: () => void
  alNuevo: () => void
}

/** Cierre de una confirmación en efectivo: el error se lee según se registre o se consulte la aprobación */
export function CierreEnvio({ operacion, mensajeError, envio, solicitud, envioIncierto, alEditar, alNuevo }: Props) {
  const [accion, sinConfirmar] = solicitud
    ? ['consultar la aprobación', 'No pudimos consultar el resultado de la solicitud. Inténtalo de nuevo.']
    : [`registrar el ${operacion}`, `No pudimos confirmar el resultado. Reintenta este envío para recuperar el ${operacion} sin duplicarlo.`]
  return (
    <CierreConfirmacion
      operacion={operacion}
      solicitud={solicitud}
      envioIncierto={envioIncierto}
      pendiente={envio.isPending}
      error={envio.isError ? mensajeError(envio.error, accion, sinConfirmar) : null}
      alEditar={alEditar}
      alNuevo={alNuevo}
      alConfirmar={() => envio.mutate()}
    />
  )
}
