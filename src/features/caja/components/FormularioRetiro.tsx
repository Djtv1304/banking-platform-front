import { localizarValidacionCaja } from '@/features/caja/lib/localizacion'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm, useWatch } from 'react-hook-form'

import { armarDesglose, claveDenominacion, totalDesglose } from '@/features/boveda'
import { mensajeErrorRetiro, prevalidarRetiro } from '@/features/caja/api/caja.api'
import type { RedencionPorPagar } from '@/features/caja/api/certificados.contract'
import type { DatosRetiro, PrevalidacionRetiro } from '@/features/caja/api/retiro.contract'
import { Campo, CamposDocumento, SeccionDesglose, SelectCampo } from '@/features/caja/components/OperacionVentanilla'
import { OpcionesPresentantes } from '@/features/caja/components/PresentantesCuenta'
import { SelectorTipoPropio } from '@/features/caja/components/SelectorTipoPropio'
import { useValoresDenominaciones } from '@/features/caja/hooks/useOperacionVentanilla'
import { formatearMonto } from '@/features/caja/lib/formato'
import { formularioRetiroSchema, RETIRO_VACIO, type Presentante } from '@/features/caja/lib/retiro'
import { Aviso, Button, MontoInput } from '@/shared/ui'

interface Props {
  idJornada: number
  idCuenta: number
  presentantes: readonly Presentante[]
  /** E7-10 · El pago de una redención no tiene prevalidación: pasa directo a confirmar */
  redencion?: RedencionPorPagar
  /** Sin prevalidación cuando se paga una redención */
  alRevisar: (datos: DatosRetiro, prevalidacion?: PrevalidacionRetiro) => void
}

export function FormularioRetiro({ idJornada, idCuenta, presentantes, redencion, alRevisar }: Props) {
  const t = useTranslate()
  const language = useLanguage()
  const { catalogo, valores } = useValoresDenominaciones()
  const { register, control, handleSubmit, formState: { errors } } = useForm({
    defaultValues: { ...RETIRO_VACIO, idPresentante: presentantes.length === 1 ? String(presentantes[0].idCliente) : '' },
    resolver: zodResolver(formularioRetiroSchema(idCuenta, presentantes, valores, redencion)),
  })
  const [tipoPropio, setTipoPropio] = useState('')
  const cantidades = useWatch({ control, name: 'cantidades' }) ?? {}
  const total = totalDesglose(armarDesglose(cantidades), valores)
  const revisar = useMutation({
    mutationFn: (datos: DatosRetiro) => prevalidarRetiro(idJornada, datos),
  })
  const enviar = handleSubmit((campos) => {
    if (redencion) return alRevisar(campos)
    const datos: DatosRetiro = tipoPropio ? { ...campos, codigoTipoPropio: tipoPropio } : campos
    revisar.mutate(datos, { onSuccess: (previsto) => alRevisar(datos, previsto) })
  })
  const descripcion = (campo: keyof typeof errors, id: string) => (errors[campo] ? `${id}-error` : undefined)

  return (
    <form noValidate aria-busy={revisar.isPending} onSubmit={enviar} className="grid gap-5">
      <fieldset disabled={revisar.isPending} className="grid min-w-0 gap-6 rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <div className="grid gap-5">
            <h2 className="text-lg font-semibold text-heading">{redencion ? t("Datos del pago") : t("Datos del retiro")}</h2>
            {!redencion && <SelectorTipoPropio id="retiro-tipo-propio" idCuenta={idCuenta} base="Retiro" valor={tipoPropio} alCambiar={setTipoPropio} />}
            <Campo id="retiro-presentante" etiqueta={redencion ? t("Quién cobra") : t("Quién retira")} error={localizarValidacionCaja(errors.idPresentante?.message, language)}>
              <SelectCampo
                id="retiro-presentante"
                aria-invalid={!!errors.idPresentante}
                aria-describedby={descripcion('idPresentante', 'retiro-presentante')}
                {...register('idPresentante')}
              >
                {presentantes.length > 1 && <option value="">{redencion ? t("Selecciona a quien cobra") : t("Selecciona a quien retira")}</option>}
                <OpcionesPresentantes presentantes={presentantes} />
              </SelectCampo>
            </Campo>
            <CamposDocumento
              id="retiro"
              etiquetaTipo={t("Documento revisado")}
              tipo={register('tipoDocumento')}
              numero={register('numeroDocumento')}
              errorTipo={localizarValidacionCaja(errors.tipoDocumento?.message, language)}
              errorNumero={localizarValidacionCaja(errors.numeroDocumento?.message, language)}
            />
            {redencion ? (
              <dl>
                <dt className="text-sm text-muted-foreground">{t("Monto autorizado")}</dt>
                <dd className="text-lg font-semibold text-heading tabular-nums">{formatearMonto(redencion.montoAutorizado, language)}</dd>
              </dl>
            ) : (
              <Controller
                name="monto"
                control={control}
                render={({ field }) => (
                  <Campo id="retiro-monto" etiqueta={t("Monto del retiro")} error={localizarValidacionCaja(errors.monto?.message, language)}>
                    <MontoInput validacionEstricta id="retiro-monto" {...field} aria-invalid={!!errors.monto} aria-describedby={descripcion('monto', 'retiro-monto')} />
                  </Campo>
                )}
              />
            )}
          </div>
          <SeccionDesglose
            id="retiro-desglose"
            catalogo={catalogo}
            cantidades={cantidades}
            total={total}
            registrar={(id) => register(`cantidades.${claveDenominacion(id)}`)}
            errores={errors.cantidades}
          />
        </div>
      </fieldset>
      {revisar.isError && <Aviso tono="error">{mensajeErrorRetiro(revisar.error, 'prevalidar el retiro', false, language)}</Aviso>}
      <div className="flex justify-end">
        <Button type="submit" disabled={revisar.isPending || !catalogo.data?.length}>
          {revisar.isPending ? t("Validando…") : redencion ? t("Revisar pago") : t("Revisar retiro")}
        </Button>
      </div>
    </form>
  )
}
