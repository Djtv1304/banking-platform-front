import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import { FRECUENCIA_MAXIMA, FRECUENCIA_MINIMA, type EntradaRegla, type ReglaGestion } from '@/features/alertas-gestion/api/alertas-gestion.contract'
import { SelectorResponsable } from '@/features/alertas-gestion/components/SelectorResponsable'
import { conservarConListaAbierta, entradaRegla, escribirUmbral, esquemaRegla, responsableDe, type BorradorRegla } from '@/features/alertas-gestion/lib/formularios'
import { mensajeError, nombreRegla, significadoUmbral, valorConUnidad } from '@/features/alertas-gestion/lib/presentacion'
import type { Message } from '@/shared/i18n/catalog'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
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
} from '@/shared/ui'

const ETIQUETA_UMBRAL: Record<ReglaGestion['unidad'], Message> = { USD: 'Umbral en dólares', PORCENTAJE: 'Umbral en porcentaje', DIAS: 'Umbral en días' }

interface Props {
  regla: ReglaGestion
  procesando: boolean
  error: unknown
  onCerrar: () => void
  onGuardar: (entrada: EntradaRegla) => void
}

export function DialogoRegla({ regla, procesando, error, onCerrar, onGuardar }: Props) {
  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !procesando && onCerrar()}>
      <DialogContent showCloseButton={!procesando} onEscapeKeyDown={conservarConListaAbierta} className="max-h-[90vh] gap-5 overflow-y-auto p-6 sm:max-w-lg">
        <FormularioRegla regla={regla} procesando={procesando} error={error} onCerrar={onCerrar} onGuardar={onGuardar} />
      </DialogContent>
    </Dialog>
  )
}

function FormularioRegla({ regla, procesando, error, onCerrar, onGuardar }: Props) {
  const t = useTranslate()
  const validar = useTranslateKnown()
  const idioma = useLanguage()
  const { control, register, handleSubmit, formState: { errors } } = useForm<BorradorRegla>({
    resolver: zodResolver(esquemaRegla(regla)),
    defaultValues: {
      umbral: escribirUmbral(regla.umbral),
      frecuencia: String(regla.frecuenciaMinutos),
      responsable: responsableDe(regla, t('Sin nombre disponible')),
      activa: regla.activa,
    },
  })
  const mostrarError = (campo: keyof BorradorRegla) =>
    errors[campo] && <p id={`regla-gestion-${campo}-error`} role="alert" className="text-xs text-destructive">{validar(errors[campo].message ?? '')}</p>
  const descripcion = (campo: keyof BorradorRegla, ayuda?: string) =>
    [ayuda, errors[campo] && `regla-gestion-${campo}-error`].filter(Boolean).join(' ') || undefined

  return (
    <form noValidate onSubmit={(evento) => void handleSubmit((borrador) => onGuardar(entradaRegla(borrador)))(evento)} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle className="text-lg leading-snug font-semibold text-heading">{nombreRegla(regla.codigo, regla.nombre, t)}</DialogTitle>
        <DialogDescription>{t('Otra persona debe aprobar el cambio. Hasta entonces la regla sigue como está.')}</DialogDescription>
      </DialogHeader>

      {error != null && <ErrorApi error={error} mensaje={mensajeError(error, t)} />}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="regla-gestion-umbral">{t(ETIQUETA_UMBRAL[regla.unidad])}</Label>
        <Input
          id="regla-gestion-umbral"
          inputMode={regla.umbralMinimo < 0 ? 'text' : regla.unidad === 'DIAS' ? 'numeric' : 'decimal'}
          autoComplete="off"
          maxLength={20}
          readOnly={procesando}
          aria-invalid={!!errors.umbral}
          aria-describedby={descripcion('umbral', 'regla-gestion-umbral-ayuda')}
          {...register('umbral')}
        />
        <p id="regla-gestion-umbral-ayuda" className="text-xs text-muted-foreground">
          {significadoUmbral(regla.codigo, t)}{' '}
          {t('Entre {minimo} y {maximo}.', {
            minimo: valorConUnidad(regla.umbralMinimo, regla.unidad, idioma, t),
            maximo: valorConUnidad(regla.umbralMaximo, regla.unidad, idioma, t),
          })}
        </p>
        {mostrarError('umbral')}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="regla-gestion-frecuencia">{t('Se revisa cada (minutos)')}</Label>
        <Input
          id="regla-gestion-frecuencia"
          inputMode="numeric"
          autoComplete="off"
          maxLength={5}
          readOnly={procesando}
          aria-invalid={!!errors.frecuencia}
          aria-describedby={descripcion('frecuencia', 'regla-gestion-frecuencia-ayuda')}
          {...register('frecuencia')}
        />
        <p id="regla-gestion-frecuencia-ayuda" className="text-xs text-muted-foreground">
          {t('De {minimo} a {maximo} minutos (una semana).', { minimo: FRECUENCIA_MINIMA, maximo: FRECUENCIA_MAXIMA })}
        </p>
        {mostrarError('frecuencia')}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="regla-gestion-responsable">{t('Responsable de atenderla')}</Label>
        <Controller
          control={control}
          name="responsable"
          render={({ field }) => (
            <SelectorResponsable
              id="regla-gestion-responsable"
              valor={field.value}
              onCambiar={field.onChange}
              disabled={procesando}
              invalido={!!errors.responsable}
              descripcionError={descripcion('responsable')}
            />
          )}
        />
        {mostrarError('responsable')}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <Controller
            control={control}
            name="activa"
            render={({ field }) => (
              <Checkbox
                id="regla-gestion-activa"
                checked={field.value}
                onCheckedChange={(marcada) => field.onChange(marcada === true)}
                disabled={procesando || !regla.conFuente}
                aria-describedby={descripcion('activa', regla.conFuente ? undefined : 'regla-gestion-sin-fuente')}
              />
            )}
          />
          <Label htmlFor="regla-gestion-activa">{t('Regla activa')}</Label>
        </div>
        {!regla.conFuente && (
          <div id="regla-gestion-sin-fuente"><Aviso>{t('Todavía no hay pólizas registradas en el sistema: esta regla no se puede activar.')}</Aviso></div>
        )}
        {mostrarError('activa')}
      </div>

      <DialogFooter className="-mx-6 -mb-6 px-6">
        <Button type="button" variant="outline" disabled={procesando} onClick={onCerrar}>{t('Cancelar')}</Button>
        <Button type="submit" disabled={procesando} aria-busy={procesando}>{procesando ? t('Enviando…') : t('Solicitar cambio')}</Button>
      </DialogFooter>
    </form>
  )
}
