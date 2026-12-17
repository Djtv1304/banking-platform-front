import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle, Save } from 'lucide-react'

import { toApiError, type ApiError } from '@/shared/api'
import {
  Aviso,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui'
import {
  ETIQUETA_TIPO_TASA,
  tipoTasaSchema,
  type TasaInteres,
  type TipoTasa,
} from '@/features/catalogos/api/catalogos.contract'
import { Campo, inputClassName } from '@/features/catalogos/components/CampoCatalogo'
import { useCrearTasaInteres, useTiposCredito } from '@/features/catalogos/hooks/useCatalogos'
import { payloadTasa, tasaFormSchema, type TasaFormData, type TasaFormInput } from '@/features/catalogos/lib/tasa-form'
import { mensajeErrorCatalogo } from '@/features/catalogos/lib/mensajes'

const MENSAJES: Record<string, string> = {
  VIGENCIA_PASADA: 'La vigencia no puede empezar antes de hoy.',
  TIPO_CREDITO_NO_EXISTE: 'El tipo de crédito elegido no existe o está inactivo.',
  DATOS_INVALIDOS: 'Revisa los datos: hay valores que no son válidos.',
}

const mensajeError = (error: ApiError) =>
  error.code === 'SIN_PERMISO'
    ? 'Solo un administrador puede crear tasas de interés.'
    : (MENSAJES[error.code] ?? mensajeErrorCatalogo(error))

interface NuevaTasaDialogProps {
  abierto: boolean
  /** Tipos que se ofrecen (los del producto de la pestaña); sin esto, todos */
  tipos?: readonly TipoTasa[]
  onCerrar: () => void
  onGuardado: (tasa: TasaInteres) => void
}

/** Alta de una tasa de interés (solo ADMIN). Luego se vincula a subproductos desde Productos */
export function NuevaTasaDialog({ abierto, tipos, onCerrar, onGuardado }: NuevaTasaDialogProps) {
  const t = useTranslate()
  return (
    <Dialog open={abierto} onOpenChange={(a) => !a && onCerrar()}>
      <DialogContent showLanguageMenu className="max-h-[90vh] gap-5 overflow-y-auto p-6 sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">{t('Nueva tasa de interés')}</DialogTitle>
          <DialogDescription>
            {t('No puede cruzarse con otra tasa activa del mismo tipo de crédito en monto y fechas.')}
          </DialogDescription>
        </DialogHeader>
        {abierto && (
          <FormularioTasa
            tipos={tipos ?? tipoTasaSchema.options}
            onCancelar={onCerrar}
            onGuardado={onGuardado}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function FormularioTasa({
  tipos: permitidos,
  onCancelar,
  onGuardado,
}: {
  tipos: readonly TipoTasa[]
  onCancelar: () => void
  onGuardado: (t: TasaInteres) => void
}) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const tipos = useTiposCredito()
  const crear = useCrearTasaInteres()
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<TasaFormInput, unknown, TasaFormData>({
    resolver: zodResolver(tasaFormSchema),
    defaultValues: {
      tipoTasa: permitidos[0] ?? 'CREDITO',
      idTipoCredito: '',
      tasa: '',
      recargoMora: '',
      plazoMaximoMeses: '',
      montoMinimo: '',
      montoMaximo: '',
      vigenciaDesde: '',
      vigenciaHasta: '',
    },
  })

  const tipoTasa = useWatch({ control, name: 'tipoTasa' })
  const esCredito = tipoTasa === 'CREDITO'

  const texto = (id: string, nombre: Exclude<keyof TasaFormInput, 'idTipoCredito' | 'tipoTasa'>, label: string, ayuda?: string, type = 'text') => (
    <Campo id={id} label={label} error={errors[nombre]?.message ? tKnown(errors[nombre].message) : undefined} ayuda={ayuda}>
      <Input
        id={id}
        type={type}
        inputMode={type === 'text' ? 'decimal' : undefined}
        autoComplete="off"
        className={inputClassName}
        aria-invalid={!!errors[nombre]}
        aria-describedby={errors[nombre] ? `${id}-error` : undefined}
        {...register(nombre)}
      />
    </Campo>
  )

  return (
    <form
      onSubmit={handleSubmit((d) => crear.mutate(payloadTasa(d), { onSuccess: onGuardado }))}
      noValidate
      className="flex flex-col gap-5"
    >
      <Campo id="tasa-clase" label={t('Tipo de tasa')} error={errors.tipoTasa?.message ? tKnown(errors.tipoTasa.message) : undefined}>
        <Controller
          control={control}
          name="tipoTasa"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger
                id="tasa-clase"
                onBlur={field.onBlur}
                className="w-full rounded-xl border-border bg-field px-3 text-base data-[size=default]:h-11"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {permitidos.map((t) => (
                  <SelectItem key={t} value={t}>
                    {tKnown(ETIQUETA_TIPO_TASA[t])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </Campo>
      {esCredito && (
      <Campo id="tasa-tipo" label={t('Tipo de crédito')} error={errors.idTipoCredito?.message ? tKnown(errors.idTipoCredito.message) : undefined}>
        <Controller
          control={control}
          name="idTipoCredito"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger
                id="tasa-tipo"
                onBlur={field.onBlur}
                aria-invalid={!!errors.idTipoCredito}
                className="w-full rounded-xl border-border bg-field px-3 text-base data-[size=default]:h-11"
              >
                <SelectValue placeholder={t('Elige el tipo')} />
              </SelectTrigger>
              <SelectContent>
                {tipos.data.map((t) => (
                  <SelectItem key={t.idTipoCredito} value={String(t.idTipoCredito)}>
                    {t.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </Campo>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {texto('tasa-valor', 'tasa', t('Tasa nominal anual (%)'), t('Ej.: 16 o 16.5.'))}
        {texto('tasa-mora', 'recargoMora', t('Recargo por mora (%)'), t('Vacío: 0 %.'))}
        {texto('tasa-min', 'montoMinimo', tipoTasa === 'AHORRO' ? t('Saldo mínimo del tramo (USD)') : t('Monto mínimo (USD)'), t('Vacío: sin mínimo.'))}
        {texto('tasa-max', 'montoMaximo', tipoTasa === 'AHORRO' ? t('Saldo máximo del tramo (USD)') : t('Monto máximo (USD)'), t('Vacío: sin máximo.'))}
        {texto('tasa-plazo', 'plazoMaximoMeses', t('Plazo máximo (meses)'), esCredito ? undefined : t('Opcional.'))}
        <div />
        {texto('tasa-desde', 'vigenciaDesde', t('Vigente desde'), undefined, 'date')}
        {texto('tasa-hasta', 'vigenciaHasta', t('Vigente hasta'), t('Vacío: sin fecha de fin.'), 'date')}
      </div>
      {crear.error && <Aviso tono="error">{toApiError(crear.error).code === 'SIN_PERMISO' ? t('Solo un administrador puede crear tasas de interés.') : MENSAJES[toApiError(crear.error).code] ? tKnown(MENSAJES[toApiError(crear.error).code]) : mensajeError(toApiError(crear.error))}</Aviso>}
      <DialogFooter className="-mx-6 -mb-6 px-6">
        <Button type="button" variant="outline" size="lg" onClick={onCancelar} className="rounded-lg px-4">
          {t('Cancelar')}
        </Button>
        <Button type="submit" size="lg" disabled={crear.isPending} className="rounded-lg px-4 font-semibold">
          {crear.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
          {t('Crear tasa')}
        </Button>
      </DialogFooter>
    </form>
  )
}
