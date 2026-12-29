import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'

import {
  PERIODICIDADES_SERIE,
  serieNuevaSchema,
  UNIDADES_SERIE,
  type Serie,
  type SerieNueva,
} from '@/features/parametros/api/series.contract'
import { Campo, SELECT } from '@/features/parametros/components/Campo'
import { useCrearSerie } from '@/features/parametros/hooks/useSeries'
import { ETIQUETA_PERIODICIDAD, ETIQUETA_UNIDAD, mensajeErrorSerie } from '@/features/parametros/lib/series'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Button, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, Input } from '@/shared/ui'

/** PAR-I03 · Alta de una serie de tasas o índices; sus valores se cargan después */
export function SerieDialog({ onCerrar, onCreada }: { onCerrar: () => void; onCreada: (serie: Serie) => void }) {
  const t = useTranslate()
  const known = useTranslateKnown()
  const crear = useCrearSerie()
  const { register, handleSubmit, formState: { errors } } = useForm<z.input<typeof serieNuevaSchema>, unknown, SerieNueva>({
    defaultValues: { codigo: '', nombre: '', fuente: '' },
    resolver: zodResolver(serieNuevaSchema),
  })
  const control = (campo: keyof SerieNueva) => ({
    id: `serie-${campo}`,
    'aria-invalid': Boolean(errors[campo]),
    'aria-describedby': errors[campo] ? `serie-${campo}-error` : undefined,
    ...register(campo),
  })
  const selector = (campo: 'unidad' | 'periodicidad') => (
    <select {...control(campo)} className={SELECT}>
      <option value="">{t('Selecciona')}</option>
      {campo === 'unidad'
        ? UNIDADES_SERIE.map((u) => <option key={u} value={u}>{t(ETIQUETA_UNIDAD[u])}</option>)
        : PERIODICIDADES_SERIE.map((p) => <option key={p} value={p}>{t(ETIQUETA_PERIODICIDAD[p])}</option>)}
    </select>
  )

  return (
    <Dialog open onOpenChange={(abrir) => !abrir && !crear.isPending && onCerrar()}>
      <DialogContent aria-describedby={undefined} className="max-h-[90vh] gap-5 overflow-y-auto p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">{t('Nueva serie')}</DialogTitle>
        </DialogHeader>
        <form noValidate aria-busy={crear.isPending} onSubmit={handleSubmit((datos) => crear.mutate(datos, { onSuccess: onCreada }))} className="grid gap-5">
          <fieldset disabled={crear.isPending} className="grid min-w-0 gap-4">
            <Campo id="serie-codigo" etiqueta={t('Código')} error={errors.codigo?.message}>
              <Input {...control('codigo')} maxLength={30} autoComplete="off" className="h-10 uppercase" />
            </Campo>
            <Campo id="serie-nombre" etiqueta={t('Nombre')} error={errors.nombre?.message}>
              <Input {...control('nombre')} maxLength={120} autoComplete="off" className="h-10" />
            </Campo>
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo id="serie-unidad" etiqueta={t('Unidad')} error={errors.unidad?.message}>{selector('unidad')}</Campo>
              <Campo id="serie-periodicidad" etiqueta={t('Periodicidad')} error={errors.periodicidad?.message}>{selector('periodicidad')}</Campo>
            </div>
            <Campo id="serie-fuente" etiqueta={t('Fuente')} error={errors.fuente?.message}>
              <Input {...control('fuente')} maxLength={200} autoComplete="off" className="h-10" />
            </Campo>
          </fieldset>
          {crear.isError && <Aviso tono="error">{mensajeErrorSerie(crear.error, 'crear', known)}</Aviso>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={crear.isPending} onClick={onCerrar}>{t('Cancelar')}</Button>
            <Button type="submit" disabled={crear.isPending}>{crear.isPending ? t('Guardando…') : t('Crear serie')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
