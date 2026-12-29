import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type SubmitEvent, useState } from 'react'
import { z } from 'zod'

import { apiClient } from '@/shared/api'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, Cargando, Input } from '@/shared/ui'

const ruta = '/api/v1/parametros/personalizacion/comprobantes/ventanilla'
const diseno = z.object({
  titulo: z.string(),
  pie: z.string().nullable(),
  formato: z.enum(['ESTANDAR', 'COMPACTO']),
})

export function DisenoComprobante({ sesion }: { sesion: readonly [string, string] }) {
  const t = useTranslate()
  const cache = useQueryClient()
  const [abierto, setAbierto] = useState(false)
  const clave = ['personalizacion', ...sesion, 'comprobante-ventanilla'] as const
  const consulta = useQuery({
    queryKey: clave, enabled: abierto, retry: false, gcTime: 0,
    queryFn: async ({ signal }) => diseno.parse((await apiClient.get(ruta, { signal })).data),
  })
  const guardar = useMutation({
    mutationFn: async (valor: z.infer<typeof diseno>) => diseno.parse((await apiClient.put(ruta, valor)).data),
    onSuccess: valor => cache.setQueryData(clave, valor),
  })
  function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (guardar.isPending) return
    const datos = new FormData(evento.currentTarget)
    const valor = diseno.safeParse({
      titulo: String(datos.get('titulo') ?? '').trim(),
      pie: String(datos.get('pie') ?? '').trim() || null,
      formato: datos.get('formato'),
    })
    if (valor.success && valor.data.titulo) guardar.mutate(valor.data)
  }
  return (
    <details className="rounded-lg border border-border p-3 text-sm" onToggle={e => setAbierto(e.currentTarget.open)}>
      <summary className="cursor-pointer font-medium">{t('Diseño del comprobante de ventanilla')}</summary>
      {abierto && consulta.isPending && <Cargando texto={t('Cargando diseño del comprobante…')} />}
      {consulta.data && (
        <form key={JSON.stringify(consulta.data)} onSubmit={enviar} onChange={() => {
          if (guardar.isSuccess || guardar.isError) guardar.reset()
        }} className="mt-3 grid gap-3">
          <label className="grid gap-1">{t('Título del comprobante')}
            <Input name="titulo" defaultValue={consulta.data.titulo} required maxLength={100} />
          </label>
          <label className="grid gap-1">{t('Pie del comprobante')}
            <Input name="pie" defaultValue={consulta.data.pie ?? ''} maxLength={300} />
          </label>
          <label className="grid gap-1">{t('Formato del comprobante')}
            <select name="formato" defaultValue={consulta.data.formato} className="rounded-lg border border-border bg-field px-3 py-2">
              <option value="ESTANDAR">{t('Estándar')}</option>
              <option value="COMPACTO">{t('Compacto')}</option>
            </select>
          </label>
          <Button type="submit" className="w-fit" disabled={guardar.isPending}>{t('Guardar diseño')}</Button>
        </form>
      )}
      {guardar.isSuccess && <Aviso className="mt-3">{t('Diseño del comprobante guardado.')}</Aviso>}
      {(consulta.isError || guardar.isError) && <Aviso tono="error" className="mt-3">{t('No se pudo consultar o guardar el diseño del comprobante.')}</Aviso>}
    </details>
  )
}
