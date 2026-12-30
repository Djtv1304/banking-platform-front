import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { obtenerContextoAgencias } from '@/features/auth'
import { excepcionSchema, solicitarExcepcion, type Excepcion } from '@/features/usuarios/api/excepcionMfa'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, ErrorApi, Input, Textarea } from '@/shared/ui'

export function ResumenExcepcion({ datos }: { datos: Excepcion }) {
  const t = useTranslate()
  return <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
    <h2 className="font-semibold">{t('Excepción temporal de hardware')}</h2>
    <dl className="space-y-2 [overflow-wrap:anywhere]">
      <dt>{t('Duración solicitada desde la ejecución (horas)')}</dt><dd>{datos.horas}</dd>
      <dt>{t('Motivo')}</dt><dd className="whitespace-pre-wrap">{datos.motivo}</dd>
      <dt>{t('Controles compensatorios')}</dt><dd className="whitespace-pre-wrap">{datos.controles}</dd>
    </dl>
    <Aviso>{t('La excepción mantiene el segundo factor. La vigencia efectiva todavía no se puede consultar.')}</Aviso>
  </section>
}

export function ExcepcionMfa({ id }: { id: number }) {
  const t = useTranslate()
  const cache = useQueryClient()
  const contexto = useQuery({
    queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal), retry: false,
  })
  const [horas, cambiar] = useState('')
  const [motivo, justificar] = useState('')
  const [controles, definir] = useState('')
  const datos = excepcionSchema.safeParse({ horas: Number(horas), motivo, controles })
  const envio = useMutation({
    mutationFn: (valor: Excepcion) => solicitarExcepcion(id, valor), retry: false, gcTime: 0,
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ['aprobaciones'] }) },
    onError: () => {
      void cache.invalidateQueries({ queryKey: ['usuarios'] })
      void cache.invalidateQueries({ queryKey: ['auth', 'agencias'] })
    },
  })
  if (contexto.isError) return <ErrorApi error={contexto.error} />
  if (!contexto.data?.alcanceGlobal) return null
  if (envio.isSuccess) return <Link className="text-link underline" to={'/aprobaciones/' + envio.data.idSolicitud}>
    {t('Ver solicitud')} #{envio.data.idSolicitud}
  </Link>
  return <details className="rounded-2xl border border-border p-4">
    <summary className="cursor-pointer font-semibold">{t('Excepción temporal de hardware')}</summary>
    <form className="mt-3 grid gap-3" onSubmit={e => {
      e.preventDefault()
      if (envio.isIdle && datos.success && !contexto.isFetching) envio.mutate(datos.data)
    }}>
      <Aviso>{t('La excepción mantiene el segundo factor. La vigencia efectiva todavía no se puede consultar.')}</Aviso>
      <label>{t('Duración desde la ejecución (1 a 24 horas)')}
        <Input type="number" min={1} max={24} required value={horas} onChange={e => cambiar(e.target.value)} /></label>
      <label>{t('Motivo (10 a 300 caracteres)')}
        <Input required maxLength={300} value={motivo} onChange={e => justificar(e.target.value)} /></label>
      <label>{t('Controles compensatorios (20 a 500 caracteres)')}
        <Textarea required maxLength={500}
          value={controles} onChange={e => definir(e.target.value)} /></label>
      {envio.isError && <ErrorApi error={envio.error} mensaje={t('Consulta Aprobaciones antes de repetir la solicitud.')} />}
      <Button type="submit" disabled={!datos.success || !envio.isIdle || contexto.isFetching}>{t('Solicitar aprobación')}</Button>
    </form>
  </details>
}
