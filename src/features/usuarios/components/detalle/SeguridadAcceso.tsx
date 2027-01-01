import type { UseQueryResult } from '@tanstack/react-query'
import { mfaDisponible } from '@/features/usuarios/api/excepcionMfa'
import { CambiarVigencia, SolicitarBaja } from '@/features/usuarios/components/Directorio'
import { ExcepcionMfa } from '@/features/usuarios/components/ExcepcionMfa'
import type { SeguimientoDirectorio } from '@/features/usuarios/hooks/useSeguimientoDirectorio'
import { nombreCompleto } from '@/features/usuarios/lib/formato'
import { admiteCambioDirectorio, rolesDirectorio } from '@/features/usuarios/lib/vigenciaDirectorio'
import { useDirectorio } from '@/features/usuarios/hooks/useDirectorio'
import type { UsuarioDetalle } from '@/features/usuarios/api/usuarios.contract'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LockKeyholeOpen, RefreshCw, ShieldCheck } from 'lucide-react'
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
  return <section aria-labelledby="seguridad-personal" className="space-y-5 rounded-3xl border border-border bg-card p-5 sm:p-7">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="seguridad-personal" className="flex items-center gap-2 text-xl font-bold text-heading"><ShieldCheck aria-hidden className="text-link" />{t('Seguridad y acceso')}</h2>
      <Button size="sm" variant="outline" disabled={acceso.isFetching || contexto.isFetching || liberar.isPending} onClick={() => {
        liberar.reset()
        void acceso.refetch()
        if (autorizado) void contexto.refetch()
      }}><RefreshCw aria-hidden />{t('Actualizar')}</Button>
    </div>
    {acceso.isPending && <Cargando texto={t('Cargando la ficha del usuario…')} />}
    {acceso.isError && <ErrorApi error={acceso.error} mensaje={t('No pudimos consultar el acceso. Actualiza la ficha.')} /> }
    {a && <>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {([
          [t('Estado administrativo'), localize(a.estado), a.estado !== 'Activo'],
          [t('Bloqueo por intentos'), a.bloqueoTemporal ? t('Bloqueo temporal') : t('Sin bloqueo'), a.bloqueoTemporal],
          [t('Vigencia'), a.fueraDeVigencia ? t('Fuera de vigencia') : t('Vigente'), a.fueraDeVigencia],
          [t('Inactivación por desuso'), a.inactivoPorDesuso ? t('Inactivo por desuso') : t('Sin inactivación'), a.inactivoPorDesuso],
        ] as const).map(([label, valor, alerta]) => <div key={label} className="rounded-2xl bg-muted/50 p-3 sm:p-4 text-sm">
          <p className="text-muted-foreground">{label}</p>
          <p className="mt-1 flex items-center gap-2 font-semibold text-heading"><span aria-hidden className={'size-2 rounded-full ' + (alerta ? 'bg-destructive' : 'bg-primary')} />{valor}</p>
        </div>)}
      </div>
      <dl className="grid grid-cols-2 gap-4 text-sm lg:grid-cols-4">
        {[
          [t('Desde (inclusive)'), fecha(a.vigenteDesde)], [t('Hasta (exclusivo)'), fecha(a.vigenteHasta)],
          [t('Baja del personal'), a.baja ? fecha(a.baja) : t('Sin baja')],
          [t('Intentos fallidos'), a.intentosFallidos + ' / ' + a.politica.intentos],
        ].map(([label, valor]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="mt-1 font-medium">{valor}</dd></div>)}
      </dl>
      <p className="text-xs text-muted-foreground">{t('Hora de Quito (UTC−05:00)')}{a.soporteTemporal && ' · ' + t('Soporte temporal')}</p>
      {a.bloqueoTemporal && <div className="space-y-3 rounded-2xl border border-primary/25 bg-primary/5 p-4 text-sm">
        <p className="font-semibold text-heading">{a.bloqueoHasta ? t('Bloqueo hasta el {fecha}', { fecha: fecha(a.bloqueoHasta) }) : t('Bloqueo temporal')}</p>
        <p>{a.identidadVerificada ? t('Identidad verificada') : t('El titular debe autenticarse de nuevo para verificar su identidad. Después, actualiza la ficha. La verificación dura cinco minutos.')}</p>
        {permite && <form className="flex flex-wrap items-end gap-3" onSubmit={e => {
          e.preventDefault()
          if (valido && !liberar.isPending && !acceso.isFetching && !contexto.isFetching) liberar.mutate()
        }}>
          <label className="grid min-w-0 flex-auto gap-2 font-medium">{t('Referencia del caso')}
            <Input value={referencia} onChange={e => cambiar(e.target.value)} autoComplete="off" required maxLength={60}
              disabled={liberar.isPending} aria-describedby="ayuda-referencia" />
          </label>
          <Button className="min-h-11 w-full sm:w-auto" type="submit" disabled={!valido || liberar.isPending || acceso.isFetching || contexto.isFetching}>
            <LockKeyholeOpen aria-hidden />{t('Desbloquear acceso')}
          </Button>
          <p id="ayuda-referencia" className="w-full text-xs text-muted-foreground">{t('Usa de 4 a 60 letras sin tildes, números o guiones (-, _). Empieza con letra o número. Evita datos personales y secretos.')}</p>
        </form>}
      </div>}
    </>}
    {gestionable && (directorio.solicitar || directorio.consultarMfa) && <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
      {directorio.solicitar && <CambiarVigencia usuario={usuario} acceso={gestionable} seguimiento={seguimiento} bloqueado={bloqueado || rolesEnCurso || !admiteCambioDirectorio(usuario)} />}
      {directorio.consultarMfa && (mfaDisponible
        ? <ExcepcionMfa id={id} nombre={nombreCompleto(usuario)} alcance={seguimiento.alcance} solicitar={permiteExcepcion} />
        : <p className="text-sm text-muted-foreground">{t('Las excepciones temporales para usar contraseña y segundo factor aún no están habilitadas.')}</p>)}
      {directorio.solicitar && <SolicitarBaja usuario={usuario} seguimiento={seguimiento} bloqueado={bloqueado} />}
    </div>}
    {liberar.isSuccess && <p role="status" className="text-sm font-medium text-link">{t('Bloqueo retirado. El titular debe iniciar una sesión nueva.')}</p>}
    {liberar.isError && !baja && <ErrorApi error={liberar.error} mensaje={error.status === 409 ? t('El estado cambió. Comprueba de nuevo la verificación de identidad.') :
      error.status === 403 ? t('No tienes autorización para esta operación.') : t('No se pudo confirmar el desbloqueo. Actualiza la ficha.')} /> }
  </section>
}
