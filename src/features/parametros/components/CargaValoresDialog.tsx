import { useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowRight } from 'lucide-react'

import type { ResultadoCarga, Serie } from '@/features/parametros/api/series.contract'
import { Campo } from '@/features/parametros/components/Campo'
import { usePresentacionSerie } from '@/features/parametros/hooks/usePresentacionSerie'
import { useCargarValores, useValoresVigentes } from '@/features/parametros/hooks/useSeries'
import { leerValores, mensajeErrorSerie, reemplazos, VALOR_YA_REGISTRADO, type ErrorLinea, type Reemplazo } from '@/features/parametros/lib/series'
import { toApiError } from '@/shared/api'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, ErrorApi, Textarea } from '@/shared/ui'

/** Filas que se listan en un aviso antes de resumir el resto */
const MAX_LISTADOS = 8

interface Props {
  serie: Serie
  hoy: string
  onCerrar: () => void
  onCargada: (resultado: ResultadoCarga) => void
}

/**
 * PAR-I03 · Carga de uno o varios valores, escritos o pegados desde una hoja de cálculo. Muestra cómo se leyó cada
 * línea antes de enviarla. Si una fecha ya tiene otro valor, enseña el cambio y pide confirmarlo.
 */
export function CargaValoresDialog({ serie, hoy, onCerrar, onCargada }: Props) {
  const t = useTranslate()
  const known = useTranslateKnown()
  const ver = usePresentacionSerie()
  const area = useRef<HTMLTextAreaElement>(null)
  const [texto, setTexto] = useState('')
  const [revisado, setRevisado] = useState(false)
  const { valores, errores } = useMemo(() => leerValores(texto, serie.unidad, hoy), [texto, serie.unidad, hoy])
  const cargar = useCargarValores(serie.codigo)
  const conflicto = cargar.isError && toApiError(cargar.error).code === VALOR_YA_REGISTRADO
  const vigentes = useValoresVigentes(serie.codigo, valores, conflicto)
  const comparando = conflicto && vigentes.isFetching
  const hayErrores = revisado && errores.length > 0

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (cargar.isPending || comparando) return
    setRevisado(true)
    if (errores.length > 0) {
      area.current?.focus()
      return
    }
    cargar.mutate({ valores, corregir: conflicto }, { onSuccess: onCargada })
  }

  return (
    <Dialog open onOpenChange={(abrir) => !abrir && !cargar.isPending && onCerrar()}>
      <DialogContent className="max-h-[90vh] gap-5 overflow-y-auto p-6 sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">{t('Cargar valores')}</DialogTitle>
          <DialogDescription>{serie.nombre}</DialogDescription>
        </DialogHeader>
        <form noValidate aria-busy={cargar.isPending} onSubmit={enviar} className="grid gap-5">
          <Campo id="serie-valores" etiqueta={t('Una fecha y un valor por línea')} ayuda={t('Puedes pegarlos desde una hoja de cálculo. Ejemplo: 31/01/2026 10,25')}>
            <Textarea
              id="serie-valores"
              ref={area}
              rows={7}
              value={texto}
              disabled={cargar.isPending}
              spellCheck={false}
              className="bg-field font-mono text-sm dark:bg-field"
              aria-invalid={hayErrores}
              aria-describedby={hayErrores ? 'serie-valores-ayuda serie-valores-errores' : 'serie-valores-ayuda'}
              onChange={(e) => {
                setTexto(e.target.value)
                setRevisado(false)
                // Otra carga: la confirmación anterior ya no vale
                if (!cargar.isIdle) cargar.reset()
              }}
            />
          </Campo>
          {hayErrores && <ErroresCarga errores={errores} />}
          {valores.length > 0 && !conflicto && (
            <div className="max-h-56 overflow-y-auto rounded-xl border border-border" tabIndex={0} role="region" aria-label={t('Vista previa')}>
              <table className="w-full text-left text-sm tabular-nums">
                <caption className="sr-only">{t('Vista previa')}</caption>
                <thead className="sticky top-0 border-b border-border bg-card text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">{t('Fecha')}</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">{t('Valor')}</th>
                  </tr>
                </thead>
                <tbody>
                  {valores.map((v) => (
                    <tr key={v.fecha} className="border-b border-border/60 last:border-0">
                      <td className="px-3 py-2">{ver.fecha(v.fecha)}</td>
                      <td className="px-3 py-2 text-right">{ver.valor(Number(v.valor), serie.unidad)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {cargar.isError && !conflicto && <ErrorApi error={cargar.error} mensaje={mensajeErrorSerie(cargar.error, 'cargar', known)} />}
          {conflicto && !comparando && (
            <ConfirmarReemplazo cambios={vigentes.data ? reemplazos(valores, vigentes.data) : []} serie={serie} />
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={cargar.isPending} onClick={onCerrar}>{t('Cancelar')}</Button>
            <Button type="submit" disabled={cargar.isPending || comparando}>
              {cargar.isPending || comparando ? t('Guardando…') : conflicto ? t('Reemplazar valores') : t('Cargar valores')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ErroresCarga({ errores }: { errores: readonly ErrorLinea[] }) {
  const t = useTranslate()
  return (
    <div id="serie-valores-errores">
      <Aviso tono="error">
        <ul className="grid gap-1">
          {errores.slice(0, MAX_LISTADOS).map(({ linea, mensaje }) => (
            <li key={linea ?? 'carga'}>{linea ? t('Línea {linea}: {error}', { linea, error: t(mensaje) }) : t(mensaje)}</li>
          ))}
        </ul>
        <Resto cantidad={errores.length - MAX_LISTADOS} />
      </Aviso>
    </div>
  )
}

function ConfirmarReemplazo({ cambios, serie }: { cambios: readonly Reemplazo[]; serie: Serie }) {
  const t = useTranslate()
  const ver = usePresentacionSerie()
  return (
    <Aviso tono="error">
      <p className="font-semibold">{t('Hay fechas que ya tienen otro valor.')}</p>
      {cambios.length > 0 && (
        <ul className="grid gap-1 tabular-nums">
          {cambios.slice(0, MAX_LISTADOS).map((c) => (
            <li key={c.fecha} className="flex flex-wrap items-center gap-1.5">
              {ver.fecha(c.fecha)}: {ver.valor(c.antes, serie.unidad)}
              <ArrowRight aria-hidden className="size-3.5" />
              <span className="sr-only">{t('cambia a')}</span>
              {ver.valor(c.despues, serie.unidad)}
            </li>
          ))}
        </ul>
      )}
      <Resto cantidad={cambios.length - MAX_LISTADOS} />
      <p>{t('Si los reemplazas, los anteriores quedan en el historial.')}</p>
    </Aviso>
  )
}

function Resto({ cantidad }: { cantidad: number }) {
  const t = useTranslate()
  return cantidad > 0 ? <p>{t('Y {cantidad} más.', { cantidad })}</p> : null
}
