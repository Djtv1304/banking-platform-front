import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Button, ErrorApi, Input, Label } from '@/shared/ui'
import { Textarea } from '@/shared/ui/textarea'
import { crearVersion, editarVersion, verVistaPrevia } from '@/features/notificaciones/api/plantillas.api'
import {
  textoSchema,
  type Combinacion,
  type EventoAviso,
  type PlantillaDetalle,
  type TextoPlantilla,
  type Version,
} from '@/features/notificaciones/api/plantillas.contract'

interface Props {
  combinacion: Combinacion
  evento: EventoAviso
  maxSms: number
  /** El borrador que se edita; sin él se crea una versión nueva */
  borrador?: Version
  /** Texto de partida de una versión nueva */
  base?: Version
  onGuardada: (plantilla: PlantillaDetalle) => void
  onCancelar: () => void
}

/** Escribe el texto de un aviso, con sus variables y una vista previa con datos de ejemplo. */
export function EditorPlantilla({ combinacion, evento, maxSms, borrador, base, onGuardada, onCancelar }: Props) {
  const t = useTranslate()
  const conocido = useTranslateKnown()
  const partida = borrador ?? base
  const cuerpo = useRef<HTMLTextAreaElement | null>(null)
  const { register, handleSubmit, getValues, setValue, control, trigger, formState: { errors } } = useForm<TextoPlantilla>({
    resolver: zodResolver(textoSchema),
    defaultValues: {
      asunto: partida?.asunto ?? '',
      cuerpo: partida?.cuerpo ?? '',
      vigenciaDesde: borrador?.vigenciaDesde ?? '',
      vigenciaHasta: borrador?.vigenciaHasta ?? '',
    },
  })
  const [asunto, texto] = useWatch({ control, name: ['asunto', 'cuerpo'] })
  const [visto, setVisto] = useState('')
  const previa = useMutation({ mutationFn: verVistaPrevia })
  const guardar = useMutation({
    mutationFn: (datos: TextoPlantilla) => (borrador ? editarVersion(borrador.idVersion, datos) : crearVersion(combinacion, datos)),
    onSuccess: onGuardada,
  })
  const campoCuerpo = register('cuerpo')

  const insertar = (nombre: string) => {
    const campo = cuerpo.current
    const actual = getValues('cuerpo')
    const inicio = campo?.selectionStart ?? actual.length
    const fin = campo?.selectionEnd ?? actual.length
    const marca = `{{${nombre}}}`
    setValue('cuerpo', actual.slice(0, inicio) + marca + actual.slice(fin), { shouldDirty: true })
    campo?.focus()
    campo?.setSelectionRange(inicio + marca.length, inicio + marca.length)
  }
  const ver = async () => {
    if (!(await trigger(['asunto', 'cuerpo']))) return
    const datos = textoSchema.shape
    const valores = { asunto: datos.asunto.parse(getValues('asunto')), cuerpo: datos.cuerpo.parse(getValues('cuerpo')) }
    setVisto(`${getValues('asunto')}\n${getValues('cuerpo')}`)
    previa.mutate({ evento: combinacion.evento, canal: combinacion.canal, ...valores })
  }
  const error = (campo: keyof TextoPlantilla) =>
    errors[campo] && <p id={`pla-${campo}-error`} role="alert" className="text-xs text-destructive">{conocido(errors[campo].message ?? '')}</p>
  const a11y = (campo: keyof TextoPlantilla) => ({
    id: `pla-${campo}`,
    'aria-invalid': !!errors[campo],
    'aria-describedby': errors[campo] ? `pla-${campo}-error` : undefined,
  })

  return (
    <form noValidate onSubmit={(e) => void handleSubmit((datos) => guardar.mutate(datos))(e)} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="pla-asunto">{t('Asunto del aviso')} {t('(obligatorio)')}</Label>
        <Input autoComplete="off" maxLength={150} {...a11y('asunto')} {...register('asunto')} />
        {error('asunto')}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="pla-cuerpo">{t('Texto del aviso')} {t('(obligatorio)')}</Label>
        <Textarea
          rows={7}
          maxLength={2000}
          {...a11y('cuerpo')}
          {...campoCuerpo}
          ref={(nodo) => { campoCuerpo.ref(nodo); cuerpo.current = nodo }}
        />
        {combinacion.canal === 'SMS' && <p className="text-xs text-muted-foreground">{t('Un SMS admite hasta {max} caracteres.', { max: maxSms })}</p>}
        {error('cuerpo')}
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t('Insertar un dato en el texto')}</legend>
        <ul className="flex flex-wrap gap-2">
          {evento.variables.map((v) => (
            <li key={v.nombre}>
              <Button type="button" size="sm" variant="outline" title={v.ejemplo} onClick={() => insertar(v.nombre)}>{conocido(v.descripcion)}</Button>
            </li>
          ))}
        </ul>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        {(['vigenciaDesde', 'vigenciaHasta'] as const).map((campo) => (
          <div key={campo} className="flex flex-col gap-1.5">
            <Label htmlFor={`pla-${campo}`}>{campo === 'vigenciaDesde' ? t('Rige desde (opcional)') : t('Rige hasta (opcional)')}</Label>
            <Input type="date" {...a11y(campo)} {...register(campo)} />
            {error(campo)}
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{t('Sin fechas, rige desde que otra persona la aprueba y hasta que se apruebe la siguiente.')}</p>

      {previa.isError && <ErrorApi error={previa.error} />}
      {previa.data && visto === `${asunto}\n${texto}` && (
        <section aria-label={t('Vista previa')} className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-4 text-sm">
          <p className="text-xs text-muted-foreground">{t('Así se verá, con datos de ejemplo:')}</p>
          <p className="wrap-break-word whitespace-pre-wrap"><strong>{previa.data.asunto}</strong>{'\n'}{previa.data.cuerpo}</p>
          {previa.data.observaciones.length > 0 && (
            <Aviso tono="error">
              <p>{t('Corrige esto antes de guardar:')}</p>
              <ul className="list-disc pl-4">{previa.data.observaciones.map((o) => <li key={o}>{o}</li>)}</ul>
            </Aviso>
          )}
        </section>
      )}
      {guardar.isError && <ErrorApi error={guardar.error} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={guardar.isPending}>{t('Guardar borrador')}</Button>
        <Button type="button" variant="outline" disabled={previa.isPending} onClick={() => void ver()}>{t('Vista previa')}</Button>
        <Button type="button" variant="ghost" disabled={guardar.isPending} onClick={onCancelar}>{t('Cancelar')}</Button>
      </div>
    </form>
  )
}
