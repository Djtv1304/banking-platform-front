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
  return <form className="grid gap-3" onSubmit={e => {
    e.preventDefault()
    if (editable && valido) envio.mutate()
  }}>
    <Aviso>{t('Se exige passkey por defecto. Marca los perfiles que podrán ingresar con contraseña mediante una excepción aprobada. Hosted AuthKit mantiene el MFA obligatorio. El servidor verifica todos los roles y la habilitación institucional.')}</Aviso>
    <strong>{base.config.activa ? t('Política de roles activa') : t('Política de roles desactivada. Esta propuesta no la activará.')}</strong>
    {base.config.politica.excepcion_authkit === undefined && roles.length === 0 &&
      <p>{t('Si envías la solicitud sin marcar perfiles, se añadirá una lista vacía de excepciones de AuthKit.')}</p>}
    <p>{t('Vigencia desde')} {p.valorActual?.vigenciaDesde}</p>
    <div className="grid gap-2 sm:grid-cols-2">{base.perfiles.map(r =>
      <label key={r} className="flex items-center gap-2 rounded-xl border border-border p-3">
        <input type="checkbox" checked={roles.includes(r)} disabled={!editable || !base.elegibles.some(e => e === r)}
          onChange={e => elegir(e.target.checked ? [...roles, r] : roles.filter(x => x !== r))} />
        <span>{traducir(formatRol(r))}<small className="block">{base.seleccion.includes(r) ? t('Contraseña en Hosted AuthKit con MFA y excepción aprobada') : t('Passkey obligatoria')}</small></span>
      </label>)}</div>
    {editable && <>
      <label>{t('Inicio de la política propuesta')}<Input type="date" min={minimo} value={fecha} required onChange={e => cambiar(e.target.value)} /></label>
      <Button type="submit" disabled={!valido}>{t('Solicitar cambio de factores')}</Button>
    </>}
    {envio.isError && <ErrorApi error={envio.error} mensaje={t('Consulta Aprobaciones antes de repetir la solicitud.')} />}
    {envio.isSuccess && <Link className="text-link underline" to={'/aprobaciones/' + envio.data}>{t('Ver solicitud')} #{envio.data}</Link>}
  </form>
}
