import { localizarValidacionCaja } from '@/features/caja/lib/localizacion'
import { useTranslate, useLanguage } from '@/shared/i18n/use-translate'
import { useEffect, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm, useWatch } from 'react-hook-form'

import { armarDesglose, claveDenominacion, totalDesglose } from '@/features/boveda'
import { mensajeErrorAporte, mensajeErrorDeposito, prevalidarDeposito } from '@/features/caja/api/caja.api'
import type { DatosDeposito, PrevalidacionDeposito } from '@/features/caja/api/deposito.contract'
import type { LimitesAporte } from '@/features/caja/lib/certificados'
import { depositoInicial, formularioDepositoSchema, nombreDepositante, rechazoEnCampo, TERCERO } from '@/features/caja/lib/deposito'
import type { Presentante } from '@/features/caja/lib/retiro'
import { Campo, CamposDocumento, SeccionDesglose, SelectCampo } from '@/features/caja/components/OperacionVentanilla'
import { ConPresentantes, OpcionesPresentantes } from '@/features/caja/components/PresentantesCuenta'
import { SelectorTipoPropio } from '@/features/caja/components/SelectorTipoPropio'
import { useValoresDenominaciones } from '@/features/caja/hooks/useOperacionVentanilla'
import type { Cuenta } from '@/features/cuenta'
import { toApiError } from '@/shared/api'
import { Aviso, Button, Input, MontoInput, Textarea } from '@/shared/ui'

interface Props {
  idJornada: number
  cuenta: Cuenta
  /** E7-10 · Límites del aporte a certificados; se prevalida como `Aporte_Certificado` */
  aporte?: LimitesAporte
  /** PAR-I04 · Deja elegir un tipo propio; el aporte y el cobro de crédito no lo admiten */
  conTipoPropio?: boolean
  /** `quien` es el nombre de quien entrega el efectivo, para el resumen */
  alRevisar: (datos: DatosDeposito, prevalidacion: PrevalidacionDeposito, quien: string) => void
}

/** E7-03 · Depósito, aporte (E7-10) o cobro de crédito en efectivo: lo entrega el titular, un autorizado vigente o un tercero */
export function FormularioDeposito(props: Props) {
  const t = useTranslate()
  return (
    <ConPresentantes
      cuenta={props.cuenta}
      sinAutorizados={t("No pudimos consultar los autorizados de la cuenta. Por ahora solo puede entregar el efectivo el titular o un tercero.")}
    >
      {(presentantes) => <Formulario {...props} presentantes={presentantes} />}
    </ConPresentantes>
  )
}

function Formulario(props: Props & { presentantes: readonly Presentante[] }) {
  const language = useLanguage()
  const t = useTranslate()
  const { idJornada, cuenta, presentantes } = props
  const operacion = props.aporte ? 'aporte' : 'depósito'
  const { catalogo, valores } = useValoresDenominaciones()
  const { register, control, handleSubmit, setError, setFocus, formState: { errors } } = useForm({
    defaultValues: depositoInicial(cuenta),
    resolver: zodResolver(formularioDepositoSchema(cuenta, presentantes, valores, props.aporte)),
  })
  const [tipoPropio, setTipoPropio] = useState('')
  const persona = useWatch({ control, name: 'persona' })
  const tercero = persona === TERCERO
  const cantidades = useWatch({ control, name: 'cantidades' }) ?? {}
  const total = totalDesglose(armarDesglose(cantidades), valores)
  const revisar = useMutation({
    mutationFn: (datos: DatosDeposito) => prevalidarDeposito(idJornada, datos, props.aporte ? 'Aporte_Certificado' : 'Deposito'),
  })
  const errorRevision = revisar.isError ? toApiError(revisar.error) : null
  // Lo que se corrige en un campo se muestra junto a él y no también como aviso general
  const rechazoCampo = errorRevision ? rechazoEnCampo(errorRevision) : undefined
  // El foco va al campo cuando el formulario deja de estar deshabilitado por la prevalidación
  useEffect(() => {
    if (rechazoCampo && !revisar.isPending) setFocus(rechazoCampo.campo)
  }, [rechazoCampo, revisar.isPending, setFocus])
  const enviar = handleSubmit((campos) => {
    const datos: DatosDeposito = tipoPropio ? { ...campos, codigoTipoPropio: tipoPropio } : campos
    revisar.mutate(datos, {
      onSuccess: (previsto) => props.alRevisar(datos, previsto, nombreDepositante(datos.depositante, presentantes)),
      onError: (error) => {
        const rechazo = rechazoEnCampo(toApiError(error))
        if (rechazo) setError(rechazo.campo, { type: toApiError(error).code === 'DOCUMENTO_NO_VIGENTE' ? 'detalle-externo' : 'manual', message: rechazo.mensaje })
      },
    })
  })

  return (
    <form noValidate aria-busy={revisar.isPending} onSubmit={enviar} className="grid gap-5">
      <fieldset disabled={revisar.isPending} className="grid min-w-0 gap-6 rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <div className="grid gap-5">
            <h2 className="text-lg font-semibold text-heading">{props.aporte ? t('Datos del aporte') : t('Datos del depósito')}</h2>
            {props.conTipoPropio && <SelectorTipoPropio id="deposito-tipo-propio" idCuenta={cuenta.idCuenta} base="Deposito" valor={tipoPropio} alCambiar={setTipoPropio} />}
            <Controller
              name="monto"
              control={control}
              render={({ field }) => (
                <Campo id="deposito-monto" etiqueta={props.aporte ? t('Monto del aporte') : t('Monto del depósito')} error={localizarValidacionCaja(errors.monto?.message, language)}>
                  <MontoInput validacionEstricta id="deposito-monto" {...field} aria-invalid={!!errors.monto} aria-describedby={errors.monto ? 'deposito-monto-error' : undefined} />
                </Campo>
              )}
            />
            <Campo id="deposito-rol" etiqueta={props.aporte ? t("Quién entrega el efectivo") : t("Quién deposita")} error={localizarValidacionCaja(errors.persona?.message, language)}>
              <SelectCampo
                id="deposito-rol"
                aria-invalid={!!errors.persona}
                aria-describedby={errors.persona ? 'deposito-rol-error' : undefined}
                {...register('persona')}
              >
                <OpcionesPresentantes presentantes={presentantes} />
                <option value={TERCERO}>{t("Un tercero")}</option>
              </SelectCampo>
            </Campo>
            {tercero && (
              <Campo id="deposito-nombre" etiqueta={props.aporte ? t('Nombre de quien entrega') : t('Nombre del depositante')} error={localizarValidacionCaja(errors.nombre?.message, language)}>
                <Input id="deposito-nombre" autoComplete="off" maxLength={150} aria-invalid={!!errors.nombre} aria-describedby={errors.nombre ? 'deposito-nombre-error' : undefined} {...register('nombre')} />
              </Campo>
            )}
            <CamposDocumento
              id="deposito"
              etiquetaTipo={tercero ? t("Tipo de documento") : t("Documento revisado")}
              tipo={register('tipoDocumento')}
              numero={register('numeroDocumento')}
              errorTipo={localizarValidacionCaja(errors.tipoDocumento?.message, language)}
              errorNumero={errors.numeroDocumento?.type === 'detalle-externo' ? errors.numeroDocumento.message : localizarValidacionCaja(errors.numeroDocumento?.message, language)}
            />
            {persona === String(cuenta.idCliente) && (
              <p className="-mt-2 text-sm text-muted-foreground">
                {t("Opcional para el titular. Si revisas su documento, el comprobante impreso muestra el saldo.")}
              </p>
            )}
            <Campo id="deposito-declaracion" etiqueta={t("Declaración de origen de fondos")} error={localizarValidacionCaja(errors.declaracion?.message, language)}>
              <Textarea
                id="deposito-declaracion"
                rows={3}
                maxLength={250}
                aria-invalid={!!errors.declaracion}
                aria-describedby={errors.declaracion ? 'deposito-declaracion-error' : 'deposito-declaracion-ayuda'}
                {...register('declaracion')}
              />
              <p id="deposito-declaracion-ayuda" className="text-sm text-muted-foreground">{t("Completa la declaración si el monto alcanza el umbral institucional.")}</p>
            </Campo>
          </div>
          <SeccionDesglose
            id="deposito-desglose"
            catalogo={catalogo}
            cantidades={cantidades}
            total={total}
            registrar={(id) => register(`cantidades.${claveDenominacion(id)}`)}
            errores={errors.cantidades}
          />
        </div>
      </fieldset>
      {errorRevision && !rechazoCampo && (
        <Aviso tono="error">{(props.aporte ? mensajeErrorAporte : mensajeErrorDeposito)(errorRevision, `prevalidar el ${operacion}`, false, undefined, language)}</Aviso>
      )}
      <div className="flex justify-end">
        <Button type="submit" disabled={revisar.isPending || !catalogo.data?.length}>
          {revisar.isPending ? t('Validando…') : props.aporte ? t('Revisar aporte') : t('Revisar depósito')}
        </Button>
      </div>
    </form>
  )
}
