import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { obtenerContextoAgencias } from '@/features/auth'
import { consultarExcepcion, excepcionSchema, solicitarExcepcion, type Excepcion } from '@/features/usuarios/api/excepcionMfa'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, ErrorApi, Input, Textarea } from '@/shared/ui'

export function ResumenExcepcion({ datos }: { datos: Excepcion }) {
  const t = useTranslate()
  return <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
    <h2 className="font-semibold">{t('Excepción temporal para usar contraseña y segundo factor')}</h2>
    <dl className="space-y-2 [overflow-wrap:anywhere]">
      <dt>{t('Duración solicitada (horas)')}</dt><dd>{datos.horas}</dd>
      <dt>{t('Motivo')}</dt><dd className="whitespace-pre-wrap">{datos.motivo}</dd>
      <dt>{t('Medidas de seguridad adicionales')}</dt><dd className="whitespace-pre-wrap">{datos.controles}</dd>
    </dl>
    <Aviso>{t('La excepción permite usar contraseña y segundo factor en lugar de Passkey. El plazo comienza cuando se aplica la excepción aprobada.')}</Aviso>
  </section>
}

export function ExcepcionMfa({ id, solicitar, alcance }: { id: number; solicitar: boolean; alcance: string }) {
  const t = useTranslate()
  const cache = useQueryClient()
  const contexto = useQuery({
    queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal), retry: false,
  })
  const estado = useQuery({
    queryKey: ['usuarios', 'excepcion-mfa', alcance, id], enabled: contexto.isSuccess && contexto.data.alcanceGlobal,
    queryFn: ({ signal }) => consultarExcepcion(id, signal), retry: false, gcTime: 0, refetchInterval: 30000,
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
  if (estado.isError) return <ErrorApi error={estado.error} reintentar={() => void estado.refetch()} />
  if (estado.isPending) return null
  const ultima = estado.data
  return <div className="grid gap-3 text-sm">
    {ultima ? <section className="space-y-2 rounded-xl border border-border p-3">
      <h4 className="font-semibold">{t('Última excepción aplicada')}</h4>
      {ultima.revocadaPorCorte
        ? <Aviso tono="error">{t('Revocada por corte de acceso')}</Aviso>
        : <p>{ultima.dentroDePlazo ? t('Dentro del plazo') : t('Fuera del plazo')}</p>}
      <p className="break-words">{ultima.desdeUtc} – {ultima.hastaUtc}</p>
      <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{t('Medidas de seguridad adicionales')} · {ultima.controles}</p>
      <Link className="text-link underline" to={'/aprobaciones/' + ultima.idSolicitud}>{t('Ver solicitud')} #{ultima.idSolicitud}</Link>
      <Aviso>{t('Aunque la excepción esté vigente, el acceso depende de los permisos del usuario.')}</Aviso>
    </section> : <Aviso>{t('No hay excepciones aplicadas para este usuario.')}</Aviso>}
    {solicitar && (envio.isSuccess ? <Link className="text-link underline" to={'/aprobaciones/' + envio.data.idSolicitud}>
      {t('Ver solicitud')} #{envio.data.idSolicitud}
    </Link> : <details className="rounded-2xl border border-border p-4">
      <summary className="cursor-pointer font-semibold">{t('Excepción temporal para usar contraseña y segundo factor')}</summary>
    <form className="mt-3 grid gap-3" onSubmit={e => {
      e.preventDefault()
      if (envio.isIdle && datos.success && !contexto.isFetching) envio.mutate(datos.data)
    }}>
      <Aviso>{t('La excepción permite usar contraseña y segundo factor en lugar de Passkey. El plazo comienza cuando se aplica la excepción aprobada.')}</Aviso>
      <label>{t('Duración (1 a 24 horas)')}
        <Input type="number" min={1} max={24} required value={horas} onChange={e => cambiar(e.target.value)} /></label>
      <label>{t('Motivo (10 a 300 caracteres)')}
        <Input required maxLength={300} value={motivo} onChange={e => justificar(e.target.value)} /></label>
      <label>{t('Medidas de seguridad adicionales (20 a 500 caracteres)')}
        <Textarea required maxLength={500}
          value={controles} onChange={e => definir(e.target.value)} /></label>
      {envio.isError && <ErrorApi error={envio.error} mensaje={t('Consulta Aprobaciones antes de repetir la solicitud.')} />}
      <Button type="submit" disabled={!datos.success || !envio.isIdle || contexto.isFetching}>{t('Solicitar aprobación')}</Button>
    </form>
  </details>)}
  </div>
}
