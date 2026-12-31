import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { apiClient, toApiError } from '@/shared/api'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Cargando } from '@/shared/ui'

const operaciones = z.array(z.object({
  codigo: z.string(),
  nombre: z.string(),
  permitido: z.boolean(),
}))

export function OperacionesCanal({ idCanal, sesion }: { idCanal: number; sesion: readonly [string, string] }) {
  const t = useTranslate()
  const [abierto, setAbierto] = useState(false)
  const consulta = useQuery({
    queryKey: ['catalogos', 'operaciones-por-canal', ...sesion, idCanal],
    enabled: abierto,
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get(`/api/v1/catalogos/canales/${idCanal}/operaciones`, { signal })
      return operaciones.parse(data)
    },
  })
  return (
    <details className="rounded-xl border border-border p-4" onToggle={e => setAbierto(e.currentTarget.open)}>
      <summary className="cursor-pointer font-semibold text-heading">{t('Tipos de transacción por canal')}</summary>
      {abierto && consulta.isPending && <Cargando texto={t('Consultando operaciones del canal…')} />}
      {consulta.isError && <Aviso tono="error" error={consulta.error}>{toApiError(consulta.error).message}</Aviso>}
      {consulta.data?.length === 0 && <p className="mt-3 text-sm">{t('Sin operaciones configuradas para este canal.')}</p>}
      {consulta.data && consulta.data.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b border-border">
              <th scope="col" className="p-2">{t('Tipo de transacción')}</th>
              <th scope="col" className="p-2">{t('Habilitada en el catálogo')}</th>
            </tr></thead>
            <tbody>{consulta.data.map(({ codigo, nombre, permitido }) => (
              <tr key={codigo} className="border-b border-border">
                <td className="p-2">{nombre}<span className="block text-muted-foreground">{codigo}</span></td>
                <td className="p-2">{t(permitido ? 'Sí' : 'No')}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </details>
  )
}
