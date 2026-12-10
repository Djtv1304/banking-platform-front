import { etiquetaValor } from '@/features/boveda'
import type { PiezaDotacion } from '@/features/caja/api/caja.contract'
import { MAXIMO_SERIES } from '@/features/caja/lib/deposito'
import { Aviso, Label, Textarea } from '@/shared/ui'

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
