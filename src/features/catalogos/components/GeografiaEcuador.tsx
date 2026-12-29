import { useQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'

import { getCantones, getParroquias } from '@/features/catalogos/api/catalogos.api'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Cargando } from '@/shared/ui'

export function GeografiaEcuador() {
  const t = useTranslate()
  const idCanton = useId()
  const [seleccion, setSeleccion] = useState('')
  const cantones = useQuery({ queryKey: ['catalogos', 'cantones'], queryFn: getCantones })
  const canton = cantones.data?.find((fila) => fila.codigo === seleccion)
  const parroquias = useQuery({
    queryKey: ['catalogos', 'parroquias', canton?.codigo, canton?.vigenciaDesde],
    queryFn: () => getParroquias(seleccion),
    enabled: !!canton,
  })
  if (cantones.isPending) return <Cargando texto={t('Cargando cantones…')} />
  if (cantones.isError) return <Aviso tono="error">{t('No se pudieron cargar los cantones.')}</Aviso>
  if (!cantones.data.length) return <Aviso>{t('No hay cantones vigentes publicados.')}</Aviso>

  return (
    <section className="grid gap-4 rounded-xl border bg-card p-4">
      <label className="font-semibold text-heading" htmlFor={idCanton}>{t('Cantón')}</label>
      <select
        id={idCanton}
        value={canton?.codigo ?? ''}
        onChange={(evento) => setSeleccion(evento.target.value)}
        className="w-full rounded-lg border bg-field px-3 py-2 text-sm text-heading"
      >
        <option value="">{t('Selecciona un cantón')}</option>
        {cantones.data.map((fila) => (
          <option key={fila.codigo} value={fila.codigo}>{fila.codigo} · {fila.nombre}</option>
        ))}
      </select>
      {canton && (
        <>
          <h2 className="text-sm font-medium text-heading">{t('Parroquias vigentes')}</h2>
          {parroquias.isPending ? <Cargando texto={t('Cargando parroquias…')} />
            : parroquias.isError ? <Aviso tono="error">{t('No se pudieron cargar las parroquias.')}</Aviso>
              : parroquias.data.length === 0 ? <Aviso>{t('No hay parroquias vigentes para el cantón.')}</Aviso>
                : <ul className="divide-y divide-border text-sm text-foreground">
                  {parroquias.data.map((fila) => (
                    <li key={fila.codigo} className="py-2">{fila.codigo} · {fila.nombre}</li>
                  ))}
                </ul>}
        </>
      )}
    </section>
  )
}
