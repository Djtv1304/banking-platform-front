import type { UseQueryResult } from '@tanstack/react-query'
import { mfaDisponible } from '@/features/usuarios/api/excepcionMfa'
import { CambiarVigencia, SolicitarBaja } from '@/features/usuarios/components/Directorio'
import { Bloque } from '@/features/usuarios/components/detalle/Bloques'
import { ExcepcionMfa } from '@/features/usuarios/components/ExcepcionMfa'
import type { SeguimientoDirectorio } from '@/features/usuarios/hooks/useSeguimientoDirectorio'
import { nombreCompleto } from '@/features/usuarios/lib/formato'
import { admiteCambioDirectorio, rolesDirectorio } from '@/features/usuarios/lib/vigenciaDirectorio'
import { useDirectorio } from '@/features/usuarios/hooks/useDirectorio'
import type { UsuarioDetalle } from '@/features/usuarios/api/usuarios.contract'
import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LockKeyholeOpen, RefreshCw } from 'lucide-react'
import { obtenerContextoAgencias } from '@/features/auth'
import { desbloquear, type leerAcceso, referenciaSchema } from '@/features/usuarios/api/accesoPersonal'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { toApiError } from '@/shared/api'
import { Button, Cargando, ErrorApi, Input } from '@/shared/ui'

type Props = {
  usuario: UsuarioDetalle
  propio: boolean
  seguimiento: SeguimientoDirectorio
  enCurso: boolean
  /** Una solicitud de roles impide otra de vigencia, pero no la baja */
  rolesEnCurso: boolean
  acceso: UseQueryResult<Awaited<ReturnType<typeof leerAcceso>>>
  baja: boolean
  onBaja: (error: unknown) => void
}

export function SeguridadAcceso({ usuario, propio, seguimiento, enCurso, rolesEnCurso, acceso, baja, onBaja }: Props) {
  const id = usuario.idUsuario
  const t = useTranslate()
  const localize = useTranslateKnown()
  const idioma = useLanguage()
  const cache = useQueryClient()
  const [referencia, cambiar] = useState('')
  const directorio = useDirectorio()
  const bloqueado = seguimiento.bloqueado || enCurso
  const autorizado = !propio && !baja && directorio.desbloquear
  const contexto = useQuery({
    queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal), enabled: !!autorizado,
  })
  const liberar = useMutation({
    mutationFn: () => desbloquear(id, referencia), retry: false,
    onSuccess: () => { cambiar('') },
    onError: error => { if (toApiError(error).code === 'BAJA_PERSONAL_REGISTRADA') onBaja(error) },
    onSettled: () => cache.invalidateQueries({ queryKey: ['usuarios'] }),
  })
  const fecha = (valor: string | null) => valor ? new Intl.DateTimeFormat(idioma === 'es' ? 'es-EC' : 'en-US', {
    timeZone: 'America/Guayaquil', dateStyle: 'medium', timeStyle: 'short',
  }).format(new Date(valor)) : t('Sin límite')
  const a = acceso.isSuccess ? acceso.data : undefined
  const permite = autorizado && contexto.isSuccess && contexto.data.alcanceGlobal && a?.estado === 'Activo' && a.bloqueoTemporal && a.identidadVerificada
  // Una baja registrada o una ficha sin confirmar no admite movimientos ni excepciones
  const gestionable = !propio && !baja && a?.idUsuario === id ? a : undefined
  const roles = rolesDirectorio(usuario)
  const permiteExcepcion = !!directorio.excepcion && usuario.estado === 'Activo' && a?.estado === 'Activo'
    && !!roles?.length && !roles.includes('ADMIN')
  const valido = referenciaSchema.safeParse(referencia).success
  const error = toApiError(liberar.error)
  return <Bloque id="seguridad-personal" titulo={t('Seguridad y acceso')} accion={
    <Button size="lg" variant="outline" className="rounded-lg px-3" disabled={acceso.isFetching || contexto.isFetching || liberar.isPending} onClick={() => {
      liberar.reset()
      void acceso.refetch()
      if (autorizado) void contexto.refetch()
    }}><RefreshCw aria-hidden />{t('Actualizar')}</Button>
  }>
    {acceso.isPending && <Cargando texto={t('Cargando la ficha del usuario…')} />}
    {acceso.isError && <ErrorApi error={acceso.error} mensaje={t('No pudimos consultar el acceso. Actualiza la ficha.')} /> }
    {a && <ul className="divide-y divide-border rounded-2xl border border-border">
      <Estado titulo={t('Estado administrativo')} valor={localize(a.estado)} alerta={a.estado !== 'Activo'}
        datos={[[t('Baja del personal'), a.baja ? fecha(a.baja) : t('Sin baja')]]} />
      <Estado titulo={t('Vigencia')} valor={a.fueraDeVigencia ? t('Fuera de vigencia') : t('Vigente')} alerta={a.fueraDeVigencia}
        datos={[[t('Desde (inclusive)'), fecha(a.vigenteDesde)], [t('Hasta (exclusivo)'), fecha(a.vigenteHasta)]]}
        nota={t('Hora de Quito (UTC−05:00)') + (a.soporteTemporal ? ' · ' + t('Soporte temporal') : '')}
        accion={gestionable && directorio.solicitar &&
          <CambiarVigencia usuario={usuario} acceso={gestionable} seguimiento={seguimiento} bloqueado={bloqueado || rolesEnCurso || !admiteCambioDirectorio(usuario)} />} />
      <Estado titulo={t('Bloqueo por intentos')} valor={a.bloqueoTemporal ? t('Bloqueo temporal') : t('Sin bloqueo')} alerta={a.bloqueoTemporal}
        datos={[[t('Intentos fallidos'), a.intentosFallidos + ' / ' + a.politica.intentos]]}>
          {a.bloqueoTemporal && <div className="mt-4 space-y-3 rounded-2xl border border-primary/25 bg-primary/5 p-4 text-sm">
            <p className="font-semibold text-heading">{a.bloqueoHasta ? t('Bloqueo hasta el {fecha}', { fecha: fecha(a.bloqueoHasta) }) : t('Bloqueo temporal')}</p>
            <p>{a.identidadVerificada ? t('Identidad verificada') : t('El titular debe autenticarse de nuevo para verificar su identidad. Después, actualiza la ficha. La verificación dura cinco minutos.')}</p>
            {permite && <form className="flex flex-wrap items-end gap-3" onSubmit={e => {
              e.preventDefault()
              if (valido && !liberar.isPending && !acceso.isFetching && !contexto.isFetching) liberar.mutate()
            }}>
              <label className="grid min-w-0 flex-auto gap-2 font-medium">{t('Referencia del caso')}
                <Input value={referencia} onChange={e => cambiar(e.target.value)} autoComplete="off" required maxLength={60} className="min-h-11"
                  disabled={liberar.isPending} aria-describedby="ayuda-referencia" />
              </label>
              <Button className="min-h-11 w-full sm:w-auto" type="submit" disabled={!valido || liberar.isPending || acceso.isFetching || contexto.isFetching}>
                <LockKeyholeOpen aria-hidden />{t('Desbloquear acceso')}
              </Button>
              <p id="ayuda-referencia" className="w-full text-xs text-muted-foreground">{t('Usa de 4 a 60 letras sin tildes, números o guiones (-, _). Empieza con letra o número. Evita datos personales y secretos.')}</p>
            </form>}
          </div>}
      </Estado>
      <Estado titulo={t('Inactivación por desuso')} valor={a.inactivoPorDesuso ? t('Inactivo por desuso') : t('Sin inactivación')} alerta={a.inactivoPorDesuso} />
    </ul>}
    {liberar.isSuccess && <p role="status" className="text-sm font-medium text-link">{t('Bloqueo retirado. El titular debe iniciar una sesión nueva.')}</p>}
    {liberar.isError && !baja && <ErrorApi error={liberar.error} mensaje={error.status === 409 ? t('El estado cambió. Comprueba de nuevo la verificación de identidad.') :
      error.status === 403 ? t('No tienes autorización para esta operación.') : t('No se pudo confirmar el desbloqueo. Actualiza la ficha.')} /> }
    {gestionable && (directorio.solicitar || directorio.consultarMfa) && <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:flex-wrap sm:items-center">
      {directorio.consultarMfa && (mfaDisponible
        ? <ExcepcionMfa id={id} nombre={nombreCompleto(usuario)} alcance={seguimiento.alcance} solicitar={permiteExcepcion} />
        : <p className="min-w-0 flex-1 text-sm text-muted-foreground">{t('Las excepciones temporales para usar contraseña y segundo factor aún no están habilitadas.')}</p>)}
      {directorio.solicitar && <div className="grid sm:ml-auto"><SolicitarBaja usuario={usuario} seguimiento={seguimiento} bloqueado={bloqueado} /></div>}
    </div>}
  </Bloque>
}

/** Un control de acceso con sus datos y, si la hay, la acción que lo cambia */
function Estado({ titulo, valor, alerta, datos = [], nota, accion, children }: {
  titulo: string; valor: string; alerta: boolean; datos?: [string, string][]; nota?: string; accion?: ReactNode; children?: ReactNode
}) {
  return <li className="p-4 text-sm sm:px-5">
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 sm:w-44">
        <p className="text-muted-foreground">{titulo}</p>
        <p className="mt-1 flex items-center gap-2 font-semibold text-heading">
          <span aria-hidden className={'size-2 shrink-0 rounded-full ' + (alerta ? 'bg-destructive' : 'bg-primary')} />{valor}
        </p>
      </div>
      {datos.length > 0 && <div className="min-w-0 flex-1 basis-64">
        <dl className="flex flex-wrap gap-x-6 gap-y-3">
          {datos.map(([label, dato]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="mt-1 font-medium">{dato}</dd></div>)}
        </dl>
        {nota && <p className="mt-2 text-xs text-muted-foreground">{nota}</p>}
      </div>}
      {accion}
    </div>
    {children}
  </li>
}
