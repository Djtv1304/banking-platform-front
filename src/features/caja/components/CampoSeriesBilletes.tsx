import { etiquetaValor } from '@/features/boveda'
import type { PiezaDotacion } from '@/features/caja/api/caja.contract'
import { MAXIMO_SERIES } from '@/features/caja/api/deposito.contract'
import type { revisarSeries } from '@/features/caja/lib/deposito'
import { useDenominaciones } from '@/features/catalogos'
import { Aviso, Label, Textarea } from '@/shared/ui'

/**
 * CAJ-10 · Una serie por cada billete que la política exige, antes de confirmar el ingreso de efectivo.
 * Las denominaciones vienen del backend (`denominacionesConSerie`): ninguna está fijada aquí.
 */
export function SeccionSeries({
  id, revision, deshabilitado, marcadas, alCambiar,
}: {
  id: string
  revision: ReturnType<typeof revisarSeries>
  deshabilitado: boolean
  /** Denominaciones cuyas series rechazó el backend */
  marcadas?: ReadonlySet<number>
  alCambiar: (idDenominacion: number, texto: string) => void
}) {
  const { data: catalogo } = useDenominaciones()
  if (revision.requeridas.length === 0) return null
  return (
    <fieldset className="grid gap-3 rounded-lg border p-4">
      <legend className="font-semibold">Series de billetes</legend>
      <p id={`${id}-ayuda`} className="text-sm text-muted-foreground">Separa las series con espacios o saltos de línea.</p>
      {revision.requeridas.map(({ pieza, texto, series }) => <CampoSeriesBilletes
        key={pieza.idDenominacion}
        id={`${id}-${pieza.idDenominacion}`}
        pieza={pieza}
        valor={catalogo?.find(({ idDenominacion }) => idDenominacion === pieza.idDenominacion)?.valor}
        texto={texto}
        error={(texto.trim().length > 0 && series === null) || !!marcadas?.has(pieza.idDenominacion)}
        ayuda={`${id}-ayuda`}
        deshabilitado={deshabilitado}
        alCambiar={(entrada) => alCambiar(pieza.idDenominacion, entrada)}
      />)}
      {revision.repetidas && <p role="alert">Una misma serie no puede aparecer en distintas denominaciones.</p>}
    </fieldset>
  )
}

export function CampoSeriesBilletes({
  id, pieza, valor, texto, error, ayuda, deshabilitado, alCambiar,
}: {
  id: string
  pieza: PiezaDotacion
  valor: number | undefined
  texto: string
  error: boolean
  ayuda: string
  deshabilitado: boolean
  alCambiar: (texto: string) => void
}) {
  const etiqueta = valor === undefined ? `Denominación ${pieza.idDenominacion}` : etiquetaValor(valor)

  if (pieza.cantidad > MAXIMO_SERIES) {
    return <Aviso tono="error">La denominación {etiqueta} requiere {pieza.cantidad} series. Caja admite hasta {MAXIMO_SERIES} por denominación.</Aviso>
  }

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{etiqueta} · {pieza.cantidad} {pieza.cantidad === 1 ? 'serie' : 'series'}</Label>
      <Textarea
        id={id}
        value={texto}
        onChange={(evento) => alCambiar(evento.target.value)}
        rows={Math.min(5, Math.max(2, pieza.cantidad))}
        aria-describedby={error ? `${id}-error ${ayuda}` : ayuda}
        aria-invalid={error}
        disabled={deshabilitado}
        spellCheck={false}
      />
      {error && <p id={`${id}-error`} className="text-sm text-destructive">
        Ingresa {pieza.cantidad} series distintas de hasta 20 letras o números cada una.
      </p>}
    </div>
  )
}
