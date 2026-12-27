import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { ErrorApi } from '@/shared/ui/error-api'
import { LoaderCircle, RefreshCw, X } from 'lucide-react'

import { cn } from '@/shared/lib'
import { Aviso, Button } from '@/shared/ui'
import { mensajeErrorCaja } from '@/features/caja/api/caja.api'
import type { SolicitudDevolucion } from '@/features/caja/api/caja.contract'
import { useAutorizadoresDotacion, useCancelarDevolucion } from '@/features/caja/hooks/useCaja'
import { formatearMonto } from '@/features/caja/lib/formato'

const SIN_CONFIRMAR = 'No pudimos confirmar si la solicitud se canceló. Revisa si sigue pendiente.'

interface DevolucionPendienteProps {
  idJornada: number
  idCuadre: number
  solicitud: SolicitudDevolucion
  consultando: boolean
  onConsultar: () => void
}

/** El efectivo sigue en la ventanilla hasta que el supervisor elegido confirma que lo recibió */
export function DevolucionPendiente({ idJornada, idCuadre, solicitud, consultando, onConsultar }: DevolucionPendienteProps) {
  const language = useLanguage()
  const t = useTranslate()
  const cancelacion = useCancelarDevolucion(idJornada, idCuadre)
  const supervisores = useAutorizadoresDotacion(idJornada, true)
  const supervisor = supervisores.data?.find((item) => item.idUsuario === solicitud.autorizadoPor)?.nombreCompleto ?? 'el supervisor'
  const monto = solicitud.monto == null ? 'el efectivo' : formatearMonto(solicitud.monto, language)

  return (
    <div className="flex flex-col gap-4">
      <Aviso>
        {t("Devolución pendiente: falta que")} {supervisor} {t("confirme que recibió")} {monto}.
      </Aviso>
      {cancelacion.isError && <ErrorApi error={cancelacion.error} mensaje={mensajeErrorCaja(cancelacion.error, 'cancelar la devolución', SIN_CONFIRMAR, language)} />}
      <div className="flex flex-wrap gap-3">
        <Button disabled={consultando || cancelacion.isPending} onClick={onConsultar} className="min-h-11 rounded-xl px-6 font-semibold">
          <RefreshCw className={cn(consultando && 'animate-spin')} />
          {t("Ver si ya la confirmó")}
        </Button>
        <Button
          variant="outline"
          disabled={cancelacion.isPending}
          onClick={() => cancelacion.mutate(solicitud.clave)}
          className="min-h-11 rounded-xl px-6"
        >
          {cancelacion.isPending ? <LoaderCircle className="animate-spin" /> : <X />}
          {t("Cancelar la solicitud")}
        </Button>
      </div>
    </div>
  )
}
