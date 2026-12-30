import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle } from 'lucide-react'

import type { MensajeContable } from '@/features/contabilidad/lib/mensajes'
import { toApiError } from '@/shared/api'
import {
  Aviso,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ErrorApi,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui'
import { useCiudades } from '@/features/catalogos'
import type { Feriado } from '@/features/contabilidad/api/feriados.contract'
import { CampoCuenta, inputCuentaClassName } from '@/features/contabilidad/components/CampoCuenta'
import { useCrearFeriado, useEditarFeriado } from '@/features/contabilidad/hooks/useFeriados'
import { a11yCampoCuenta } from '@/features/contabilidad/lib/cuenta-form'
import {
  LARGO_MAXIMO_MOTIVO_TRASLADO,
  LARGO_MAXIMO_NOMBRE_FERIADO,
  MAXIMO_DIAS_FERIADO,
  aEntrada,
  aParche,
  feriadoFormSchemaDesde,
  mensajeErrorFeriados,
  valoresIniciales,
  type FeriadoFormData,
  type FeriadoFormInput,
} from '@/features/contabilidad/lib/feriados'

const selectClassName = 'w-full rounded-xl border-border bg-field px-3 text-base data-[size=default]:h-11'

/** `undefined` = cerrado, `null` = registrar uno nuevo, un feriado = editarlo */
export type FeriadoEnEdicion = Feriado | null | undefined

interface FeriadoDialogProps {
  feriado: FeriadoEnEdicion
  fechaVigente: string
  /** Sin el permiso de plataforma solo se registran feriados de una ciudad */
  soloLocal: boolean
  onCerrar: () => void
  onHecho: (mensaje: MensajeContable) => void
}

/** Registrar o cambiar un feriado, nacional o de una ciudad. El rango es el descanso efectivo */
export function FeriadoDialog({ feriado, fechaVigente, soloLocal, onCerrar, onHecho }: FeriadoDialogProps) {
  const t = useTranslate()
  return (
    <Dialog open={feriado !== undefined} onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent className="gap-5 p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">
            {feriado ? t('Editar {nombre}', { nombre: feriado.nombre }) : t('Registrar feriado')}
          </DialogTitle>
          <DialogDescription>{t('Solo se cambian días posteriores a la fecha contable vigente.')}</DialogDescription>
        </DialogHeader>
        {feriado !== undefined && (
          <FormularioFeriado key={feriado?.idFeriado ?? 'nuevo'} feriado={feriado} fechaVigente={fechaVigente} soloLocal={soloLocal} onCancelar={onCerrar} onHecho={onHecho} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function FormularioFeriado({
  feriado,
  fechaVigente,
  soloLocal,
  onCancelar,
  onHecho,
}: {
  feriado: Feriado | null
  fechaVigente: string
  soloLocal: boolean
  onCancelar: () => void
  onHecho: (mensaje: MensajeContable) => void
}) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const crear = useCrearFeriado()
  const editar = useEditarFeriado()
  const [errorGeneral, setErrorGeneral] = useState<ReturnType<typeof toApiError> | 'sin-cambio' | null>(null)
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<FeriadoFormInput, unknown, FeriadoFormData>({
    resolver: zodResolver(feriadoFormSchemaDesde(fechaVigente)),
    defaultValues: valoresIniciales(feriado, soloLocal),
  })
  const trasladado = useWatch({ control, name: 'trasladado' })
  const local = useWatch({ control, name: 'local' })
  const ciudades = useCiudades(local ? 'ECU' : undefined)
  const procesando = crear.isPending || editar.isPending

  const alFallar = (error: unknown) => setErrorGeneral(toApiError(error))

  const guardar = (datos: FeriadoFormData) => {
    setErrorGeneral(null)
    if (!feriado) {
      crear.mutate(aEntrada(datos), { onSuccess: (nuevo) => onHecho({ clave: 'Registramos el feriado {nombre}.', valores: { nombre: nuevo.nombre } }), onError: alFallar })
      return
    }
    const parche = aParche(feriado, datos)
    if (!parche) {
      setErrorGeneral('sin-cambio')
      return
    }
    editar.mutate(
      { id: feriado.idFeriado, parche },
      { onSuccess: (cambiado) => onHecho({ clave: 'Actualizamos el feriado {nombre}.', valores: { nombre: cambiado.nombre } }), onError: alFallar },
    )
  }

  return (
    <form onSubmit={handleSubmit(guardar)} noValidate className="flex flex-col gap-5">
      <CampoCuenta id="feriado-nombre" label={t("Nombre")} error={errors.nombre?.message && traducir(errors.nombre.message)}>
        <Input
          id="feriado-nombre"
          autoComplete="off"
          maxLength={LARGO_MAXIMO_NOMBRE_FERIADO}
          className={inputCuentaClassName}
          {...a11yCampoCuenta('feriado-nombre', errors.nombre?.message)}
          {...register('nombre')}
        />
      </CampoCuenta>

      <div className="grid gap-4 sm:grid-cols-2">
        <CampoCuenta id="feriado-desde" label={t("Primer día de descanso")} error={errors.fechaDesde?.message && traducir(errors.fechaDesde.message)}>
          <Input id="feriado-desde" type="date" className={inputCuentaClassName} {...a11yCampoCuenta('feriado-desde', errors.fechaDesde?.message)} {...register('fechaDesde')} />
        </CampoCuenta>
        <CampoCuenta
          id="feriado-hasta"
          label={t("Último día de descanso")}
          error={errors.fechaHasta?.message && traducir(errors.fechaHasta.message)}
          ayuda={t('Igual al primero si es un solo día. Máximo {dias} días.', { dias: MAXIMO_DIAS_FERIADO })}
        >
          <Input
            id="feriado-hasta"
            type="date"
            className={inputCuentaClassName}
            {...a11yCampoCuenta('feriado-hasta', errors.fechaHasta?.message, 'ayuda')}
            {...register('fechaHasta')}
          />
        </CampoCuenta>
      </div>

      {/* El alcance se elige al registrar: un feriado guardado no pasa de nacional a local */}
      {!feriado && !soloLocal && (
        <div className="flex items-center gap-3">
          <Checkbox id="feriado-local" checked={local} onCheckedChange={(marcado) => setValue('local', marcado === true, { shouldValidate: false })} />
          <Label htmlFor="feriado-local" className="text-sm font-medium text-heading">{t('Rige solo en una ciudad')}</Label>
        </div>
      )}

      {local && (
        <CampoCuenta
          id="feriado-ciudad"
          label={t('Ciudad')}
          error={errors.idCiudad?.message && traducir(errors.idCiudad.message)}
          ayuda={t('Cuenta para los vencimientos y la caja de las agencias de esa ciudad.')}
        >
          <Controller
            control={control}
            name="idCiudad"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange} disabled={!ciudades.data.length}>
                <SelectTrigger
                  id="feriado-ciudad"
                  ref={field.ref}
                  onBlur={field.onBlur}
                  className={selectClassName}
                  {...a11yCampoCuenta('feriado-ciudad', errors.idCiudad?.message, 'ayuda')}
                >
                  <SelectValue placeholder={ciudades.isLoading ? t('Cargando ciudades…') : ciudades.isError ? t('No se pudo cargar') : t('Elige la ciudad')} />
                </SelectTrigger>
                <SelectContent position="popper" className="max-h-72">
                  {ciudades.data.map((ciudad) => (
                    <SelectItem key={ciudad.idCiudad} value={String(ciudad.idCiudad)}>
                      {ciudad.nombre} ({ciudad.provincia})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {ciudades.isError && (
            <Button type="button" variant="outline" size="sm" onClick={() => ciudades.refetch()} className="w-fit">
              {t('Reintentar')}
            </Button>
          )}
        </CampoCuenta>
      )}

      <div className="flex items-center gap-3">
        <Checkbox
          id="feriado-trasladado"
          checked={trasladado}
          onCheckedChange={(marcado) => setValue('trasladado', marcado === true, { shouldValidate: false })}
        />
        <Label htmlFor="feriado-trasladado" className="text-sm font-medium text-heading">{t("El feriado se trasladó de otro día")}
        </Label>
      </div>

      {trasladado && (
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoCuenta id="feriado-original" label={t("Día en que caía")} error={errors.fechaOriginal?.message && traducir(errors.fechaOriginal.message)}>
            <Input id="feriado-original" type="date" className={inputCuentaClassName} {...a11yCampoCuenta('feriado-original', errors.fechaOriginal?.message)} {...register('fechaOriginal')} />
          </CampoCuenta>
          <CampoCuenta id="feriado-motivo" label={t("Motivo del traslado")} error={errors.motivoTraslado?.message && traducir(errors.motivoTraslado.message)}>
            <Input
              id="feriado-motivo"
              autoComplete="off"
              maxLength={LARGO_MAXIMO_MOTIVO_TRASLADO}
              className={inputCuentaClassName}
              {...a11yCampoCuenta('feriado-motivo', errors.motivoTraslado?.message)}
              {...register('motivoTraslado')}
            />
          </CampoCuenta>
        </div>
      )}

      {errorGeneral === 'sin-cambio' && <Aviso tono="error">{t('No cambiaste nada.')}</Aviso>}
      {errorGeneral && errorGeneral !== 'sin-cambio' && <ErrorApi error={errorGeneral} mensaje={mensajeErrorFeriados(errorGeneral, 'mantenimiento', traducir)} />}

      <DialogFooter className="-mx-6 -mb-6 px-6">
        <Button type="button" variant="outline" size="lg" onClick={onCancelar} className="rounded-lg px-4">
          {t("Cancelar")}</Button>
        <Button type="submit" size="lg" disabled={procesando} className="rounded-lg px-4 font-semibold">
          {procesando && <LoaderCircle className="animate-spin" />}
          {feriado ? t('Guardar') : t('Registrar')}
        </Button>
      </DialogFooter>
    </form>
  )
}
