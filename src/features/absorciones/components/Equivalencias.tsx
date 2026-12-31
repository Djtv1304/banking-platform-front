import { useState, type FormEvent } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'

import { useTranslate } from '@/shared/i18n/use-translate'
import { Button, ErrorApi, Input } from '@/shared/ui'
import { guardarEquivalencias, listarEquivalencias } from '@/features/absorciones/api/absorciones.api'
import type { Equivalencia, Simulacion } from '@/features/absorciones/api/absorciones.contract'

const CATALOGOS = { SUBPRODUCTO: 'Subproducto', CUENTA_CONTABLE: 'Cuenta contable' } as const

/** Código de la entidad absorbida → código propio. Faltan los que señale la simulación */
export function Equivalencias({ id, faltan, alGuardar }: { id: number; faltan: Simulacion['sinEquivalencia']; alGuardar: () => void }) {
  const t = useTranslate()
  const [destinos, setDestinos] = useState<Record<string, string>>({})
  const guardadas = useQuery({ queryKey: ['absorciones', id, 'equivalencias'], queryFn: () => listarEquivalencias(id) })

  const filas: Equivalencia[] = [
    ...faltan.map((f) => ({ catalogo: f.catalogo, codigoOrigen: f.codigo, codigoDestino: '' })),
    ...(guardadas.data ?? []),
  ]
  const clave = (e: Equivalencia) => `${e.catalogo}:${e.codigoOrigen}`
  const cambiadas = filas
    .map((e) => ({ ...e, codigoDestino: (destinos[clave(e)] ?? e.codigoDestino).trim() }))
    .filter((e) => e.codigoDestino && destinos[clave(e)] !== undefined)

  const guardar = useMutation({
    mutationFn: () => guardarEquivalencias(id, cambiadas),
    onSuccess: () => {
      setDestinos({})
      void guardadas.refetch()
      alGuardar()
    },
  })

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (cambiadas.length) guardar.mutate()
  }

  if (!filas.length) return <p className="text-sm text-muted-foreground">{t('Carga los archivos y simula: aquí aparecen los códigos por equiparar.')}</p>

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{t('Equivalencias de catálogos')}</caption>
        <thead>
          <tr className="border-b border-border">
            {(['Catálogo', 'Código de origen', 'Código propio'] as const).map((titulo) => (
              <th key={titulo} scope="col" className="p-2">{t(titulo)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((e) => (
            <tr key={clave(e)} className="border-b border-border">
              <td className="p-2">{t(CATALOGOS[e.catalogo])}</td>
              <td className="p-2">{e.codigoOrigen}</td>
              <td className="p-2">
                <Input
                  className="w-48"
                  maxLength={60}
                  aria-label={t('Código propio para {codigo}', { codigo: e.codigoOrigen })}
                  value={destinos[clave(e)] ?? e.codigoDestino}
                  onChange={(ev) => setDestinos((previo) => ({ ...previo, [clave(e)]: ev.target.value }))}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {guardar.isError && <ErrorApi error={guardar.error} />}
      <Button type="submit" className="w-fit" disabled={!cambiadas.length || guardar.isPending}>{t('Guardar equivalencias')}</Button>
    </form>
  )
}
