import { PerfilesMfa } from '@/features/parametros/components/PerfilesMfa'
import { mfaDisponible } from '@/features/usuarios/api/excepcionMfa'
import { useState } from 'react'
import { obtenerSolicitud } from '@/features/aprobaciones/api/aprobaciones.api'
import { skipToken, useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarClock, Check, ChevronRight, Clock3, LockKeyhole, RefreshCw, Send, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router'
import { useAuthStore } from '@/features/auth'
import { consultarParametro } from '@/features/parametros/api/parametros.api'
import type { Parametro } from '@/features/parametros/api/parametros.contract'
import { controles, leerPolitica, primeraFecha, propuesta, solicitarPolitica, type Control } from '@/features/parametros/api/politicas'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, ErrorApi, Input } from '@/shared/ui'

const grupos = [
  { titulo: 'Intentos y bloqueo', icono: LockKeyhole, items: controles.slice(0, 2) },
  { titulo: 'Vigencia de cuentas', icono: CalendarClock, items: controles.slice(2, 3) },
  { titulo: 'Duración de sesiones', icono: Clock3, items: controles.slice(3) },
] as const

export function PoliticasAcceso() {
  const t = useTranslate()
  const actor = useAuthStore(s => s.user)
  const enviando = useIsMutating({ mutationKey: ['politica-personal'] }) > 0
  const [activo, seleccionar] = useState<Control>(controles[0])
  const cache = useQueryClient()
  const alcance = [actor?.idOrganizacion, actor?.idUsuario, actor?.idAgencia]
  const clavePendientes = ['politicas-pendientes', actor?.idOrganizacion, actor?.idUsuario] as const
  const { data: pendientes } = useQuery<Record<string, number>>({
    queryKey: clavePendientes, queryFn: skipToken, initialData: {}, gcTime: Infinity,
  })
  const solicitud = pendientes?.[activo.clave]
  const seguimiento = useQuery({
    queryKey: ['aprobaciones', ...alcance, 'politica', solicitud],
    queryFn: solicitud ? () => obtenerSolicitud(solicitud) : skipToken,
    retry: false, refetchInterval: query => ['Pendiente', 'Aprobada'].includes(query.state.data?.estado ?? '') ? 30000 : false,
  })
  const estado = seguimiento.data?.estado
  const resuelta = estado && estado !== 'Pendiente' && estado !== 'Aprobada'
  const politica = useQuery({
    queryKey: ['usuarios', 'politica', ...alcance], queryFn: ({ signal }) => leerPolitica(signal),
    retry: false, refetchInterval: 60000,
  })
  const detalle = useQuery({
    queryKey: ['parametros', 'politica', ...alcance, activo.clave],
    queryFn: ({ signal }) => consultarParametro(activo.clave, null, signal),
    enabled: politica.isSuccess, retry: false, refetchInterval: 60000,
  })
  const p = detalle.data
  const error = politica.isError || detalle.isError || (p && p.clave !== activo.clave)
  const actualizar = () => {
    if (solicitud) void seguimiento.refetch()
    void politica.refetch()
    if (politica.isSuccess) void detalle.refetch()
  }
  return <section className="space-y-5" aria-label={t('Políticas de acceso')}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-bold text-heading"><ShieldCheck className="text-link" aria-hidden />{t('Política vigente')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('Se aplica al personal de toda la entidad.')}</p>
      </div>
      <Button variant="outline" disabled={politica.isFetching || detalle.isFetching} onClick={actualizar}><RefreshCw aria-hidden />{t('Actualizar')}</Button>
    </div>
    {error && <ErrorApi error={politica.error ?? detalle.error} mensaje={t('No pudimos consultar la política. Actualiza para volver a intentarlo.')} /> }
    {politica.isPending && <Cargando texto={t('Cargando parámetros...')} />}
    {politica.isSuccess && <div className="grid items-start gap-5 lg:grid-cols-[1.1fr_1fr]">
      <div className="space-y-5 rounded-3xl border border-border bg-card p-4 sm:p-6">
        {grupos.map(({ titulo, icono: Icono, items }) => <div key={titulo}>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-heading"><Icono size={17} aria-hidden className="text-link" />{t(titulo)}</h3>
          {items.map(c => <button key={c.clave} type="button" disabled={enviando} aria-pressed={activo === c}
            onClick={() => seleccionar(c)}
            className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-transparent px-3 py-2 text-left text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary/40 aria-pressed:bg-primary/10">
            <span className="flex-1">{t(c.nombre)}</span>
            <strong className="text-heading">{politica.data[c.campo]} {c.campo !== 'intentos' && t(c.unidad)}</strong>
            <ChevronRight size={16} aria-hidden />
          </button>)}
        </div>)}
      </div>
      {!error && (p ? <Editor key={activo.clave} control={activo} parametro={p} actual={politica.data[activo.campo]}
        pendiente={resuelta ? undefined : solicitud} aprobada={estado === 'Aprobada'}
        guardado={id => cache.setQueryData<Record<string, number>>(clavePendientes, prev => ({ ...prev, [activo.clave]: id }))} />
        : <Cargando texto={t('Cargando parámetro…')} />)}
    </div>}
    <section className="space-y-2 rounded-2xl border border-border bg-card p-5">
      <h3 className="font-semibold">{t('Factores admitidos por perfil')}</h3>
      {mfaDisponible ? <PerfilesMfa /> : <Aviso>{t('La consulta y edición de factores por perfil aún no están disponibles.')}</Aviso>}
    </section>
  </section>
}

function Editor({ control, parametro, actual, pendiente, aprobada, guardado }: {
  control: Control; parametro: Parametro; actual: number; pendiente?: number; aprobada: boolean; guardado: (id: number) => void
}) {
  const t = useTranslate()
  const language = useLanguage()
  const cache = useQueryClient()
  const minima = primeraFecha(parametro)
  const [fecha, cambiarFecha] = useState(minima)
  const [valor, cambiarValor] = useState(String(actual))
  const enviar = useMutation({
    mutationKey: ['politica-personal'],
    mutationFn: () => solicitarPolitica(parametro, valor, fecha), retry: false,
    onSuccess: id => {
      guardado(id)
      void cache.invalidateQueries({ queryKey: ['aprobaciones'] })
    },
    onError: () => cache.invalidateQueries({ queryKey: ['parametros', 'politica'] }),
  })
  const formato = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString(language === 'es' ? 'es-EC' : 'en-US', { timeZone: 'America/Guayaquil' })
  const valido = propuesta(control, valor, fecha, minima).success
  const editable = parametro.puedeEditar && parametro.estado === 'A' && parametro.agenciaConsultada === null
  const proximo = parametro.proximoValor
  const sinCambio = parametro.valorActual !== null && !proximo && Number(valor) === actual
  const error = toApiError(enviar.error)
  return <div className="min-w-0 space-y-4 rounded-3xl border border-border bg-card p-5 sm:p-7">
    <div aria-live="polite">
      <h3 className="text-xl font-semibold text-heading">{t(control.nombre)}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{t('Valor vigente')} · {actual} {t(control.unidad)}</p>
      {proximo && <p className="mt-2 text-sm text-link">{t('Programado para el {fecha}: {valor}', { fecha: formato(proximo.vigenciaDesde), valor: proximo.valor })}</p>}
    </div>
    {pendiente ? <div role="status" className="space-y-2 rounded-xl bg-primary/10 p-4 text-sm">
      <p className="flex items-center gap-2 font-semibold"><Check aria-hidden size={18} />{aprobada ? t('Aprobada') : t('Solicitud pendiente de aprobación independiente.')}</p>
      <Link className="text-link underline" to={'/aprobaciones/' + pendiente}>{t('Ver solicitud')}</Link>
    </div> : !editable ? <Aviso>{t('Solo puedes consultar esta política.')}</Aviso> :
      <form className="space-y-3" onSubmit={e => {
        e.preventDefault()
        if (valido && !enviar.isPending && !sinCambio) enviar.mutate()
      }}>
        <label className="grid gap-2 text-sm font-medium">{t('Nuevo valor')}
          <Input type="number" required min={control.min} max={control.max} step={1} value={valor} disabled={enviar.isPending}
            onChange={e => cambiarValor(e.target.value)} aria-invalid={!propuesta(control, valor, minima, minima).success} aria-describedby="limite-politica" />
        </label>
        <p id="limite-politica" className="-mt-1 text-xs text-muted-foreground">{t('De {min} a {max}', { min: control.min, max: control.max })} {t(control.unidad)}{control.campo === 'intentos' && t(' · Predeterminado: 3')}</p>
        <label className="grid min-w-0 gap-2 text-sm font-medium">{t('Vigencia desde')}
          <Input type="date" required min={minima} value={fecha} disabled={enviar.isPending} onChange={e => cambiarFecha(e.target.value)} />
        </label>
        {fecha < minima && <p role="alert">{t('Elige una fecha a partir del {fecha}.', { fecha: formato(minima) })}</p>}
        <p className="text-sm text-muted-foreground">{t('Otra persona debe aprobar el cambio. El valor vigente se conserva hasta la fecha aprobada.')}</p>
        {enviar.isError && <ErrorApi error={enviar.error} mensaje={error.status === 403 ? t('No tienes autorización para esta operación.') :
          error.status === 422 || error.status === 409 ? t('Revisa el valor y la fecha de vigencia antes de volver a enviar.') : t('Consulta Aprobaciones antes de repetir la solicitud.')} /> }
        <Button className="min-h-11 w-full" disabled={enviar.isPending || !valido || sinCambio} type="submit"><Send aria-hidden />{t('Solicitar aprobación')}</Button>
      </form>}
  </div>
}
