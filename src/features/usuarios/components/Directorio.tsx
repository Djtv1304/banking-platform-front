import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { CalendarDays, CircleCheck, RefreshCw, UserMinus } from 'lucide-react'
import type { leerAcceso } from '@/features/usuarios/api/accesoPersonal'
import { sincronizarDirectorio, solicitarCambio, solicitarMovimiento, type CambioDirectorio } from '@/features/usuarios/api/directorio'
import type { UsuarioDetalle } from '@/features/usuarios/api/usuarios.contract'
import { useActualizarDirectorio, useMovimientoDirectorio } from '@/features/usuarios/hooks/useMovimientoDirectorio'
import type { SeguimientoDirectorio } from '@/features/usuarios/hooks/useSeguimientoDirectorio'
import { fechaDirectorio, horaQuito } from '@/features/usuarios/lib/vigenciaDirectorio'
import { toApiError } from '@/shared/api'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Button, Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/shared/ui'

export function ErrorDirectorio({ error }: { error: unknown }) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const e = toApiError(error)
  return <Aviso tono="error" error={error}>
    {e.code === 'BAJA_PERSONAL_REGISTRADA' ? t('La baja laboral está registrada. No se puede reactivar ni desbloquear a este usuario.')
      : e.code === 'VINCULO_CAMBIO' ? t('El vínculo cambió. Revisa la identidad del solicitante.')
      : e.code === 'SOLICITUD_YA_PENDIENTE' ? t('Ya hay una solicitud en curso para este usuario. Consúltala en Aprobaciones.')
      : e.code === 'VIGENCIA_AGOTADA' ? t('La vigencia ya venció. Actualiza las fechas antes de continuar.')
      : e.code === 'ROLES_NO_IDENTIFICADOS' ? t('No se pudieron identificar todos los roles actuales.')
      : e.status === 403 ? t('No tienes autorización para esta operación.')
      : e.status === 404 ? t('El usuario no está disponible.')
      : e.status === 409 ? t('Conflicto. Revisa los datos actualizados antes de reintentar.')
      : localize(e.message)}
    {e.fields.map(({ field, message }) => <p key={field + message}>{field} · {localize(message)}</p>)}
  </Aviso>
}

/** Acción del encabezado de Usuarios: la confirmación y el resultado quedan dentro del diálogo */
export function Sincronizar({ className }: { className?: string }) {
  const t = useTranslate()
  const actualizar = useActualizarDirectorio()
  const [abierto, abrir] = useState(false)
  const sync = useMutation({ mutationFn: sincronizarDirectorio, retry: false, onSettled: actualizar })
  const terminada = sync.isSuccess || sync.isError
  return <Dialog open={abierto} onOpenChange={valor => {
    if (sync.isPending) return
    if (valor) sync.reset()
    abrir(valor)
  }}>
    <DialogTrigger asChild>
      <Button type="button" variant="outline" className={className}><RefreshCw aria-hidden />{t('Sincronizar directorio')}</Button>
    </DialogTrigger>
    <DialogContent showCloseButton={!sync.isPending} className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{t('Sincronizar directorio')}</DialogTitle>
        <DialogDescription>{t('Se procesarán todos los movimientos aprobados de esta entidad.')}</DialogDescription>
      </DialogHeader>
      {sync.data && <div role="status" className="space-y-3 text-sm">
        <p>{t('Procesados {procesados} · Modificados {modificados} · Errores {errores}', sync.data.conteo)}</p>
        {sync.data.conteo.yaAplicados > 0 && <p className="flex items-center gap-2 font-medium text-heading">
          <CircleCheck aria-hidden className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          {t('Ya aplicados con éxito: {yaAplicados}', sync.data.conteo)}
        </p>}
        {sync.data.conteo.pendientesReintento > 0 && <Aviso error={sync.data.conteo.errores === 0 ? sync.data.parcial : undefined}>
          {t('Pendientes por concurrencia: {pendientesReintento}. Se reintentará en la próxima sincronización.', sync.data.conteo)}
        </Aviso>}
        {sync.data.conteo.errores > 0 && <Aviso tono="error" error={sync.data.parcial}>{t('Procesamiento parcial. Revisa la ficha y la solicitud en Aprobaciones. No repitas la solicitud original.')}</Aviso>}
      </div>}
      {sync.isError && <ErrorDirectorio error={sync.error} />}
      <DialogFooter>
        <DialogClose asChild><Button type="button" variant="outline" disabled={sync.isPending}>{terminada ? t('Cerrar') : t('Cancelar')}</Button></DialogClose>
        {!terminada && <Button type="button" disabled={sync.isPending} onClick={() => sync.mutate()}>
          <RefreshCw aria-hidden className={sync.isPending ? 'motion-safe:animate-spin' : undefined} />{t('Confirmar sincronización')}
        </Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>
}

type Acceso = Awaited<ReturnType<typeof leerAcceso>>
type Accion = { usuario: UsuarioDetalle; seguimiento: SeguimientoDirectorio; bloqueado: boolean }

/** Solo cambia fechas y soporte temporal: los roles se gestionan en «Rol y agencia» y se conservan */
export function CambiarVigencia({ usuario, acceso, seguimiento, bloqueado }: Accion & { acceso: Acceso }) {
  const t = useTranslate()
  const [abierto, abrir] = useState(false)
  const envio = useMovimientoDirectorio(usuario.idUsuario, seguimiento, (cambios: CambioDirectorio) => solicitarCambio(usuario.idUsuario, cambios))
  return <Dialog open={abierto && !bloqueado} onOpenChange={valor => {
    if (envio.isPending) return
    envio.reset()
    abrir(valor)
  }}>
    <DialogTrigger asChild>
      <Button type="button" variant="outline" size="lg" className="rounded-lg px-3" disabled={bloqueado}><CalendarDays aria-hidden />{t('Cambiar vigencia')}</Button>
    </DialogTrigger>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>{t('Cambiar vigencia')}</DialogTitle>
        <DialogDescription>{t('Los roles actuales se conservan. El cambio requiere aprobación independiente y sincronización.')}</DialogDescription>
      </DialogHeader>
      <FormularioVigencia key={JSON.stringify([acceso.vigenteDesde, acceso.vigenteHasta, acceso.soporteTemporal])}
        acceso={acceso} pendiente={envio.isPending} error={envio.error}
        enviar={cambios => envio.mutate(cambios, { onSuccess: () => abrir(false) })} />
    </DialogContent>
  </Dialog>
}

function FormularioVigencia({ acceso, pendiente, error, enviar }: {
  acceso: Acceso; pendiente: boolean; error: unknown; enviar: (cambios: CambioDirectorio) => void
}) {
  const t = useTranslate()
  const inicial = { desde: horaQuito(acceso.vigenteDesde), hasta: horaQuito(acceso.vigenteHasta) }
  const [desde, setDesde] = useState(inicial.desde)
  const [hasta, setHasta] = useState(inicial.hasta)
  const [soporte, setSoporte] = useState(acceso.soporteTemporal)
  const invertida = !!desde && !!hasta && desde >= hasta
  // Solo se envía lo editado; el resto se conserva con el valor vigente en el servidor
  const cambios: CambioDirectorio = {
    ...(desde !== inicial.desde && { desde: fechaDirectorio(desde, acceso.vigenteDesde) ?? null }),
    ...(hasta !== inicial.hasta && { hasta: fechaDirectorio(hasta, acceso.vigenteHasta) ?? null }),
    ...(soporte !== acceso.soporteTemporal && { soporte }),
  }
  const valido = Object.keys(cambios).length > 0 && !invertida && (!soporte || (!!desde && !!hasta))
  return <form onSubmit={event => {
    event.preventDefault()
    if (valido && !pendiente) enviar(cambios)
  }}>
    <fieldset disabled={pendiente} className="min-w-0 space-y-4 text-sm">
      <div className="grid gap-3 sm:grid-cols-2">
        {([['Inicio de vigencia', desde, setDesde], ['Fin de vigencia', hasta, setHasta]] as const).map(([label, valor, cambiar]) =>
          <label key={label} className="grid min-w-0 gap-2">{t(label)}
            <input type="datetime-local" aria-describedby="limites-vigencia" required={soporte} value={valor} onChange={e => cambiar(e.target.value)}
              className="w-full min-w-0 rounded-lg border border-input bg-field p-2" />
          </label>)}
      </div>
      <label className="flex items-center gap-2"><input type="checkbox" checked={soporte}
        onChange={e => setSoporte(e.target.checked)} />{t('Soporte temporal (requiere ambas fechas)')}</label>
      <p id="limites-vigencia">{t('Hora de Quito (UTC−05:00). El acceso comienza en la fecha y hora de inicio y termina exactamente al llegar al fin de vigencia. Si borras una fecha, se elimina ese límite al aplicar el cambio.')}</p>
      {invertida && <Aviso tono="error">{t('El inicio debe ser anterior al fin.')}</Aviso>}
      {error != null && <ErrorDirectorio error={error} />}
      <DialogFooter>
        <DialogClose asChild><Button type="button" variant="outline">{t('Cancelar')}</Button></DialogClose>
        <Button type="submit" disabled={!valido || pendiente}>{t('Enviar a aprobación')}</Button>
      </DialogFooter>
    </fieldset>
  </form>
}

export function SolicitarBaja({ usuario, seguimiento, bloqueado }: Accion) {
  const t = useTranslate()
  const [abierto, abrir] = useState(false)
  const [confirmado, confirmar] = useState(false)
  const envio = useMovimientoDirectorio(usuario.idUsuario, seguimiento, () => solicitarMovimiento({ accion: 'Baja', usuario: usuario.idUsuario }))
  return <Dialog open={abierto && !bloqueado} onOpenChange={valor => {
    if (envio.isPending) return
    envio.reset()
    confirmar(false)
    abrir(valor)
  }}>
    <DialogTrigger asChild>
      <Button type="button" variant="destructive" size="lg" className="rounded-lg px-3" disabled={bloqueado}><UserMinus aria-hidden />{t('Solicitar baja')}</Button>
    </DialogTrigger>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>{t('Solicitar baja')}</DialogTitle>
        <DialogDescription className="break-words">{usuario.nombres} {usuario.apellidos} · {usuario.username}</DialogDescription>
      </DialogHeader>
      <form onSubmit={event => {
        event.preventDefault()
        if (!confirmado || envio.isPending) return
        confirmar(false)
        envio.mutate(undefined, { onSuccess: () => abrir(false) })
      }}>
        <fieldset disabled={envio.isPending} className="min-w-0 space-y-4 text-sm">
          <div role="alert" className="space-y-1 rounded-xl border border-destructive/40 bg-destructive/5 p-3">
            <p className="font-semibold">{t('La baja requiere aprobación independiente.')}</p>
            <p>{t('Al aprobarse, el usuario quedará inactivo y perderá de inmediato el acceso a esta entidad y a todas sus agencias. Una vez registrada la baja, no podrás reactivarlo ni desbloquearlo.')}</p>
          </div>
          <label className="flex items-start gap-2"><input type="checkbox" required checked={confirmado}
            onChange={e => confirmar(e.target.checked)} />{t('Confirmo la solicitud de baja de este usuario.')}</label>
          {envio.isError && <ErrorDirectorio error={envio.error} />}
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">{t('Cancelar')}</Button></DialogClose>
            <Button type="submit" variant="destructive" disabled={!confirmado || envio.isPending}>{t('Enviar baja a aprobación')}</Button>
          </DialogFooter>
        </fieldset>
      </form>
    </DialogContent>
  </Dialog>
}
