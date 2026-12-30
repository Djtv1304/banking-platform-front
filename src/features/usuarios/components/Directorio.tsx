import { ExcepcionMfa } from '@/features/usuarios/components/ExcepcionMfa'
import { mfaDisponible } from '@/features/usuarios/api/excepcionMfa'
import type { SeguimientoDirectorio } from '@/features/usuarios/hooks/useSeguimientoDirectorio'
import { enCurso } from '@/features/usuarios/api/seguimientoDirectorio'
import { useAccesoPersonal, useCuentaPropia, useUsuario } from '@/features/usuarios/hooks/useUsuarios'
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { formatRol } from '@/features/auth'
import { toApiError } from '@/shared/api'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { fechaDirectorio, horaQuito, rolesDirectorio } from '@/features/usuarios/lib/vigenciaDirectorio'
import type { leerAcceso } from '@/features/usuarios/api/accesoPersonal'
import { Aviso, Button, Cargando, ErrorApi, Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/shared/ui'
import { movimientoSchema, sincronizarDirectorio, solicitarMovimiento } from '@/features/usuarios/api/directorio'
import { ROLES_USUARIO, type UsuarioDetalle, type RolUsuario } from '@/features/usuarios/api/usuarios.contract'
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
    {e.code === 'BAJA_PERSONAL_REGISTRADA' ? t('La baja laboral está registrada. No se puede reactivar ni desbloquear a este usuario.')
      : e.code === 'VINCULO_CAMBIO' ? t('El vínculo cambió. Revisa la identidad del solicitante.')
      : e.status === 403 ? t('No tienes autorización para esta operación.')
      : e.status === 404 ? t('El usuario no está disponible.')
      : e.status === 409 ? t('Conflicto. Revisa los datos actualizados antes de reintentar.')
      : localize(e.message)}
    {e.fields.map(({ field, message }) => <p key={field + message}>{field} · {localize(message)}</p>)}
  </Aviso>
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
    {!confirmar ? <Button variant="outline" onClick={() => setConfirmar(true)}>
      {t('Sincronizar directorio')}
    </Button> : <>
      <p>{t('Se procesarán todos los movimientos aprobados de esta entidad.')}</p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={sync.isPending} onClick={() => sync.mutate()}>{t('Confirmar sincronización')}</Button>
        <Button variant="outline" disabled={sync.isPending} onClick={() => setConfirmar(false)}>{t('Cancelar')}</Button>
      </div>
    </>}
    {sync.data && <div role="status">
      {t('Procesados {procesados} · Modificados {modificados} · Errores {errores}', sync.data.conteo)}
      {sync.data.conteo.errores > 0 && <Aviso tono="error" error={sync.data.parcial}>{t('Procesamiento parcial. Revisa la ficha y la solicitud en Aprobaciones. No repitas la solicitud original.')}</Aviso>}
    </div>}
    {sync.isError && <ErrorDirectorio error={sync.error} />}
  </div>
}

type DatosDirectorio = {
  ficha: UsuarioDetalle
  acceso: Awaited<ReturnType<typeof leerAcceso>>
}

export function PersonalSeleccionado({ id, seguimiento }: { id: number; seguimiento: SeguimientoDirectorio }) {
  const t = useTranslate()
  const { solicitar, excepcion, consultarMfa } = useDirectorio()
  const permitido = !!solicitar || (mfaDisponible && !!consultarMfa)
  const ficha = useUsuario(id, permitido)
  const rolesActuales = ficha.data && rolesDirectorio(ficha.data)
  const permiteExcepcion = !!excepcion && ficha.data?.estado === 'Activo' && !!rolesActuales?.length && !rolesActuales.includes('ADMIN')
  const propio = useCuentaPropia(ficha.data?.email)
  const acceso = useAccesoPersonal(id, permitido && !!solicitar && ficha.isSuccess && ficha.data.idUsuario === id && !propio)
  if (!permitido) return null
  if (ficha.isError) return <ErrorApi error={ficha.error} reintentar={() => void ficha.refetch()} />
  if (ficha.isPending) return <Cargando texto={t('Cargando la ficha del usuario…')} />
  if (ficha.data.idUsuario !== id) return <Aviso tono="error">{t('El usuario no está disponible.')}</Aviso>
  return <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
    <h3 className="font-semibold text-heading [overflow-wrap:anywhere]">
      {ficha.data.nombres} {ficha.data.apellidos} · {ficha.data.username}
    </h3>
    {propio ? <Aviso>{t('No puedes gestionar tu propia cuenta desde el directorio.')}</Aviso>
      : !solicitar ? <ExcepcionMfa id={id} alcance={seguimiento.alcance} solicitar={permiteExcepcion} />
      : acceso.isError ? <ErrorApi error={acceso.error} reintentar={() => void acceso.refetch()} />
      : acceso.isPending ? <Cargando texto={t('Cargando la ficha del usuario…')} />
      : acceso.data.idUsuario !== id ? <Aviso tono="error">{t('El usuario no está disponible.')}</Aviso>
      : acceso.data.baja ? <Aviso>{t('La baja laboral está registrada. No se puede reactivar ni desbloquear a este usuario.')}</Aviso>
      : <>
        <MovimientoDirectorio ficha={ficha.data} acceso={acceso.data} seguimiento={seguimiento} />
        {consultarMfa &&
          (mfaDisponible ? <ExcepcionMfa solicitar={permiteExcepcion && acceso.data.estado === 'Activo'} alcance={seguimiento.alcance} key={JSON.stringify([seguimiento.alcance, id])} id={id} />
            : <Aviso>{t('Las excepciones temporales para ingresar con contraseña en Hosted AuthKit aún no están habilitadas.')}</Aviso>)}
      </>}
  </div>
}

function MovimientoDirectorio({ ficha, acceso, seguimiento }: DatosDirectorio & { seguimiento: SeguimientoDirectorio }) {
  const bloqueado = seguimiento.bloqueado || seguimiento.solicitudes.some(enCurso)
  const t = useTranslate()
  const actualizar = useActualizar()
  const [abierto, abrir] = useState(false)
  const solicitud = useMutation({
    mutationFn: solicitarMovimiento, retry: false,
    onSuccess: async resultado => {
      seguimiento.registrar(resultado.solicitud.idSolicitud, String(ficha.idUsuario))
      abrir(false)
      await actualizar()
    },
    onError: async error => {
      if (toApiError(error).status === 409) await actualizar()
    },
  })
  const roles = rolesDirectorio(ficha)
  return <Dialog open={abierto && !bloqueado} onOpenChange={valor => {
      if (solicitud.isPending) return
      solicitud.reset()
      abrir(valor)
    }}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-auto min-h-9 max-w-full whitespace-normal" disabled={solicitud.isPending || bloqueado}>
          {t('Gestionar vigencia y baja')}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('Directorio corporativo')}</DialogTitle>
          <DialogDescription className="break-words">{ficha.nombres} {ficha.apellidos} · {ficha.username}</DialogDescription>
        </DialogHeader>
        <FormularioMovimiento key={JSON.stringify([roles, acceso.vigenteDesde, acceso.vigenteHasta, acceso.soporteTemporal])}
          acceso={acceso} iniciales={roles} pendiente={solicitud.isPending} error={solicitud.error}
          enviar={solicitud.mutate} limpiar={solicitud.reset} />
      </DialogContent>
    </Dialog>
}

type FormularioProps = {
  acceso: DatosDirectorio['acceso']
  iniciales: RolUsuario[] | undefined
  pendiente: boolean
  error: unknown
  enviar: (movimiento: Parameters<typeof solicitarMovimiento>[0]) => void
  limpiar: () => void
}

function FormularioMovimiento({ acceso, iniciales, pendiente, error, enviar, limpiar }: FormularioProps) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const usuario = acceso.idUsuario
  const [accion, setAccion] = useState<'Cambio' | 'Baja'>('Cambio')
  const [roles, setRoles] = useState<RolUsuario[]>(iniciales ?? [])
  const [desde, setDesde] = useState(() => horaQuito(acceso.vigenteDesde))
  const [hasta, setHasta] = useState(() => horaQuito(acceso.vigenteHasta))
  const [soporte, setSoporte] = useState(acceso.soporteTemporal)
  const [confirmado, setConfirmado] = useState(false)
  const cambio = accion === 'Cambio'
  const movimiento = movimientoSchema.safeParse(cambio ? {
    accion, usuario, roles, soporte,
    desde: fechaDirectorio(desde, acceso.vigenteDesde),
    hasta: fechaDirectorio(hasta, acceso.vigenteHasta),
  } : { accion, usuario })
  const sinCambios = iniciales?.length === roles.length && iniciales.every(rol => roles.includes(rol))
    && soporte === acceso.soporteTemporal && desde === horaQuito(acceso.vigenteDesde) && hasta === horaQuito(acceso.vigenteHasta)
  const valido = movimiento.success && (!cambio || (!!iniciales && !sinCambios))
  return (
    <form onSubmit={event => {
      event.preventDefault()
      if (confirmado && valido && !pendiente) {
        setConfirmado(false)
        enviar(movimiento.data)
      }
    }}>
      <fieldset disabled={pendiente} className="min-w-0 space-y-4 text-sm">
        <label className="grid gap-2">{t('Movimiento')}
          <select className="rounded-lg border border-input bg-field p-3" value={accion}
            onChange={e => { setAccion(e.target.value === 'Baja' ? 'Baja' : 'Cambio'); setConfirmado(false); limpiar() }}>
            <option value="Cambio">{t('Cambiar roles y vigencia')}</option>
            <option value="Baja">{t('Solicitar baja')}</option>
          </select>
        </label>
        {!cambio && <div role="alert" className="space-y-1 rounded-xl border border-destructive/40 bg-destructive/5 p-3">
          <p className="font-semibold">{t('La baja requiere aprobación independiente.')}</p>
          <p>{t('Al aprobarse, el usuario quedará inactivo y perderá de inmediato el acceso a esta entidad y a todas sus agencias.')}</p>
        </div>}
        {cambio && !iniciales && <Aviso tono="error">{t('No se pudieron identificar todos los roles actuales.')}</Aviso>}
        {cambio && iniciales && <fieldset className="min-w-0 space-y-4" onChange={() => setConfirmado(false)}>
          <legend>{t('Selecciona todos los roles que deben quedar asignados.')}</legend>
          <p>{t('Los cambios requieren aprobación independiente y sincronización.')}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {ROLES_USUARIO.map(rol => <label key={rol} className="flex items-center gap-2 py-1">
              <input type="checkbox" checked={roles.includes(rol)} onChange={e =>
                setRoles(e.target.checked ? [...roles, rol] : roles.filter(r => r !== rol))} />
              {localize(formatRol(rol))}
            </label>)}
          </div>
          <label className="flex items-center gap-2"><input type="checkbox" checked={soporte}
            onChange={e => setSoporte(e.target.checked)} />{t('Soporte temporal (requiere ambas fechas)')}</label>
          <p>{t('Hora de Quito (UTC−05:00). Si borras una fecha, se eliminará ese límite al aplicar el cambio.')}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {([['Desde (inclusive)', desde, setDesde], ['Hasta (exclusivo)', hasta, setHasta]] as const).map(([label, valor, cambiar]) =>
              <label key={label} className="grid min-w-0 gap-2">{t(label)}
                <input type="datetime-local" required={soporte} value={valor} onChange={e => cambiar(e.target.value)}
                  className="w-full min-w-0 rounded-lg border border-input bg-field p-2" />
              </label>)}
          </div>
          {desde && hasta && desde >= hasta && !movimiento.success && <Aviso tono="error">{t('El inicio debe ser anterior al fin.')}</Aviso>}
        </fieldset>}
        <label className="flex items-start gap-2"><input type="checkbox" required checked={confirmado}
          onChange={e => setConfirmado(e.target.checked)} />
          {cambio ? t('Confirmo el reemplazo completo de roles y vigencia.') : t('Confirmo la solicitud de baja de este usuario.')}
        </label>
        {error != null && <ErrorDirectorio error={error} />}
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="outline">{t('Cancelar')}</Button></DialogClose>
          <Button type="submit" variant={cambio ? 'default' : 'destructive'} disabled={!valido || !confirmado || pendiente}>
            {cambio ? t('Enviar a aprobación') : t('Enviar baja a aprobación')}
          </Button>
        </DialogFooter>
      </fieldset>
    </form>
  )
}
