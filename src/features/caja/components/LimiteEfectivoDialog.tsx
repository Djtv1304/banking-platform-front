import { useTranslate, useLanguage, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'

import { mensajePermisoAdministrarCaja, operacionSinConfirmar, solicitarLimiteEfectivo } from '@/features/caja/api/caja.api'
import type { CajaFisica } from '@/features/caja/api/caja.contract'
import { formatearMonto } from '@/features/caja/lib/formato'
import { toApiError } from '@/shared/api'
import { centavosDeTexto, dolaresDeCentavos } from '@/shared/lib/monto'
import { Aviso, Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, ErrorApi, Label, MontoInput } from '@/shared/ui'

export function LimiteEfectivoDialog({ caja, agencia, alCerrar }: { caja: CajaFisica; agencia: string; alCerrar: () => void }) {
  const t = useTranslate()
  const language = useLanguage()
  const known = useTranslateKnown()
  const [monto, setMonto] = useState('')
  const [errorMonto, setErrorMonto] = useState('')
  const navegar = useNavigate()
  const solicitud = useMutation({
    retry: false,
    mutationFn: (limite: number) => solicitarLimiteEfectivo(caja.idCajaFisica, limite),
    onSuccess: ({ idSolicitud }) => void navegar(`/aprobaciones/${idSolicitud}`),
  })
  const error = solicitud.isError ? toApiError(solicitud.error) : null
  const pendiente = error?.code === 'SOLICITUD_YA_PENDIENTE'
  const incierta = error !== null && operacionSinConfirmar(error)
  const bloqueada = solicitud.isPending || pendiente || incierta
  const textoError = error?.code === 'LIMITE_INFERIOR_AL_MINIMO' || error?.code === 'MINIMO_SUPERA_LIMITE_CAJA'
    ? t("El límite debe cubrir la dotación mínima de apertura aplicable, incluida la programada.")
    : error?.status === 403 ? mensajePermisoAdministrarCaja(error, language) ?? t("Tu perfil o agencia no permite solicitar cambios para esta caja.")
      : error?.status === 404 ? t("La caja ya no está disponible en tu alcance.")
        : undefined

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (bloqueada) return
    const centavos = centavosDeTexto(monto)
    if (centavos === null || centavos <= 0) {
      setErrorMonto('Ingresa un monto mayor que cero con hasta dos decimales.')
      return
    }
    if (caja.montoMinimoApertura != null && centavos < Math.round(caja.montoMinimoApertura * 100)) {
      setErrorMonto('El límite debe cubrir la dotación mínima de apertura.')
      return
    }
    setErrorMonto('')
    solicitud.mutate(dolaresDeCentavos(centavos))
  }

  return <Dialog open onOpenChange={abierto => { if (!abierto && !solicitud.isPending) alCerrar() }}>
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{t("Solicitar cambio de límite")}</DialogTitle>
        <DialogDescription>{agencia} · {caja.codigoCaja ? t('Caja {codigo}', { codigo: caja.codigoCaja }) : t("Caja seleccionada")}</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={enviar}>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div><dt className="text-sm text-muted-foreground">{t("Límite máximo vigente")}</dt><dd className="font-semibold">{caja.limiteEfectivoCaja == null ? t("Sin límite configurado") : formatearMonto(caja.limiteEfectivoCaja, language)}</dd></div>
          {caja.montoMinimoApertura != null && <div><dt className="text-sm text-muted-foreground">{t("Dotación mínima de apertura")}</dt><dd className="font-semibold">{formatearMonto(caja.montoMinimoApertura, language)}</dd></div>}
        </dl>
        <div className="grid gap-2">
          <Label htmlFor="nuevo-limite">{t("Nuevo límite solicitado (USD)")}</Label>
          <MontoInput validacionEstricta id="nuevo-limite" value={monto} disabled={bloqueada} aria-invalid={!!errorMonto} aria-describedby={errorMonto ? 'error-nuevo-limite' : undefined}
            onChange={valor => { setMonto(valor); setErrorMonto(''); solicitud.reset() }} />
          {errorMonto && <p id="error-nuevo-limite" className="text-sm text-destructive">{known(errorMonto)}</p>}
        </div>
        <Aviso>{t("La solicitud debe ser aprobada por otra persona")}</Aviso>
        {pendiente || incierta ? <>
          <ErrorApi error={error} mensaje={pendiente ? t("Ya hay una solicitud pendiente para esta caja.") : t("No se pudo confirmar el envío. Consulta Aprobaciones antes de volver a solicitar el cambio.")} />
          <Button asChild variant="outline" size="sm" className="w-fit"><Link to="/aprobaciones">{t("Ir a aprobaciones")}</Link></Button>
        </>
          : error && <ErrorApi error={error} mensaje={textoError} />}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={solicitud.isPending} onClick={alCerrar}>{t("Volver")}</Button>
          <Button type="submit" disabled={bloqueada}>{solicitud.isPending ? t("Enviando…") : t("Enviar a aprobación")}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
