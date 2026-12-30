import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { formatRol, useAuthStore } from '@/features/auth'
import { consultarParametro } from '@/features/parametros/api/parametros.api'
import type { Parametro } from '@/features/parametros/api/parametros.contract'
import { primeraFecha } from '@/features/parametros/api/politicas'
import { claveRoles, perfilesMfa, politicaGlobal, proponerPerfiles, solicitarPerfiles } from '@/features/parametros/api/perfilesMfa'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Button, Cargando, ErrorApi, Input } from '@/shared/ui'

export function PerfilesMfa() {
  const t = useTranslate()
  const actor = useAuthStore(s => s.user)
  const detalle = useQuery({
    queryKey: ['parametros', 'politica', actor?.idOrganizacion, actor?.idUsuario, actor?.idAgencia, claveRoles],
    queryFn: ({ signal }) => consultarParametro(claveRoles, null, signal), retry: false, gcTime: 0,
  })
  if (detalle.isError) return <ErrorApi error={detalle.error} reintentar={() => void detalle.refetch()} />
  if (detalle.isPending) return <Cargando texto={t('Cargando parámetro…')} />
  const vigente = politicaGlobal(detalle.data)
  const base = perfilesMfa(vigente?.valor)
  if (!vigente || !base) return <Aviso>{t('Revisa la política de roles y sus vigencias programadas antes de proponer cambios.')}</Aviso>
  return <Editor key={vigente.idParametroValor} p={detalle.data} base={base} actual={vigente.valor} />
}

function Editor({ p, base, actual }: { p: Parametro; base: NonNullable<ReturnType<typeof perfilesMfa>>; actual: string }) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const cache = useQueryClient()
  const [roles, elegir] = useState(base.seleccion)
  const minimo = primeraFecha(p)
  const [fecha, cambiar] = useState(minimo)
  const envio = useMutation({
    mutationKey: ['politica-personal', claveRoles], retry: false,
    mutationFn: () => solicitarPerfiles(p, roles, fecha),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ['aprobaciones'] }) },
  })
  const editable = p.puedeEditar && p.esSensible && envio.isIdle
  const valido = !!proponerPerfiles(actual, roles) && fecha >= minimo
  const metodo = (excepcion: boolean) => excepcion ? t('Contraseña con MFA') : 'Passkey'
  return <form className="grid min-w-0 gap-4 text-sm" onSubmit={e => {
    e.preventDefault()
    if (editable && valido) envio.mutate()
  }}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
        {base.config.activa ? t('Política de roles activa') : t('Política de roles desactivada')}
      </span>
      <details className="text-muted-foreground">
        <summary className="cursor-pointer text-link">{t('Detalle de la política')}</summary>
        <p className="mt-2">{t('Vigencia desde')} {p.valorActual?.vigenciaDesde}</p>
      </details>
    </div>
    <p className="text-muted-foreground">
      {t('Marca los perfiles que podrán usar contraseña con MFA en AuthKit si cuentan con una excepción individual aprobada.')}
      {!base.config.activa && ' ' + t('Esta propuesta no activará la política.')}
    </p>
    <div className="overflow-hidden rounded-xl border border-border">
      <table className="w-full table-fixed text-left text-xs [overflow-wrap:anywhere] sm:text-sm">
        <caption className="sr-only">{t('Factores admitidos por perfil')}</caption>
        <thead className="bg-muted/50 text-muted-foreground">
          <tr>{(['Perfil de usuario', 'Método vigente', 'Método propuesto'] as const).map(titulo =>
            <th key={titulo} scope="col" className="px-2 py-2 font-medium sm:px-4">{t(titulo)}</th>)}</tr>
        </thead>
        <tbody>{base.perfiles.map(r => {
          const perfil = traducir(formatRol(r))
          const propuesta = roles.includes(r)
          return <tr key={r} className="border-t border-border">
            <th scope="row" className="px-2 py-2 font-medium text-heading sm:px-4">{perfil}</th>
            <td className="px-2 py-2 text-muted-foreground sm:px-4">
              {base.config.activa ? metodo(base.seleccion.includes(r)) : t('Sin aplicar')}
            </td>
            <td className="px-2 sm:px-4">
              <label className="flex min-h-11 items-center gap-2 py-1 has-disabled:text-muted-foreground">
                <input type="checkbox" className="size-4 shrink-0 accent-link" checked={propuesta}
                  aria-label={t('Permitir contraseña con MFA para {perfil}', { perfil })}
                  disabled={!editable || !base.elegibles.some(e => e === r)}
                  onChange={e => elegir(e.target.checked ? [...roles, r] : roles.filter(x => x !== r))} />
                {metodo(propuesta)}
              </label>
            </td>
          </tr>
        })}</tbody>
      </table>
    </div>
    {editable && <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <label className="grid gap-1">{t('Inicio de la política propuesta')}<Input type="date" min={minimo} value={fecha} required onChange={e => cambiar(e.target.value)} /></label>
      <div className="grid gap-1 sm:ml-auto">
        <p className="text-xs text-muted-foreground">{t('Requiere aprobación independiente.')}</p>
        <Button type="submit" disabled={!valido}>{t('Solicitar cambio de factores')}</Button>
      </div>
    </div>}
    {envio.isError && <ErrorApi error={envio.error} mensaje={t('Consulta Aprobaciones antes de repetir la solicitud.')} />}
    {envio.isSuccess && <Link className="text-link underline" to={'/aprobaciones/' + envio.data}>{t('Ver solicitud')} #{envio.data}</Link>}
  </form>
}
