import { TablaParametros } from '@/features/parametros/components/TablaParametros'
import { useRef, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { fechaDesdePartes, partesDeFecha } from '@/shared/lib/fecha-partes'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { formatRol, useAuthStore } from '@/features/auth'
import { consultarParametro } from '@/features/parametros/api/parametros.api'
import type { Parametro } from '@/features/parametros/api/parametros.contract'
import { primeraFecha } from '@/features/parametros/api/politicas'
import { claveRoles, perfilesMfa, politicaGlobal, proponerPerfiles, solicitarPerfiles } from '@/features/parametros/api/perfilesMfa'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Badge, Button, Cargando, ErrorApi, Input } from '@/shared/ui'

function fechaVisible(iso: string) {
  const { dia, mes, anio } = partesDeFecha(iso)
  return [dia, mes, anio].join('/')
}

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
  const calendario = useRef<HTMLInputElement>(null)
  const [textoFecha, cambiar] = useState(() => fechaVisible(minimo))
  const fecha = /^\d{2}\/\d{2}\/\d{4}$/.test(textoFecha)
    ? fechaDesdePartes(partesDeFecha(textoFecha)) : ''
  const fechaValida = !!fecha && !fecha.includes('/') && fecha >= minimo
  const envio = useMutation({
    mutationKey: ['politica-personal', claveRoles], retry: false,
    mutationFn: () => solicitarPerfiles(p, roles, fecha),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ['aprobaciones'] }) },
  })
  const editable = p.puedeEditar && p.esSensible && envio.isIdle
  const valido = !!proponerPerfiles(actual, roles) && fechaValida
  const metodo = (excepcion: boolean) => excepcion ? t('Contraseña y segundo factor') : t('Passkey')
  return <form className="grid min-w-0 gap-4 text-sm" onSubmit={e => {
    e.preventDefault()
    if (editable && valido) envio.mutate()
  }}>
    <div className="flex flex-wrap items-start gap-3">
      <Badge variant="secondary">
        {base.config.activa ? t('Política de roles activa') : t('Política de roles desactivada')}
      </Badge>
      <details className="text-muted-foreground">
        <summary className="cursor-pointer text-link">{t('Detalle de la política')}</summary>
        {p.valorActual && <p className="mt-2">{t('Vigencia desde')} {fechaVisible(p.valorActual.vigenciaDesde)}</p>}
      </details>
    </div>
    <p className="text-muted-foreground">
      {t('Selecciona los perfiles que podrán utilizar contraseña y segundo factor mediante una excepción temporal aprobada.')}
      {!base.config.activa && ' ' + t('Los cambios se aplicarán cuando se habilite la política por perfil.')}
    </p>
    <TablaParametros titulo={t('Factores admitidos por perfil')} className="table-fixed wrap-anywhere"
      columnas={['Perfil de usuario', 'Método vigente', 'Método propuesto']}>
      <tbody>{base.perfiles.map(r => {
        const perfil = traducir(formatRol(r))
        const propuesta = roles.includes(r)
        return <tr key={r} className="border-t border-border">
          <th scope="row" className="p-3 font-semibold">{perfil}</th>
          <td className="p-3">
            {base.config.activa ? metodo(base.seleccion.includes(r)) : t('MFA obligatorio')}
          </td>
          <td className="px-3">
            <label className="flex min-h-11 items-center gap-2 py-1 has-disabled:text-muted-foreground">
              <input type="checkbox" className="size-4 shrink-0 accent-link" checked={propuesta}
                aria-label={t('Permitir contraseña y segundo factor para {perfil}', { perfil })}
                disabled={!editable || !base.elegibles.some(e => e === r)}
                onChange={e => elegir(e.target.checked ? [...roles, r] : roles.filter(x => x !== r))} />
              <span className={propuesta ? 'font-semibold text-link' : undefined}>{metodo(propuesta)}</span>
            </label>
          </td>
        </tr>
      })}</tbody>
    </TablaParametros>
    {editable && <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="grid min-w-0 gap-2">
        <label htmlFor="inicio-mfa" className="text-sm font-medium">{t('Inicio de la política propuesta')}</label>
        <div className="relative flex items-center">
          <Input id="inicio-mfa" className="pr-10" placeholder={t('dd/mm/aaaa')} maxLength={10}
            value={textoFecha} required onChange={e => cambiar(e.target.value)}
            aria-invalid={!fechaValida} aria-describedby={!fechaValida ? 'error-inicio-mfa' : undefined} />
          <input ref={calendario} type="date" className="sr-only" tabIndex={-1} aria-hidden="true"
            min={minimo} value={fechaValida ? fecha : ''} onChange={e => cambiar(e.target.value ? fechaVisible(e.target.value) : '')} />
          <Button type="button" variant="ghost" size="icon" className="absolute right-1"
            aria-label={t('Abrir calendario')} onClick={() => calendario.current?.showPicker()}>
            <CalendarDays aria-hidden />
          </Button>
        </div>
        {!fechaValida && <p id="error-inicio-mfa" className="text-sm text-destructive">
          {t('Escribe una fecha válida en formato dd/mm/aaaa desde el {fecha}.', { fecha: fechaVisible(minimo) })}
        </p>}
      </div>
      <div className="grid gap-2 sm:ml-auto">
        <p className="text-sm text-muted-foreground">{t('Requiere aprobación independiente.')}</p>
        <Button className="min-h-11 w-full" type="submit" disabled={!valido}>{t('Solicitar cambio de factores')}</Button>
      </div>
    </div>}
    {envio.isError && <ErrorApi error={envio.error} mensaje={t('Consulta Aprobaciones antes de repetir la solicitud.')} />}
    {envio.isSuccess && <Link className="text-link underline" to={'/aprobaciones/' + envio.data}>{t('Ver solicitud')} #{envio.data}</Link>}
  </form>
}
