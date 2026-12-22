import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { asociarComision, invalidarComisiones, type Comision } from '@/features/catalogos/api/comisiones.api'
import { useCanales } from '@/features/catalogos/hooks/useCatalogos'
import { errorAsociacion } from '@/features/catalogos/lib/comisiones'
import { etiquetaTipo, TIPOS_TRANSACCION } from '@/shared/lib/tipos-transaccion'
import { Aviso, Button, ErrorApi, Input, InsigniaEstado } from '@/shared/ui'

/**
 * E7-05 · Tipos de transacción a los que se cobra la comisión, en su canal. Una comisión pertenece a un canal;
 * otro canal es otra comisión. La asociación rige dentro de la vigencia de la comisión.
 */
export function AsociacionesComision({ comision, puedeEditar, hoy }: { comision: Comision; puedeEditar: boolean; hoy: string }) {
  const cliente = useQueryClient()
  const canales = useCanales()
  const [error, setError] = useState<string | null>(null)
  const canal = canales.data.find((c) => c.idCanal === comision.idCanal)
  const puedeAsociar = puedeEditar && comision.estado === 'A'
  const asociar = useMutation({
    mutationFn: asociarComision,
    onSuccess: () => invalidarComisiones(cliente),
  })

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!canal || asociar.isPending) return
    const datos = new FormData(e.currentTarget)
    const entrada = {
      idComision: comision.idComision,
      idCanal: comision.idCanal,
      codigoTipoTransaccion: String(datos.get('tipo') ?? ''),
      vigenciaDesde: String(datos.get('desde') ?? ''),
      vigenciaHasta: String(datos.get('hasta') ?? '') || null,
    }
    const problema = errorAsociacion(entrada, comision, hoy, canal.codigoCanal)
    setError(problema)
    asociar.reset()
    if (!problema) asociar.mutate(entrada)
  }

  return (
    <section className="space-y-3" aria-labelledby={`asociaciones-${comision.idComision}`}>
      <h2 id={`asociaciones-${comision.idComision}`} className="text-lg font-semibold">Tipos de transacción · {canal?.nombreCanal ?? `Canal ${comision.idCanal}`}</h2>
      {comision.asociaciones.length === 0 ? (
        <p className="text-sm text-muted-foreground">La comisión todavía no se cobra en ningún tipo de transacción.</p>
      ) : (
        <ul className="space-y-2">
          {comision.asociaciones.map((a) => (
            <li key={a.idComisionTipoTransaccion} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
              <span className="font-medium">{etiquetaTipo(a.codigoTipoTransaccion)}</span>
              <span className="text-sm text-muted-foreground">Desde {a.vigenciaDesde}{a.vigenciaHasta ? ` hasta ${a.vigenciaHasta}` : ''}</span>
              <InsigniaEstado tono={a.estado === 'A' ? 'exito' : 'neutro'}>{a.estado === 'A' ? 'Activa' : 'Inactiva'}</InsigniaEstado>
            </li>
          ))}
        </ul>
      )}
      {puedeAsociar && canales.isError && <ErrorApi error={canales.error} reintentar={() => void canales.refetch()} />}
      {puedeAsociar && canales.isSuccess && !canal && <Aviso tono="error">El canal de la comisión no está disponible en el catálogo.</Aviso>}
      {puedeAsociar && canal && (
        <form className="grid gap-3 sm:grid-cols-4 sm:items-end" onSubmit={enviar} aria-label="Asociar a un tipo de transacción">
          <label className="block text-sm sm:col-span-2">Tipo de transacción
            <select name="tipo" defaultValue="" className="block w-full rounded-lg border border-border bg-field p-2">
              <option value="">Selecciona</option>
              {TIPOS_TRANSACCION.map((t) => <option key={t} value={t}>{etiquetaTipo(t)}</option>)}
            </select>
          </label>
          <label className="block text-sm">Desde<Input name="desde" type="date" min={hoy} defaultValue={comision.vigenciaDesde > hoy ? comision.vigenciaDesde : hoy} /></label>
          <label className="block text-sm">Hasta (opcional)<Input name="hasta" type="date" min={hoy} defaultValue={comision.vigenciaHasta ?? ''} /></label>
          <Button type="submit" variant="outline" className="w-fit" disabled={asociar.isPending}>{asociar.isPending ? 'Asociando…' : 'Asociar'}</Button>
        </form>
      )}
      {error && <Aviso tono="error">{error}</Aviso>}
      {asociar.isError && <ErrorApi error={asociar.error} />}
      {asociar.isSuccess && <Aviso>Asociación registrada.</Aviso>}
    </section>
  )
}
