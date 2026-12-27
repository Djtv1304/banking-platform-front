import { useTranslate, useLanguage } from '@/shared/i18n/use-translate'
import { useState, type ReactNode } from 'react'
import { Download, KeyRound, LoaderCircle } from 'lucide-react'

import { toApiError } from '@/shared/api'
import {
  Aviso,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui'
import type { Tarjeta } from '@/features/tarjetas/api/tarjetas.contract'
import { useDescargarSobrePin, useRegenerarPin } from '@/features/tarjetas/hooks/useAccionesTarjeta'
import {
  type AccionTarjeta,
  admiteRegenerarPin,
  admiteSobrePin,
  AVISO_SOBRE_PIN,
  formatearFechaHora,
  mensajeErrorAccionTarjeta,
} from '@/features/tarjetas/lib/acciones-tarjeta'

interface PinTarjetaProps {
  tarjeta: Tarjeta
  permisos: Record<AccionTarjeta, boolean>
}

type Dialogo = 'regenerar' | 'sobre' | null

/** TAR-05 y TAR-07 · El PIN lo genera el HSM: aquí solo se pide uno nuevo o se descarga su sobre */
export function PinTarjeta({ tarjeta, permisos }: PinTarjetaProps) {
  const t = useTranslate()
  const idioma = useLanguage()
  const [dialogo, setDialogo] = useState<Dialogo>(null)
  const [confirmacion, setConfirmacion] = useState<{ tipo: 'regenerar' | 'sobre'; fecha: Date; debito?: boolean } | null>(null)

  const regenerar = permisos.pin && admiteRegenerarPin(tarjeta)
  const sobre = permisos.sobrePin && admiteSobrePin(tarjeta) && !tarjeta.sobreDescargadoEn
  if (!regenerar && !sobre) return null

  const abrir = (siguiente: Dialogo) => {
    setConfirmacion(null)
    setDialogo(siguiente)
  }
  const terminar = (mensaje: NonNullable<typeof confirmacion>) => {
    setDialogo(null)
    setConfirmacion(mensaje)
  }

  return (
    <section aria-labelledby="pin-tarjeta" className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-6 sm:p-8">
      <header className="flex flex-col gap-1">
        <h2 id="pin-tarjeta" className="text-lg font-semibold text-heading">
          PIN
        </h2>
        <p className="text-sm text-muted-foreground">{t("El PIN lo genera el sistema de seguridad y nunca se muestra en pantalla.")}</p>
      </header>

      {confirmacion && <Aviso>{confirmacion.tipo === 'regenerar' ? t('El PIN se regeneró el {fecha}.', { fecha: formatearFechaHora(confirmacion.fecha, idioma) }) : t('Descargaste el sobre de PIN el {fecha}.', { fecha: formatearFechaHora(confirmacion.fecha, idioma) })}{confirmacion.debito && ' ' + t(AVISO_SOBRE_PIN)}</Aviso>}

      <div className="flex flex-wrap gap-3">
        {regenerar && (
          <Button type="button" variant="outline" size="lg" onClick={() => abrir('regenerar')} className="rounded-lg px-4">
            <KeyRound />
            {t("Regenerar PIN")}
          </Button>
        )}
        {sobre && (
          <Button type="button" variant="outline" size="lg" onClick={() => abrir('sobre')} className="rounded-lg px-4">
            <Download />
            {t("Descargar sobre de PIN")}
          </Button>
        )}
      </div>

      <Dialog open={dialogo !== null} onOpenChange={(abierto) => !abierto && setDialogo(null)}>
        <DialogContent className="gap-5 p-6 sm:max-w-lg">
          {dialogo === 'regenerar' && (
            <RegenerarPin tarjeta={tarjeta} onCancelar={() => setDialogo(null)} onTerminado={terminar} />
          )}
          {dialogo === 'sobre' && (
            <DescargarSobre tarjeta={tarjeta} onCancelar={() => setDialogo(null)} onTerminado={terminar} />
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}

interface PasoProps {
  tarjeta: Tarjeta
  onCancelar: () => void
  onTerminado: (mensaje: { tipo: 'regenerar' | 'sobre'; fecha: Date; debito?: boolean }) => void
}

function RegenerarPin({ tarjeta, onCancelar, onTerminado }: PasoProps) {
  const t = useTranslate()
  const idioma = useLanguage()
  const regenerar = useRegenerarPin(tarjeta.idTarjeta)
  const debito = tarjeta.tipoTarjeta === 'Debito'

  const confirmar = () =>
    regenerar.mutate(undefined, {
      onSuccess: () => {
        onTerminado({ tipo: 'regenerar', fecha: new Date(), debito })
      },
    })

  return (
    <Confirmacion
      titulo={t('Regenerar PIN · {numero}', { numero: tarjeta.numeroEnmascarado })}
      descripcion={
        <>
          {t("El sistema genera un PIN nuevo y el anterior deja de servir. Nadie lo ve en pantalla.")}
          {debito && ' ' + t('Se genera también un sobre de PIN nuevo para entregarlo al cliente.')}
        </>
      }
      error={regenerar.isError ? mensajeErrorAccionTarjeta(toApiError(regenerar.error), 'pin', idioma) : null}
      pendiente={regenerar.isPending}
      etiqueta={t("Regenerar PIN")}
      onCancelar={onCancelar}
      onConfirmar={confirmar}
    />
  )
}

function DescargarSobre({ tarjeta, onCancelar, onTerminado }: PasoProps) {
  const t = useTranslate()
  const idioma = useLanguage()
  const descargar = useDescargarSobrePin(tarjeta.idTarjeta)

  const confirmar = () =>
    descargar.mutate(undefined, {
      onSuccess: () => onTerminado({ tipo: 'sobre', fecha: new Date() }),
    })

  return (
    <Confirmacion
      titulo={t('Sobre de PIN · {numero}', { numero: tarjeta.numeroEnmascarado })}
      descripcion={t("El sobre solo se puede descargar una vez. Descárgalo cuando vayas a imprimirlo y entrégalo al cliente con la tarjeta.")}
      error={descargar.isError ? mensajeErrorAccionTarjeta(toApiError(descargar.error), 'sobrePin', idioma) : null}
      pendiente={descargar.isPending}
      etiqueta={t("Descargar sobre")}
      onCancelar={onCancelar}
      onConfirmar={confirmar}
    />
  )
}

interface ConfirmacionProps {
  titulo: string
  descripcion: ReactNode
  error: string | null
  pendiente: boolean
  etiqueta: string
  onCancelar: () => void
  onConfirmar: () => void
}

function Confirmacion({ titulo, descripcion, error, pendiente, etiqueta, onCancelar, onConfirmar }: ConfirmacionProps) {
  const t = useTranslate()
  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-lg font-semibold text-heading">{titulo}</DialogTitle>
        <DialogDescription>{descripcion}</DialogDescription>
      </DialogHeader>
      {error && <Aviso tono="error">{error}</Aviso>}
      <DialogFooter className="-mx-6 -mb-6 px-6">
        <Button type="button" variant="outline" size="lg" onClick={onCancelar} className="rounded-lg px-4">
          {t("Volver")}
        </Button>
        <Button type="button" size="lg" disabled={pendiente} onClick={onConfirmar} className="rounded-lg px-4 font-semibold">
          {pendiente && <LoaderCircle className="animate-spin" />}
          {etiqueta}
        </Button>
      </DialogFooter>
    </>
  )
}
