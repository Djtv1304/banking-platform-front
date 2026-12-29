import { useEffect, useRef, useState } from 'react'
import { useAuthStore } from '@/features/auth'
import { obtenerSolicitud } from '@/features/aprobaciones/api/aprobaciones.api'
import { AutorizacionPendiente } from '@/shared/api/exportacion'
import { toApiError } from '@/shared/api'
import { Button, ErrorApi } from '@/shared/ui'
import { useTranslateKnown } from '@/shared/i18n/use-translate'

type Descarga = (signal: AbortSignal) => Promise<unknown>
type Solicitud = { id: number; estado: string; descargar: Descarga; vence?: number }

export function useExportacion<T>({ mutationFn }: { mutationFn: (entrada: T, signal: AbortSignal) => Promise<unknown> }) {
  const t = useTranslateKnown()
  const usuario = useAuthStore(s => s.user)
  const [solicitud, guardar] = useState<Solicitud>()
  const [error, informar] = useState<unknown>()
  const [isSuccess, completar] = useState(false)
  const [ocupado, bloquear] = useState(false)
  const [variables, elegir] = useState<T>()
  const actual = useRef<AbortController | null>(null)

  function reset() {
    actual.current?.abort()
    actual.current = null
    guardar(undefined)
    completar(false)
    informar(undefined)
    elegir(undefined)
    bloquear(false)
  }

  useEffect(() => {
    const cancelar = useAuthStore.subscribe((s, previo) => {
      if (s.user?.idOrganizacion !== previo.user?.idOrganizacion || s.user?.idUsuario !== previo.user?.idUsuario
        || s.user?.permisos.join() !== previo.user?.permisos.join() || s.user?.roles.join() !== previo.user?.roles.join()
        || s.user?.idAgencia !== previo.user?.idAgencia || s.user?.autorizacion?.version !== previo.user?.autorizacion?.version) reset()
    })
    return () => { cancelar(); actual.current?.abort() }
  }, [])

  async function ejecutar(accion: Descarga, consulta = false) {
    if (actual.current || !usuario) return
    const control = new AbortController()
    actual.current = control
    bloquear(true)
    completar(false)
    informar(undefined)
    try {
      await accion(control.signal)
      if (!consulta && !control.signal.aborted) completar(true)
    } catch (fallo) {
      if (control.signal.aborted) return
      if (fallo instanceof AutorizacionPendiente) {
        guardar({ id: fallo.idSolicitud, estado: 'Pendiente', descargar: accion })
      } else {
        const api = toApiError(fallo)
        if (api.status === 403 || api.status === 404) guardar(undefined)
        informar(api)
        if (api.status === 429) await new Promise(resolve => setTimeout(resolve, 1000))
      }
    } finally {
      if (actual.current === control) {
        actual.current = null
        bloquear(false)
      }
    }
  }

  function mutate(entrada: T) {
    if (solicitud || actual.current) return
    elegir(entrada)
    void ejecutar(signal => mutationFn(entrada, signal))
  }

  function actualizar(s: Solicitud) {
    void ejecutar(async signal => {
      const detalle = await obtenerSolicitud(s.id)
      signal.throwIfAborted()
      if (detalle.codigoTransaccion !== 'SEG-EXPORTAR') throw new Error()
      guardar({ ...s, estado: detalle.estado, vence: Date.parse(detalle.fechaResolucion ?? '') + 1800000 })
    }, true)
  }

  function descargar(s: Solicitud) {
    if (actual.current || s.estado !== 'Ejecutada') return
    if (!s.vence || s.vence <= Date.now()) {
      guardar({ ...s, estado: 'Vencida' })
      return
    }
    guardar(undefined)
    void ejecutar(s.descargar)
  }

  const aviso = <>
    {solicitud && <div className="flex flex-wrap items-center gap-2 text-sm">
      <span role="status">{t('Aprobaciones')} #{solicitud.id} · {t(solicitud.estado)}</span>
      {['Pendiente', 'Aprobada'].includes(solicitud.estado)
        ? <Button type="button" variant="outline" size="sm" disabled={ocupado} onClick={() => actualizar(solicitud)}>{t('Actualizar estado')}</Button>
        : solicitud.estado === 'Ejecutada' && <Button type="button" size="sm" disabled={ocupado} onClick={() => descargar(solicitud)}>{t('Descargar archivo autorizado')}</Button>}
      <Button type="button" variant="ghost" size="sm" disabled={ocupado} onClick={reset}>{t('Cerrar')}</Button>
    </div>}
    {!!error && <ErrorApi error={error} mensaje={toApiError(error).status === 429 ? t('Espera antes de volver a exportar.') : undefined} />}
  </>
  return { mutate, reset, isSuccess, variables, ocupado, isPending: ocupado || !!solicitud, aviso }
}
