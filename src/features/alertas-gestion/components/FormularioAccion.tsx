import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle } from 'lucide-react'

import { COMENTARIO_MAXIMO, type Responsable } from '@/features/alertas-gestion/api/alertas-gestion.contract'
import { SelectorResponsable } from '@/features/alertas-gestion/components/SelectorResponsable'
import { atenderSchema, reasignarSchema, type BorradorAccion } from '@/features/alertas-gestion/lib/formularios'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Button, Label, Textarea } from '@/shared/ui'

interface Props {
  accion: 'atender' | 'reasignar'
  procesando: boolean
  /** Falso si, tras recargar, el servidor ya no ofrece la acción: el texto se conserva, pero no se envía */
  disponible: boolean
  onEnviar: (comentario: string, responsable: Responsable | null) => void
  onCancelar: () => void
}

/** Va dentro del detalle y guarda su propio borrador: recargar la alerta no lo toca. */
export function FormularioAccion({ accion, procesando, disponible, onEnviar, onCancelar }: Props) {
  const t = useTranslate()
  const validar = useTranslateKnown()
  const reasigna = accion === 'reasignar'
  const { control, register, handleSubmit, formState: { errors } } = useForm<BorradorAccion>({
    resolver: zodResolver(reasigna ? reasignarSchema : atenderSchema),
    defaultValues: { comentario: '', responsable: null },
  })
  const escrito = useWatch({ control, name: 'comentario' })

  return (
    <form
      noValidate
      aria-label={reasigna ? t('Reasignar la alerta') : t('Atender la alerta')}
      onSubmit={(evento) => void handleSubmit(({ comentario, responsable }) => onEnviar(comentario, responsable))(evento)}
      className="flex flex-col gap-4 rounded-xl border border-border bg-muted/30 p-4"
    >
      {reasigna && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="alerta-responsable">{t('Nuevo responsable')}</Label>
          <Controller
            control={control}
            name="responsable"
            render={({ field }) => (
              <SelectorResponsable
                id="alerta-responsable"
                valor={field.value}
                onCambiar={field.onChange}
                disabled={procesando}
                invalido={!!errors.responsable}
                descripcionError={errors.responsable ? 'alerta-responsable-error' : undefined}
              />
            )}
          />
          {errors.responsable && (
            <p id="alerta-responsable-error" role="alert" className="text-xs text-destructive">{validar(errors.responsable.message ?? '')}</p>
          )}
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="alerta-comentario">{reasigna ? t('Comentario (opcional)') : t('Comentario')}</Label>
        <Textarea
          id="alerta-comentario"
          rows={3}
          maxLength={COMENTARIO_MAXIMO}
          readOnly={procesando}
          aria-required={!reasigna}
          aria-invalid={!!errors.comentario}
          aria-describedby={errors.comentario ? 'alerta-comentario-ayuda alerta-comentario-error' : 'alerta-comentario-ayuda'}
          {...register('comentario')}
        />
        <div className="flex items-start justify-between gap-3 text-xs text-muted-foreground">
          <p id="alerta-comentario-ayuda">{t('Queda registrado en el historial.')}</p>
          <p className="tabular-nums">{escrito.length}/{COMENTARIO_MAXIMO}</p>
        </div>
        {errors.comentario && (
          <p id="alerta-comentario-error" role="alert" className="text-xs text-destructive">{validar(errors.comentario.message ?? '')}</p>
        )}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" disabled={procesando} onClick={onCancelar}>{t('Cancelar')}</Button>
        <Button type="submit" disabled={procesando || !disponible} aria-busy={procesando}>
          {procesando && <LoaderCircle aria-hidden className="animate-spin" />}
          {reasigna ? t('Confirmar reasignación') : t('Marcar como atendida')}
        </Button>
      </div>
    </form>
  )
}
