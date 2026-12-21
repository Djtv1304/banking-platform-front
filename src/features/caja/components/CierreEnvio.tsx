import { useTranslate } from '@/shared/i18n/use-translate'
import { CierreConfirmacion } from '@/features/caja/components/OperacionVentanilla'
import type { useEnvioVentanilla } from '@/features/caja/hooks/useOperacionVentanilla'

interface Props extends ReturnType<typeof useEnvioVentanilla> {
  /** «depósito», «retiro», «aporte»… */
  operacion: string
  mensajeError: (error: unknown, que: string, sinConfirmar: string) => string
  /** Falta completar algo antes del primer envío, como las series de billetes */
  incompleto?: boolean
  alEditar: () => void
  alNuevo: () => void
}

/** Cierre de una confirmación en efectivo: el error se lee según se registre o se consulte la aprobación */
export function CierreEnvio({ operacion, mensajeError, incompleto, envio, solicitud, envioIncierto, alEditar, alNuevo }: Props) {
  const t = useTranslate()
  const nombreOperacion = ({ depósito: t('depósito'), retiro: t('retiro'), aporte: t('aporte'), transferencia: t('transferencia'), 'pago de redención': t('pago de redención') } as Record<string, string>)[operacion] ?? operacion
  const [accion, sinConfirmar] = solicitud
    ? ['consultar la aprobación', t('No pudimos consultar el resultado de la solicitud. Inténtalo de nuevo.')]
    : [`registrar el ${operacion}`, t('No pudimos confirmar el resultado. Reintenta este envío para recuperar la operación {operacion} sin duplicarla.', { operacion: nombreOperacion })]
  return (
    <CierreConfirmacion
      operacion={operacion}
      solicitud={solicitud}
      envioIncierto={envioIncierto}
      pendiente={envio.isPending}
      incompleto={incompleto}
      error={envio.isError ? mensajeError(envio.error, accion, sinConfirmar) : null}
      alEditar={alEditar}
      alNuevo={alNuevo}
      alConfirmar={() => envio.mutate()}
    />
  )
}
