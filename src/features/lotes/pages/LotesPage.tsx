import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useAuthStore } from '@/features/auth'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { Button, ErrorApi, InsigniaEstado, Input, Label } from '@/shared/ui'
import { cargarLote, listarDefiniciones, listarLotes, obtenerLote } from '@/features/lotes/api/lotes.api'
import { Definiciones } from '@/features/lotes/components/Definiciones'
import { DetalleLote } from '@/features/lotes/components/DetalleLote'

/** PAR-I08 · Cargar archivos por lotes y revisar lo aplicado y lo rechazado */
export function LotesPage() {
  const t = useTranslate()
  const idioma = useLanguage()
  const cliente = useQueryClient()
  const esAdmin = useAuthStore((s) => s.user?.roles.includes('ADMIN') ?? false)
  const [definicion, setDefinicion] = useState('')
  const [archivo, setArchivo] = useState<File | null>(null)
  const [totalFilas, setTotalFilas] = useState('')
  const [controles, setControles] = useState<Record<string, string>>({})
  const [seleccionado, setSeleccionado] = useState<number | null>(null)

  const definiciones = useQuery({ queryKey: ['lotes', 'definiciones'], queryFn: listarDefiniciones })
  const lotes = useQuery({ queryKey: ['lotes'], queryFn: listarLotes })
  const detalle = useQuery({ queryKey: ['lotes', seleccionado], queryFn: () => obtenerLote(seleccionado!), enabled: seleccionado !== null })

  const importables = definiciones.data?.filter((d) => d.sentido === 'IMPORTAR') ?? []
  const elegida = importables.find((d) => String(d.idDefinicion) === definicion)

  const cargar = useMutation({
    mutationFn: () => cargarLote(Number(definicion), archivo!, Number(totalFilas), controles),
    onSuccess: (lote) => {
      cliente.setQueryData(['lotes', lote.idLote], lote)
      setSeleccionado(lote.idLote)
    },
    onSettled: () => void cliente.invalidateQueries({ queryKey: ['lotes'], exact: true }),
  })

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (elegida && archivo) cargar.mutate()
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t('Archivos por lotes')}</h1>
        <p className="text-muted-foreground">{t('Carga un archivo, se aplican las filas válidas y las rechazadas se corrigen y reprocesan.')}</p>
      </div>

      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-xl font-semibold text-heading">{t('Cargar archivo')}</h2>
        {definiciones.isError && <ErrorApi error={definiciones.error} reintentar={() => void definiciones.refetch()} />}
        <form onSubmit={enviar} className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor="carga-definicion">{t('Definición')}</Label>
            <select
              id="carga-definicion"
              required
              className="h-10 rounded-lg border border-border bg-field px-3 text-sm"
              value={definicion}
              onChange={(e) => {
                setDefinicion(e.target.value)
                setControles({})
              }}
            >
              <option value="">{t('Seleccione')}</option>
              {importables.map((d) => (
                <option key={d.idDefinicion} value={d.idDefinicion}>{d.nombre} ({d.formato})</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="carga-archivo">{t('Archivo (máximo 2 MB y 1000 filas)')}</Label>
            <Input id="carga-archivo" type="file" required accept=".xlsx,.xml,.json" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="carga-total">{t('Número de filas del archivo')}</Label>
            <Input id="carga-total" type="number" min={1} max={1000} required value={totalFilas} onChange={(e) => setTotalFilas(e.target.value)} />
          </div>
          {elegida?.totalesControl.map((columna) => (
            <div key={columna} className="flex flex-col gap-1">
              <Label htmlFor={`control-${columna}`}>{t('Suma de control de {columna}', { columna })}</Label>
              <Input
                id={`control-${columna}`}
                required
                inputMode="decimal"
                value={controles[columna] ?? ''}
                onChange={(e) => setControles((previo) => ({ ...previo, [columna]: e.target.value }))}
              />
            </div>
          ))}
          <Button type="submit" className="w-fit self-end" disabled={cargar.isPending}>
            {cargar.isPending ? t('Procesando…') : t('Cargar y aplicar')}
          </Button>
        </form>
        {cargar.isError && <ErrorApi error={cargar.error} />}
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-xl font-semibold text-heading">{t('Bandeja de lotes')}</h2>
        {lotes.isError && <ErrorApi error={lotes.error} reintentar={() => void lotes.refetch()} />}
        {lotes.data?.length === 0 && <p className="text-sm text-muted-foreground">{t('No hay lotes todavía.')}</p>}
        {!!lotes.data?.length && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{t('Bandeja de lotes')}</caption>
              <thead>
                <tr className="border-b border-border">
                  {(['Lote', 'Archivo', 'Fecha (hora de Ecuador)', 'Estado', 'Aplicadas', 'Rechazadas', 'Acciones'] as const).map((titulo) => (
                    <th key={titulo} scope="col" className="p-2">{t(titulo)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lotes.data.map((lote) => (
                  <tr key={lote.idLote} className={`border-b border-border ${seleccionado === lote.idLote ? 'bg-muted/50' : ''}`}>
                    <td className="p-2">{lote.idLote}</td>
                    <td className="p-2">{lote.nombreArchivo}</td>
                    <td className="p-2">
                      {new Date(lote.creadoEnUtc.endsWith('Z') ? lote.creadoEnUtc : `${lote.creadoEnUtc}Z`).toLocaleString(
                        idioma === 'en' ? 'en-US' : 'es-EC', { timeZone: 'America/Guayaquil' })}
                    </td>
                    <td className="p-2">
                      <InsigniaEstado tono={lote.estado === 'PROCESADO' ? 'exito' : lote.estado === 'FALLIDO' ? 'peligro' : 'advertencia'}>{lote.estado}</InsigniaEstado>
                    </td>
                    <td className="p-2">{lote.aplicadas}</td>
                    <td className="p-2">{lote.rechazadas}</td>
                    <td className="p-2"><Button variant="outline" onClick={() => setSeleccionado(lote.idLote)}>{t('Ver filas')}</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {detalle.isError && <ErrorApi error={detalle.error} />}
      {detalle.data && <DetalleLote key={detalle.data.idLote} lote={detalle.data} />}
      {esAdmin && definiciones.data && <Definiciones definiciones={definiciones.data} />}
    </div>
  )
}
