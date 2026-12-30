import { useState } from 'react'
import { Link } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { formatRol } from '@/features/auth'
import { toApiError } from '@/shared/api'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Button } from '@/shared/ui'
import { movimientoSchema, sincronizarDirectorio, solicitarMovimiento } from '@/features/usuarios/api/directorio'
import { ROLES_USUARIO, type RolUsuario } from '@/features/usuarios/api/usuarios.contract'
import { useDirectorio } from '@/features/usuarios/hooks/useDirectorio'

function useActualizar() {
  const cache = useQueryClient()
  return async () => {
    await Promise.all(['usuarios', 'aprobaciones'].map(key => cache.invalidateQueries({ queryKey: [key] })))
  }
}

function ErrorDirectorio({ error }: { error: unknown }) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const e = toApiError(error)
  return <Aviso tono="error" error={error}>
    {e.status === 403 ? t('No tienes autorización para esta operación.')
      : e.status === 404 ? t('El usuario no está disponible.')
      : e.status === 409 ? t('Conflicto. Revisa los datos actualizados antes de reintentar.')
      : localize(e.message)}
    {e.fields.map(({ field, message }) => <p key={field + message}>{field} · {localize(message)}</p>)}
  </Aviso>
}

export function Pendiente({ id }: { id: number }) {
  const t = useTranslate()
  return <p role="status">
    {t('Solicitud pendiente de aprobación independiente.')} {' '}
    <Link className="text-link underline" to={`/aprobaciones/${id}`}>{t('Solicitud #{id}', { id })}</Link>
  </p>
}

export function Sincronizar() {
  const t = useTranslate()
  const actualizar = useActualizar()
  const [confirmar, setConfirmar] = useState(false)
  const sync = useMutation({
    mutationFn: sincronizarDirectorio, retry: false,
    onSettled: async () => {
      await actualizar()
      setConfirmar(false)
    },
  })
  return <div className="space-y-3">
    {!confirmar ? <Button variant="outline" onClick={() => { sync.reset(); setConfirmar(true) }}>
      {t('Sincronizar directorio')}
    </Button> : <>
      <p>{t('Se procesarán todos los movimientos aprobados de esta entidad.')}</p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={sync.isPending} onClick={() => sync.mutate()}>{t('Confirmar sincronización')}</Button>
        <Button variant="outline" disabled={sync.isPending} onClick={() => setConfirmar(false)}>{t('Cancelar')}</Button>
      </div>
    </>}
    {sync.data && <div role="status">
      {t('Procesados {procesados} · Modificados {modificados} · Errores {errores}', sync.data)}
      {sync.data.errores > 0 && <Aviso tono="error">{t('Procesamiento parcial. No repitas la solicitud original.')}</Aviso>}
    </div>}
    {sync.isError && <ErrorDirectorio error={sync.error} />}
  </div>
}

export function MovimientoDirectorio({ usuario }: { usuario: number }) {
  const { solicitar } = useDirectorio()
  const t = useTranslate()
  const localize = useTranslateKnown()
  const actualizar = useActualizar()
  const [accion, setAccion] = useState<'Cambio' | 'Baja'>('Cambio')
  const [roles, setRoles] = useState<RolUsuario[]>([])
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [soporte, setSoporte] = useState(false)
  const [confirmado, setConfirmado] = useState(false)
  const solicitud = useMutation({
    mutationFn: solicitarMovimiento, retry: false,
    onSuccess: actualizar,
    onError: async error => {
      setConfirmado(false)
      if (toApiError(error).status === 409) await actualizar()
    },
  })
  if (!solicitar) return null
  const cambio = accion === 'Cambio'
  const movimiento = movimientoSchema.safeParse(cambio ? {
    accion, usuario, roles, soporte,
    desde: desde ? desde + ':00-05:00' : undefined,
    hasta: hasta ? hasta + ':00-05:00' : undefined,
  } : { accion, usuario })

  return <details className="rounded-2xl border border-border bg-card p-5">
    <summary className="cursor-pointer font-semibold text-heading">{t('Directorio corporativo')}</summary>
    <p className="my-4 text-sm text-muted-foreground">{t('La baja corta el acceso al aprobarse. Las altas y los cambios requieren sincronización.')}</p>
    {solicitud.data ? <Pendiente id={solicitud.data.solicitud.idSolicitud} /> :
      <form onSubmit={event => {
        event.preventDefault()
        if (confirmado && movimiento.success && !solicitud.isPending) solicitud.mutate(movimiento.data)
      }}>
        <fieldset disabled={solicitud.isPending} className="min-w-0 space-y-4 text-sm">
          <label className="grid gap-2">{t('Movimiento')}
            <select className="rounded-lg border border-input bg-field p-3" value={accion}
              onChange={e => { setAccion(e.target.value === 'Baja' ? 'Baja' : 'Cambio'); setConfirmado(false); solicitud.reset() }}>
              <option value="Cambio">{t('Cambiar roles y vigencia')}</option>
              <option value="Baja">{t('Solicitar baja')}</option>
            </select>
          </label>
          {cambio && <fieldset className="min-w-0 space-y-4" onChange={() => setConfirmado(false)}>
            <legend>{t('Selecciona todos los roles que deben quedar asignados.')}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {ROLES_USUARIO.map(rol => <label key={rol} className="flex items-center gap-2 py-1">
                <input type="checkbox" checked={roles.includes(rol)} onChange={e =>
                  setRoles(e.target.checked ? [...roles, rol] : roles.filter(r => r !== rol))} />
                {localize(formatRol(rol))}
              </label>)}
            </div>
            <label className="flex items-center gap-2"><input type="checkbox" checked={soporte}
              onChange={e => setSoporte(e.target.checked)} />{t('Soporte temporal (requiere ambas fechas)')}</label>
            <p>{t('Hora de Quito (UTC−05:00). Cada fecha vacía elimina ese límite. La ficha no informa la vigencia anterior.')}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {([['Desde (inclusive)', desde, setDesde], ['Hasta (exclusivo)', hasta, setHasta]] as const).map(([label, valor, cambiar]) =>
                <label key={label} className="grid min-w-0 gap-2">{t(label)}
                  <input type="datetime-local" required={soporte} value={valor} onChange={e => cambiar(e.target.value)}
                    className="w-full min-w-0 rounded-lg border border-input bg-field p-2" />
                </label>)}
            </div>
            {desde && hasta && desde >= hasta && <Aviso tono="error">{t('El inicio debe ser anterior al fin.')}</Aviso>}
          </fieldset>}
          <label className="flex items-start gap-2"><input type="checkbox" required checked={confirmado}
            onChange={e => setConfirmado(e.target.checked)} />
            {cambio ? t('Confirmo el reemplazo completo de roles y vigencia.') : t('Confirmo la solicitud de baja de este usuario.')}
          </label>
          {solicitud.isError && <ErrorDirectorio error={solicitud.error} />}
          <Button type="submit" disabled={!movimiento.success || !confirmado || solicitud.isPending}>{t('Enviar a aprobación')}</Button>
        </fieldset>
      </form>}
  </details>
}
