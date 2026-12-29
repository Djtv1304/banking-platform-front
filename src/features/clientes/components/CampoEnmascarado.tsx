import { useTranslateKnown } from '@/shared/i18n/use-translate'
import { ShieldCheck } from 'lucide-react'

import { ApiError } from '@/shared/api'
import { Button, ErrorApi, Input, Label } from '@/shared/ui'
import type { CampoRevelable } from '@/features/clientes/api/revelacion'
import { usePuedeVerSensible, useRevelacion, type ControlRevelacion } from '@/features/clientes/hooks/useRevelacion'
import { codigoValido, OCULTAR_TRAS_MS } from '@/features/clientes/lib/revelacion'

type CampoUnico = Exclude<CampoRevelable, 'correosSecundarios' | 'direcciones'>

interface CampoEnmascaradoProps {
  idCliente: number
  campo: CampoUnico
  /** Valor enmascarado tal como lo envía el backend (`******4065`) */
  valor: string
  /** Nombre del dato para los textos accesibles («documento», «correo»…) */
  etiqueta: string
  /** Presentación del valor completo (p. ej. una fecha) */
  formatear?: (valor: string) => string
}

/**
 * E5-05 · Muestra el dato enmascarado y, con `clientes.verSensible`, permite ver el valor completo
 * tras verificar un código MFA. El valor completo vive solo en el estado de este componente.
 */
export function CampoEnmascarado({ idCliente, campo, valor, etiqueta, formatear }: CampoEnmascaradoProps) {
  const t = useTranslateKnown()
  const etiquetaVisible = t(etiqueta)
  const puede = usePuedeVerSensible()
  const control = useRevelacion(idCliente, [campo])
  const { fase, datos } = control.estado
  const revelado = datos?.[campo]
  const completo = fase !== 'visible' ? null : revelado ? formatear?.(revelado) ?? revelado : t('Sin dato registrado')

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="break-all tabular-nums">{completo ?? valor}</span>
        {puede && fase === 'cerrado' && (
          <Button type="button" size="sm" variant="outline" onClick={control.abrir} aria-label={t('Mostrar valor completo: {etiqueta}').replace('{etiqueta}', etiquetaVisible)}>
            {t("Mostrar valor completo")}
          </Button>
        )}
        {fase === 'visible' && (
          <Button type="button" size="sm" variant="outline" onClick={control.ocultar} aria-label={t('Ocultar {etiqueta}').replace('{etiqueta}', etiquetaVisible)}>
            {t("Ocultar")}
          </Button>
        )}
      </div>
      {fase === 'visible' && <AvisoOcultamiento />}
      <PanelRevelacion id={`revelar-${campo}-${idCliente}`} etiqueta={etiqueta} control={control} />
    </div>
  )
}

export function AvisoOcultamiento() {
  const t = useTranslateKnown()
  return <p className="text-xs font-normal text-muted-foreground">{t('Se ocultará automáticamente en {segundos} segundos.').replace('{segundos}', String(OCULTAR_TRAS_MS / 1000))}</p>
}

/** Panel en línea (sin portal) para pedir el código de la app de autenticación */
type ControlPanelRevelacion = Omit<ControlRevelacion, 'estado'> & { estado: Omit<ControlRevelacion['estado'], 'datos'> }

export function PanelRevelacion({ id, etiqueta, control }: { id: string; etiqueta: string; control: ControlPanelRevelacion }) {
  const t = useTranslateKnown()
  const etiquetaVisible = t(etiqueta)
  const { fase, idDesafio, codigo, error, traceId } = control.estado
  if (fase === 'cerrado' || fase === 'visible') return null
  const verificando = fase === 'verificando'

  return (
    <div role="group" aria-label={t('Verificación para ver {etiqueta}').replace('{etiqueta}', etiquetaVisible)}
      className="flex flex-col gap-3 rounded-xl border border-border bg-muted p-4 text-sm font-normal">
      <p className="flex items-start gap-2 text-foreground">
        <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
        {t('Para ver {etiqueta} completo escribe el código de 6 dígitos de tu app de autenticación. La consulta queda registrada a tu nombre.').replace('{etiqueta}', etiquetaVisible)}
      </p>
      {fase === 'pidiendo' && <p role="status" className="text-muted-foreground">{t("Preparando la verificación…")}</p>}
      {error && <ErrorApi error={new ApiError(error, null, 'revelacion', [], traceId)} mensaje={t(error)} />}
      {(fase === 'codigo' || verificando) && idDesafio && (
        <form className="flex flex-col gap-2" noValidate onSubmit={(event) => { event.preventDefault(); control.enviar() }}>
          <Label htmlFor={id}>{t("Código de verificación")}</Label>
          <Input id={id} inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} className="max-w-40 tabular-nums"
            value={codigo} disabled={verificando} onChange={(event) => control.escribirCodigo(event.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={verificando || !codigoValido(codigo)}>{verificando ? t('Verificando…') : t('Ver valor completo')}</Button>
            <Button type="button" size="sm" variant="outline" onClick={control.ocultar}>{t("Cancelar")}</Button>
          </div>
        </form>
      )}
      {fase === 'codigo' && !idDesafio && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={control.abrir}>{t("Pedir un código nuevo")}</Button>
          <Button type="button" size="sm" variant="outline" onClick={control.ocultar}>{t("Cancelar")}</Button>
        </div>
      )}
    </div>
  )
}
