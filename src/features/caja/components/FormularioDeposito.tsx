import { useMutation } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm, useWatch } from 'react-hook-form'
import type { ReactNode } from 'react'

import { armarDesglose, claveDenominacion, CuadriculaDenominaciones, erroresPorDenominacion, totalDesglose } from '@/features/boveda'
import { mensajeErrorCaja, prevalidarDeposito } from '@/features/caja/api/caja.api'
import type { DatosDeposito, PrevalidacionDeposito } from '@/features/caja/api/deposito.contract'
import { DEPOSITO_VACIO, formularioDepositoSchema } from '@/features/caja/lib/deposito'
import { formatearMonto } from '@/features/caja/lib/formato'
import { useDenominaciones } from '@/features/catalogos'
import { useTiposIdentidad } from '@/features/clientes'
import type { Cuenta } from '@/features/cuenta'
import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, Input, Label, MontoInput, Textarea } from '@/shared/ui'

const ESTILO_SELECT = 'h-10 w-full rounded-lg border border-border bg-field px-3 text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-invalid:border-destructive'

function Campo({ id, etiqueta, error, children }: { id: string; etiqueta: string; error?: string; children: ReactNode }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{etiqueta}</Label>
      {children}
      {error && <p id={`${id}-error`} className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

function TiposDocumento() {
  const catalogo = useTiposIdentidad()
  if (catalogo.isPending) return <option value="">Cargando tipos de documento…</option>
  return (
    <>
      <option value="">{catalogo.isError ? 'No se pudo cargar el catálogo' : 'Selecciona un tipo'}</option>
      {catalogo.data?.filter(({ activo }) => activo).map(({ codigo, nombre }) => (
        <option key={codigo} value={codigo}>{nombre}</option>
      ))}
    </>
  )
}

interface Props {
  idJornada: number
  cuenta: Cuenta
  alRevisar: (datos: DatosDeposito, prevalidacion: PrevalidacionDeposito) => void
}

export function FormularioDeposito({ idJornada, cuenta, alRevisar }: Props) {
  const catalogo = useDenominaciones()
  const valores = new Map(catalogo.data?.map(({ idDenominacion, valor }) => [idDenominacion, valor]))
  const { register, control, handleSubmit, setError, formState: { errors } } = useForm({
    defaultValues: DEPOSITO_VACIO,
    resolver: zodResolver(formularioDepositoSchema(cuenta, valores)),
  })
  const rol = useWatch({ control, name: 'rol' })
  const cantidades = useWatch({ control, name: 'cantidades' }) ?? {}
  const total = totalDesglose(armarDesglose(cantidades), valores)
  const errorDesglose = errors.cantidades?.message
  const revisar = useMutation({
    mutationFn: (datos: DatosDeposito) => prevalidarDeposito(idJornada, datos),
  })
  const errorRevision = revisar.isError ? toApiError(revisar.error) : null
  const enviar = handleSubmit((datos) => revisar.mutate(datos, {
    onSuccess: (previsto) => alRevisar(datos, previsto),
    onError: (error) => {
      if (toApiError(error).code === 'DECLARACION_ORIGEN_FONDOS_REQUERIDA') {
        setError('declaracion', { message: 'El monto exige una declaración de origen de fondos.' }, { shouldFocus: true })
      }
    },
  }))

  return (
    <form noValidate aria-busy={revisar.isPending} onSubmit={enviar} className="grid gap-5">
      <fieldset disabled={revisar.isPending} className="grid min-w-0 gap-6 rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <div className="grid gap-5">
            <h2 className="text-lg font-semibold text-heading">Datos del depósito</h2>
            <Controller
              name="monto"
              control={control}
              render={({ field }) => (
                <Campo id="deposito-monto" etiqueta="Monto del depósito" error={errors.monto?.message}>
                  <MontoInput id="deposito-monto" {...field} aria-invalid={!!errors.monto} aria-describedby={errors.monto ? 'deposito-monto-error' : undefined} />
                </Campo>
              )}
            />
            <Campo id="deposito-rol" etiqueta="Quién deposita">
              <select id="deposito-rol" className={ESTILO_SELECT} {...register('rol')}>
                <option value="Titular">Titular de la cuenta</option>
                <option value="Tercero">Un tercero</option>
              </select>
            </Campo>
            {rol === 'Tercero' && (
              <>
                <Campo id="deposito-nombre" etiqueta="Nombre del depositante" error={errors.nombre?.message}>
                  <Input id="deposito-nombre" autoComplete="off" maxLength={150} aria-invalid={!!errors.nombre} aria-describedby={errors.nombre ? 'deposito-nombre-error' : undefined} {...register('nombre')} />
                </Campo>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Campo id="deposito-tipo" etiqueta="Tipo de documento" error={errors.tipoDocumento?.message}>
                    <select id="deposito-tipo" className={ESTILO_SELECT} aria-invalid={!!errors.tipoDocumento} aria-describedby={errors.tipoDocumento ? 'deposito-tipo-error' : undefined} {...register('tipoDocumento')}>
                      <TiposDocumento />
                    </select>
                  </Campo>
                  <Campo id="deposito-documento" etiqueta="Número de documento" error={errors.numeroDocumento?.message}>
                    <Input id="deposito-documento" autoComplete="off" maxLength={20} aria-invalid={!!errors.numeroDocumento} aria-describedby={errors.numeroDocumento ? 'deposito-documento-error' : undefined} {...register('numeroDocumento')} />
                  </Campo>
                </div>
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
          <section aria-labelledby="deposito-desglose" className="grid min-w-0 gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="deposito-desglose" className="text-lg font-semibold text-heading">Desglose de efectivo</h2>
              <p className="text-sm text-muted-foreground">Total <strong className="text-heading tabular-nums">{formatearMonto(total)}</strong></p>
            </div>
            {catalogo.isPending && <Cargando texto="Cargando denominaciones…" />}
            {catalogo.isError && (
              <Aviso tono="error">
                No pudimos cargar las denominaciones.
                <Button type="button" variant="outline" size="sm" className="w-fit" disabled={catalogo.isFetching} onClick={() => void catalogo.refetch()}>Reintentar</Button>
              </Aviso>
            )}
            {catalogo.isSuccess && catalogo.data.length === 0 && <Aviso>No hay denominaciones disponibles.</Aviso>}
            {catalogo.isSuccess && (
              <CuadriculaDenominaciones
                denominaciones={catalogo.data}
                cantidades={cantidades}
                registrar={(id) => register(`cantidades.${claveDenominacion(id)}`)}
                errores={erroresPorDenominacion(errors.cantidades)}
              />
            )}
            {typeof errorDesglose === 'string' && <Aviso tono="error">{errorDesglose}</Aviso>}
          </section>
        </div>
      </fieldset>
      {errorRevision && errorRevision.code !== 'DECLARACION_ORIGEN_FONDOS_REQUERIDA' && (
        <Aviso tono="error">{mensajeErrorCaja(errorRevision, 'prevalidar el depósito')}</Aviso>
      )}
      <div className="flex justify-end">
        <Button type="submit" disabled={revisar.isPending || !catalogo.data?.length}>
          {revisar.isPending ? 'Validando…' : 'Revisar depósito'}
        </Button>
      </div>
    </form>
  )
}
