import { useMutation } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm, useWatch } from 'react-hook-form'

import { armarDesglose, claveDenominacion, totalDesglose } from '@/features/boveda'
import { mensajeErrorDeposito, prevalidarDeposito } from '@/features/caja/api/caja.api'
import type { DatosDeposito, PrevalidacionDeposito } from '@/features/caja/api/deposito.contract'
import type { LimitesAporte } from '@/features/caja/lib/certificados'
import { DEPOSITO_VACIO, formularioDepositoSchema } from '@/features/caja/lib/deposito'
import { Campo, CamposDocumento, SeccionDesglose, SelectCampo } from '@/features/caja/components/OperacionVentanilla'
import { useValoresDenominaciones } from '@/features/caja/hooks/useOperacionVentanilla'
import type { Cuenta } from '@/features/cuenta'
import { toApiError } from '@/shared/api'
import { Aviso, Button, Input, MontoInput, Textarea } from '@/shared/ui'

type Props = { idJornada: number; cuenta: Cuenta } & (
  | { aporte?: undefined; alRevisar: (datos: DatosDeposito, prevalidacion: PrevalidacionDeposito) => void }
  /** E7-10 · El aporte a certificados no tiene prevalidación: pasa directo a confirmar */
  | { aporte: LimitesAporte; alRevisar: (datos: DatosDeposito) => void }
)

export function FormularioDeposito(props: Props) {
  const { idJornada, cuenta } = props
  const operacion = props.aporte ? 'aporte' : 'depósito'
  const { catalogo, valores } = useValoresDenominaciones()
  const { register, control, handleSubmit, setError, formState: { errors } } = useForm({
    defaultValues: DEPOSITO_VACIO,
    resolver: zodResolver(formularioDepositoSchema(cuenta, valores, props.aporte)),
  })
  const rol = useWatch({ control, name: 'rol' })
  const cantidades = useWatch({ control, name: 'cantidades' }) ?? {}
  const total = totalDesglose(armarDesglose(cantidades), valores)
  const revisar = useMutation({
    mutationFn: (datos: DatosDeposito) => prevalidarDeposito(idJornada, datos),
  })
  const errorRevision = revisar.isError ? toApiError(revisar.error) : null
  const enviar = handleSubmit((datos) => {
    if (props.aporte) return props.alRevisar(datos)
    revisar.mutate(datos, {
      onSuccess: (previsto) => props.alRevisar(datos, previsto),
      onError: (error) => {
        if (toApiError(error).code === 'DECLARACION_ORIGEN_FONDOS_REQUERIDA') {
          setError('declaracion', { message: 'El monto exige una declaración de origen de fondos.' }, { shouldFocus: true })
        }
      },
    })
  })

  return (
    <form noValidate aria-busy={revisar.isPending} onSubmit={enviar} className="grid gap-5">
      <fieldset disabled={revisar.isPending} className="grid min-w-0 gap-6 rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <div className="grid gap-5">
            <h2 className="text-lg font-semibold text-heading">Datos del {operacion}</h2>
            <Controller
              name="monto"
              control={control}
              render={({ field }) => (
                <Campo id="deposito-monto" etiqueta={`Monto del ${operacion}`} error={errors.monto?.message}>
                  <MontoInput id="deposito-monto" {...field} aria-invalid={!!errors.monto} aria-describedby={errors.monto ? 'deposito-monto-error' : undefined} />
                </Campo>
              )}
            />
            <Campo id="deposito-rol" etiqueta={props.aporte ? 'Quién entrega el efectivo' : 'Quién deposita'}>
              <SelectCampo id="deposito-rol" {...register('rol')}>
                <option value="Titular">Titular de la cuenta</option>
                <option value="Tercero">Un tercero</option>
              </SelectCampo>
            </Campo>
            {rol === 'Tercero' && (
              <>
                <Campo id="deposito-nombre" etiqueta={props.aporte ? 'Nombre de quien entrega' : 'Nombre del depositante'} error={errors.nombre?.message}>
                  <Input id="deposito-nombre" autoComplete="off" maxLength={150} aria-invalid={!!errors.nombre} aria-describedby={errors.nombre ? 'deposito-nombre-error' : undefined} {...register('nombre')} />
                </Campo>
                <CamposDocumento
                  id="deposito"
                  etiquetaTipo="Tipo de documento"
                  tipo={register('tipoDocumento')}
                  numero={register('numeroDocumento')}
                  errorTipo={errors.tipoDocumento?.message}
                  errorNumero={errors.numeroDocumento?.message}
                />
              </>
            )}
            <Campo id="deposito-declaracion" etiqueta="Declaración de origen de fondos" error={errors.declaracion?.message}>
              <Textarea
                id="deposito-declaracion"
                rows={3}
                maxLength={250}
                aria-invalid={!!errors.declaracion}
                aria-describedby={errors.declaracion ? 'deposito-declaracion-error' : 'deposito-declaracion-ayuda'}
                {...register('declaracion')}
              />
              <p id="deposito-declaracion-ayuda" className="text-sm text-muted-foreground">Completa la declaración si el monto alcanza el umbral institucional.</p>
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
      {errorRevision && errorRevision.code !== 'DECLARACION_ORIGEN_FONDOS_REQUERIDA' && (
        <Aviso tono="error">{mensajeErrorDeposito(errorRevision, 'prevalidar el depósito')}</Aviso>
      )}
      <div className="flex justify-end">
        <Button type="submit" disabled={revisar.isPending || !catalogo.data?.length}>
          {revisar.isPending ? 'Validando…' : `Revisar ${operacion}`}
        </Button>
      </div>
    </form>
  )
}
