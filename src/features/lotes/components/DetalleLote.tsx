import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Download, RotateCw } from 'lucide-react'

import { useTranslate } from '@/shared/i18n/use-translate'
import { descargarCsv } from '@/shared/lib'
import { Button, ErrorApi, InsigniaEstado, Input } from '@/shared/ui'
import { reprocesarLote } from '@/features/lotes/api/lotes.api'
import type { LoteDetalle } from '@/features/lotes/api/lotes.contract'
import { csvRechazadas } from '@/features/lotes/lib/lotes'

const TONO = { APLICADA: 'exito', RECHAZADA: 'peligro', PENDIENTE: 'advertencia' } as const

/** Filas de un lote; las rechazadas se corrigen aquí y solo ellas se reprocesan */
export function DetalleLote({ lote }: { lote: LoteDetalle }) {
  const t = useTranslate()
  const cliente = useQueryClient()
  const [cambios, setCambios] = useState<Record<number, Record<string, string>>>({})

  const reprocesar = useMutation({
    mutationFn: () =>
      reprocesarLote(
        lote.idLote,
        Object.entries(cambios).map(([numero, datos]) => ({
          numeroFila: Number(numero),
          datos: { ...lote.filas.find((f) => f.numeroFila === Number(numero))?.datos, ...datos },
        })),
      ),
    onSuccess: (nuevo) => {
      setCambios({})
      cliente.setQueryData(['lotes', lote.idLote], nuevo)
    },
    onSettled: () => void cliente.invalidateQueries({ queryKey: ['lotes'] }),
  })

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
      <h2 className="text-xl font-semibold text-heading">
        {t('Lote {id}: {aplicadas} aplicadas, {rechazadas} rechazadas de {total}', {
          id: lote.idLote, aplicadas: lote.aplicadas, rechazadas: lote.rechazadas, total: lote.totalFilas,
        })}
      </h2>
      {lote.rechazadas > 0 && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => reprocesar.mutate()} disabled={reprocesar.isPending}>
            <RotateCw /> {Object.keys(cambios).length ? t('Reprocesar las corregidas') : t('Reintentar las rechazadas')}
          </Button>
          <Button variant="outline" onClick={() => descargarCsv(`rechazadas-lote-${lote.idLote}`, csvRechazadas(lote.filas))}>
            <Download /> {t('Descargar rechazadas')}
          </Button>
        </div>
      )}
      {reprocesar.isError && <ErrorApi error={reprocesar.error} />}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{t('Filas del lote')}</caption>
          <thead>
            <tr className="border-b border-border">
              {(['Fila', 'Estado', 'Datos', 'Motivo o referencia'] as const).map((titulo) => (
                <th key={titulo} scope="col" className="p-2">{t(titulo)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lote.filas.map((fila) => (
              <tr key={fila.numeroFila} className="border-b border-border align-top">
                <td className="p-2">{fila.numeroFila}</td>
                <td className="p-2"><InsigniaEstado tono={TONO[fila.estado]}>{fila.estado}</InsigniaEstado></td>
                <td className="p-2">
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(fila.datos).map(([columna, valor]) =>
                      fila.estado === 'RECHAZADA' ? (
                        <label key={columna} className="flex flex-col text-xs text-muted-foreground">
                          {columna}
                          <Input
                            className="w-40"
                            aria-label={t('{columna}, fila {fila}', { columna, fila: fila.numeroFila })}
                            value={cambios[fila.numeroFila]?.[columna] ?? String(valor ?? '')}
                            onChange={(e) =>
                              setCambios((previo) => ({ ...previo, [fila.numeroFila]: { ...previo[fila.numeroFila], [columna]: e.target.value } }))
                            }
                          />
                        </label>
                      ) : (
                        <span key={columna} className="text-xs">{columna}: <strong>{String(valor ?? '')}</strong></span>
                      ),
                    )}
                  </div>
                </td>
                <td className="p-2">{fila.motivo ?? fila.referencia}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
