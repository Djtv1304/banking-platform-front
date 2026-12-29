import { BITACORA } from '@/features/aprobaciones/api/archivoAutorizado'
import { useCallback, useLayoutEffect, useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '@/features/auth'
import { leerExportacion, recuperarExportaciones, type Alcance } from '@/features/aprobaciones/api/seguimientoExportaciones'
import { SeguimientoExportacion } from '@/features/aprobaciones/components/SeguimientoExportacion'
import { ExportacionesRecuperadas } from '@/features/aprobaciones/components/ExportacionesRecuperadas'
import { AutorizacionPendiente } from '@/shared/api/exportacion'
import { ApiError, toApiError } from '@/shared/api'
import { ErrorApi } from '@/shared/ui'
import { useTranslate } from '@/shared/i18n/use-translate'

type Descarga = (signal: AbortSignal) => Promise<unknown>
type Solicitud = { filas?: number; id: number; estado: string; formato: string; descargar?: Descarga; vence?: number; anterior?: number }
interface Opciones<T> {
  mensajeInvalido?: string
  recurso?: string
  formato?: (entrada: T) => string
  mutationFn: (entrada: T, signal: AbortSignal) => Promise<unknown>
}

function useReloj(vencimientos: number[]) {
  const [ahora, actualizar] = useState(Date.now)
  const siguiente = Math.min(...vencimientos.filter(fecha => fecha > ahora))
  useEffect(() => {
    if (!Number.isFinite(siguiente)) return
    const sincronizar = () => actualizar(Date.now())
    const timer = setTimeout(sincronizar, Math.max(0, siguiente - Date.now()))
    window.addEventListener('focus', sincronizar)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', sincronizar)
    }
  }, [siguiente, ahora])
  return ahora
}

async function comprobar(s: Solicitud, alcance: Alcance, signal: AbortSignal): Promise<Solicitud> {
  const detalle = await leerExportacion(s.id, alcance, signal)
  if (detalle.recurso !== alcance.recurso || detalle.formato !== s.formato) {
    throw new ApiError('', 409, 'EXPORTACION_INVALIDA')
  }
  return { ...s, filas: detalle.filas, estado: detalle.estado, vence: detalle.vence }
}

export function useExportacion<T>({ recurso, formato, mutationFn, mensajeInvalido }: Opciones<T>) {
  const t = useTranslate()
  const usuario = useAuthStore(s => s.user)
  const alcance = recurso && usuario?.permisos.includes('org-exportar')
    ? { recurso, usuario: usuario.idUsuario, agencia: usuario.idAgencia } : undefined
  const [solicitud, guardar] = useState<Solicitud>()
  const [otra, prepararOtra] = useState(false)
  const [error, informar] = useState<ApiError>()
  const mensajeError = error?.code === 'respuesta_invalida' ? mensajeInvalido : undefined
  const [isSuccess, completar] = useState(false)
  const [ocupado, bloquear] = useState(false)
  const [variables, elegir] = useState<T>()
  const actual = useRef<AbortController | null>(null)

  const limpiar = useCallback(() => {
    guardar(undefined)
    prepararOtra(false)
    completar(false)
    informar(undefined)
    elegir(undefined)
    bloquear(false)
  }, [])

  const reset = useCallback(() => {
    actual.current?.abort()
    actual.current = null
    limpiar()
  }, [limpiar])

  useLayoutEffect(() => () => {
    actual.current?.abort()
    actual.current = null
  }, [recurso])

  useEffect(() => {
    const cancelar = useAuthStore.subscribe((s, previo) => {
      if (s.user?.idOrganizacion !== previo.user?.idOrganizacion || s.user?.idUsuario !== previo.user?.idUsuario
        || s.user?.permisos.join() !== previo.user?.permisos.join() || s.user?.roles.join() !== previo.user?.roles.join()
        || s.user?.idAgencia !== previo.user?.idAgencia || s.user?.autorizacion?.version !== previo.user?.autorizacion?.version) reset()
    })
    return cancelar
  }, [reset])

  const [anterior, cambiar] = useState(recurso)
  if (anterior !== recurso) {
    cambiar(recurso)
    limpiar()
  }

  const historial = useQuery({
    queryKey: ['seguimiento-exportaciones', usuario?.idOrganizacion, alcance, usuario?.autorizacion?.version],
    queryFn: ({ signal }) => alcance ? recuperarExportaciones(alcance, signal) : [],
    enabled: !!alcance && !solicitud && !otra,
    retry: false, gcTime: 0, refetchOnWindowFocus: false,
  })
  const recientes = alcance ? historial.data ?? [] : []
  const ahora = useReloj([solicitud?.vence ?? 0, ...recientes.map(s => s.vence)])
  const recuperadas = recientes.filter(s => s.estado === 'Pendiente' || s.estado === 'Aprobada'
    || (s.estado === 'Ejecutada' && s.vence > ahora))
  const seguir = !!alcance && !solicitud && !otra
  const pendiente = ocupado || !!solicitud || (seguir && (historial.isFetching || historial.isPending || historial.isError || recuperadas.length > 0))

  async function ejecutar(accion: Descarga) {
    if (actual.current || !alcance) return
    const control = new AbortController()
    actual.current = control
    bloquear(true)
    completar(false)
    informar(undefined)
    try {
      await accion(control.signal)
    } catch (fallo) {
      if (control.signal.aborted) return
      const api = toApiError(fallo)
      informar(api)
      if (api.status === 429) await new Promise(resolve => setTimeout(resolve, 1000))
    } finally {
      if (actual.current === control) {
        actual.current = null
        bloquear(false)
      }
    }
  }

  async function pedir(descargar: Descarga, tipo: string, signal: AbortSignal, previa?: number) {
    try {
      await descargar(signal)
      signal.throwIfAborted()
      completar(true)
      if (previa) guardar({ id: previa, estado: 'Archivo recibido', formato: tipo })
    } catch (fallo) {
      if (signal.aborted || !(fallo instanceof AutorizacionPendiente)) throw fallo
      guardar({ id: fallo.idSolicitud, formato: tipo, estado: fallo.estado, descargar: recurso === BITACORA ? undefined : descargar,
        anterior: previa && previa !== fallo.idSolicitud ? previa : undefined })
    }
  }

  function mutate(entrada: T) {
    if (!alcance || pendiente || actual.current) return
    elegir(entrada)
    const tipo = formato?.(entrada).toUpperCase() ?? 'CSV'
    void ejecutar(signal => pedir(s => mutationFn(entrada, s), tipo, signal))
  }

  function actualizar(s: Solicitud) {
    if (!alcance) return
    void ejecutar(async signal => guardar(await comprobar(s, alcance, signal)))
  }

  function descargar(s: Solicitud) {
    if (!alcance || s.estado !== 'Ejecutada' || !s.descargar) return
    const original = s.descargar
    void ejecutar(async signal => {
      const vigente = await comprobar(s, alcance, signal)
      if (vigente.estado !== 'Ejecutada' || !vigente.vence || vigente.vence <= Date.now()) {
        guardar(vigente)
        return
      }
      // Una entrega interrumpida puede haber consumido el permiso. Nunca reintentarla automáticamente.
      guardar({ id: s.id, estado: 'Entrega sin confirmar', formato: s.formato })
      await pedir(original, s.formato, signal, s.id)
    })
  }

  const vencida = solicitud?.estado === 'Ejecutada' && (!solicitud.vence || solicitud.vence <= ahora)
  const corte = solicitud?.estado === 'Ejecutada' && recurso === BITACORA
  const contexto = JSON.stringify([usuario?.idOrganizacion, usuario?.idUsuario, usuario?.idAgencia, usuario?.autorizacion?.version])
  const aviso = alcance && <>
    {seguir && historial.isError && <ErrorApi error={historial.error} reintentar={() => void historial.refetch()} />}
    {seguir && recuperadas.length > 0 && <ExportacionesRecuperadas key={contexto} solicitudes={recuperadas}
      ocupado={historial.isFetching} actualizar={() => void historial.refetch()} otra={() => prepararOtra(true)} />}
    {corte && <ExportacionesRecuperadas key={contexto} solicitudes={[{ ...solicitud, estado: 'Ejecutada', filas: solicitud.filas, recurso, vence: solicitud.vence ?? 0 }]}
      ocupado={ocupado} actualizar={() => actualizar(solicitud)} otra={() => { reset(); prepararOtra(true) }} />}
    {solicitud && !corte && <SeguimientoExportacion key={solicitud.id} id={solicitud.id} anterior={solicitud.anterior}
      estado={vencida ? 'Vencida' : solicitud.estado} ocupado={ocupado}
      actualizar={() => actualizar(solicitud)} descargar={() => descargar(solicitud)} cerrar={reset} />}
    {error && <ErrorApi error={error} mensaje={error.status === 429 ? t('Espera antes de volver a exportar.') : mensajeError} />}
  </>

  function limpiarResultado() {
    if (!solicitud && !actual.current) reset()
  }

  return { mutate, reset: limpiarResultado, isSuccess, variables, ocupado, isPending: pendiente, aviso }
}
