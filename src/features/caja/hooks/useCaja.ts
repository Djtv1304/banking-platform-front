import { keepPreviousData, queryOptions, skipToken, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, toApiError } from '@/shared/api'
import {
  abrirJornada,
  autorizarCuadre,
  cambiarEstadoCaja,
  cancelarDevolucion,
  cerrarJornada,
  confirmarDevolucion,
  confirmarDotacion,
  generarCuadre,
  listarAutorizadoresDotacion,
  listarBovedasAgencia,
  listarCajasFisicas,
  listarDotaciones,
  listarJornadasAbiertas,
  listarSolicitudesDevolucion,
  listarSolicitudesDotacion,
  obtenerFinDeDia,
  listarTiposPropiosCuenta,
  listarUltimosMovimientos,
  obtenerCertificadosVentanilla,
  obtenerCuadre,
  obtenerJornadaActual,
  operacionSinConfirmar,
  rechazarDotacion,
  registrarConteo,
  solicitarDevolucion,
  solicitarDotacion,
} from '@/features/caja/api/caja.api'
import type { Conteo, Jornada, PiezaDotacion, SolicitarDevolucion, SolicitarDotacion, SolicitudDevolucion } from '@/features/caja/api/caja.contract'
import { estadoDevolucion, olvidarDevolucion, recordarDevolucion } from '@/features/caja/lib/cuadre'

export const CAJA_KEY = ['caja'] as const

/** Cuántas operaciones muestra el inicio de ventanilla */
export const ULTIMAS_OPERACIONES = 10

/** Un 4xx (sin permiso, no vinculado, inexistente) no se arregla reintentando */
const reintentar = (fallos: number, error: Error) =>
  fallos < 1 && !(error instanceof ApiError && error.status !== null && error.status < 500)

/* El efectivo de la ventanilla cambia con cada operación: nada se reutiliza entre visitas */
const SIEMPRE_FRESCO = { staleTime: 0, retry: reintentar } as const

/** CAJ-04 · `data` es `null` cuando el cajero no tiene jornada abierta */
export const useJornadaActual = (habilitado: boolean) =>
  useQuery({
    ...SIEMPRE_FRESCO,
    queryKey: [...CAJA_KEY, 'jornada-actual'],
    queryFn: ({ signal }) => obtenerJornadaActual(signal),
    enabled: habilitado,
  })

export const CERTIFICADOS_KEY = [...CAJA_KEY, 'certificados'] as const

/** E7-10 · Tope del aporte y redención por pagar; cambia con cada operación de la cuenta */
export const useCertificadosVentanilla = (idCuenta: number) =>
  useQuery({
    ...SIEMPRE_FRESCO,
    queryKey: [...CERTIFICADOS_KEY, idCuenta],
    queryFn: ({ signal }) => obtenerCertificadosVentanilla(idCuenta, signal),
  })

/** PAR-I04 · Tipos de transacción propios que la cuenta admite en ventanilla */
export const useTiposPropiosCuenta = (idCuenta: number | null) =>
  useQuery({
    ...SIEMPRE_FRESCO,
    queryKey: [...CAJA_KEY, 'tipos-propios', idCuenta],
    queryFn: idCuenta === null ? skipToken : ({ signal }) => listarTiposPropiosCuenta(idCuenta, signal),
  })

/** CAJ-01 · Solo hace falta mientras no hay jornada abierta */
export const useCajasFisicas = (habilitado: boolean) =>
  useQuery({
    ...SIEMPRE_FRESCO,
    queryKey: [...CAJA_KEY, 'cajas-fisicas'],
    queryFn: ({ signal }) => listarCajasFisicas(signal),
    enabled: habilitado,
  })

/** CAJ-08 */
export const useDotaciones = (idJornada: number | null) =>
  useQuery({
    ...SIEMPRE_FRESCO,
    queryKey: [...CAJA_KEY, 'dotaciones', idJornada],
    queryFn: ({ signal }) => listarDotaciones(idJornada as number, signal),
    enabled: idJornada !== null,
  })

/** CAJ-12 · Una página de la jornada, ordenada por fecha descendente; al cambiar de página se conserva la anterior */
export const useUltimosMovimientos = (idJornada: number | null, page = 1) =>
  useQuery({
    ...SIEMPRE_FRESCO,
    queryKey: [...CAJA_KEY, 'movimientos', idJornada, ULTIMAS_OPERACIONES, page],
    queryFn: ({ signal }) => listarUltimosMovimientos(idJornada as number, ULTIMAS_OPERACIONES, signal, page),
    enabled: idJornada !== null,
    placeholderData: keepPreviousData,
  })

/**
 * CAJ-03 · Sin reintento automático. Al terminar, o si el resultado es incierto, se vuelve a pedir la
 * jornada actual: es la fuente de verdad de si quedó abierta.
 */
export function useAbrirJornada() {
  const cache = useQueryClient()
  const refrescar = () => cache.invalidateQueries({ queryKey: CAJA_KEY })
  return useMutation({
    mutationFn: abrirJornada,
    retry: false,
    onSuccess: refrescar,
    onError: (error) => {
      const e = error instanceof ApiError ? error : null
      if (operacionSinConfirmar(error) || e?.code === 'CAJERO_YA_TIENE_JORNADA_ABIERTA') void refrescar()
      else if (e?.code === 'CAJA_EN_USO' || e?.code === 'CAJA_INACTIVA' || e?.code === 'CAJA_FISICA_NO_ENCONTRADA') {
        void cache.invalidateQueries({ queryKey: [...CAJA_KEY, 'cajas-fisicas'] })
      }
    },
  })
}

/** Activar o desactivar una ventanilla (ADMIN). Sin reintento; al terminar se vuelve a pedir la lista de cajas. */
export function useCambiarEstadoCaja(idCajaFisica: number) {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: (cambio: { activa: boolean; motivo?: string }) => cambiarEstadoCaja(idCajaFisica, cambio),
    retry: false,
    onSettled: () => cache.invalidateQueries({ queryKey: CAJA_KEY }),
  })
}

/** Solicitudes de dotación de la jornada; se refrescan al volver a la pestaña por si el supervisor ya resolvió */
export const useSolicitudesDotacion = (idJornada: number) =>
  useQuery({
    ...SIEMPRE_FRESCO,
    queryKey: [...CAJA_KEY, 'solicitudes-dotacion', idJornada],
    queryFn: ({ signal }) => listarSolicitudesDotacion(idJornada, signal),
  })

/** Solo se piden al abrir el formulario de la solicitud */
export const useAutorizadoresDotacion = (idJornada: number, habilitado: boolean) =>
  useQuery({
    ...SIEMPRE_FRESCO,
    queryKey: [...CAJA_KEY, 'autorizadores-dotacion', idJornada],
    queryFn: ({ signal }) => listarAutorizadoresDotacion(idJornada, signal),
    enabled: habilitado,
  })

export const useBovedasAgencia = (idAgencia: string, habilitado: boolean) =>
  useQuery({
    ...SIEMPRE_FRESCO,
    queryKey: [...CAJA_KEY, 'bovedas', idAgencia],
    queryFn: ({ signal }) => listarBovedasAgencia(idAgencia, signal),
    enabled: habilitado,
  })

/** Sin reintento automático: el reintento lo hace el cajero con la misma clave de idempotencia */
export function useSolicitarDotacion(idJornada: number) {
  const cache = useQueryClient()
  const refrescar = () => cache.invalidateQueries({ queryKey: [...CAJA_KEY, 'solicitudes-dotacion', idJornada] })
  return useMutation({
    mutationFn: ({ solicitud, clave }: { solicitud: SolicitarDotacion; clave: string }) => solicitarDotacion(idJornada, solicitud, clave),
    retry: false,
    onSuccess: refrescar,
    onError: (error) => {
      if (operacionSinConfirmar(error)) void refrescar()
    },
  })
}

/** CAJ-02 · Jornadas abiertas de la agencia del supervisor */
/** E7-12 · Fin de día de una agencia; `fecha` vacía es el día contable en curso */
export const useFinDeDia = (idAgencia: string | null, fecha: string) =>
  useQuery({
    ...SIEMPRE_FRESCO,
    queryKey: [...CAJA_KEY, 'fin-de-dia', idAgencia, fecha],
    queryFn: ({ signal }) => obtenerFinDeDia(idAgencia ?? '', fecha || undefined, signal),
    enabled: !!idAgencia,
  })

/** Por agencia operativa: otra agencia es otra consulta. Sin agencia no se consulta (nunca todas a la vez). */
export const opcionesJornadasAbiertas = (idAgencia: string | null) =>
  queryOptions({
    ...SIEMPRE_FRESCO,
    queryKey: [...CAJA_KEY, 'jornadas-abiertas', idAgencia],
    queryFn: idAgencia ? ({ signal }) => listarJornadasAbiertas(idAgencia, signal) : skipToken,
  })

export const useJornadasAbiertas = (idAgencia: string | null) => useQuery(opcionesJornadasAbiertas(idAgencia))

/** Las solicitudes de cada jornada abierta: el backend no tiene una consulta por agencia */
/** Devoluciones de caja a bóveda que cada jornada asignó a quien consulta (el backend filtra por sesión) */
export const useDevolucionesPorJornada = (jornadas: readonly Jornada[]) =>
  useQueries({
    queries: jornadas.map((jornada) => ({
      ...SIEMPRE_FRESCO,
      queryKey: [...CAJA_KEY, 'devoluciones-por-recibir', jornada.idJornadaCaja],
      queryFn: async ({ signal }: { signal: AbortSignal }) => ({ idJornada: jornada.idJornadaCaja, solicitudes: await listarSolicitudesDevolucion(jornada.idJornadaCaja, signal) }),
    })),
  })

export const useSolicitudesPorJornada = (jornadas: readonly Jornada[]) =>
  useQueries({
    queries: jornadas.map((jornada) => ({
      ...SIEMPRE_FRESCO,
      queryKey: [...CAJA_KEY, 'solicitudes-dotacion', jornada.idJornadaCaja],
      queryFn: ({ signal }: { signal: AbortSignal }) => listarSolicitudesDotacion(jornada.idJornadaCaja, signal),
    })),
  })

/**
 * Confirmar y rechazar no se reintentan solos. Al terminar, o si el resultado es incierto, se vuelven a
 * pedir las solicitudes: son la fuente de verdad de cómo quedó cada una.
 */
function useResolverDotacion<V, R>(resolver: (variables: V) => Promise<R>) {
  const cache = useQueryClient()
  const refrescar = () => cache.invalidateQueries({ queryKey: [...CAJA_KEY, 'solicitudes-dotacion'] })
  return useMutation({ mutationFn: resolver, retry: false, onSettled: refrescar })
}

export const useConfirmarDotacion = () => useResolverDotacion((idSolicitud: number) => confirmarDotacion(idSolicitud))

export const useRechazarDotacion = () =>
  useResolverDotacion(({ idSolicitud, motivo }: { idSolicitud: number; motivo: string }) => rechazarDotacion(idSolicitud, motivo))

/* ── Cuadre y cierre (E7-09) ─────────────────────────────────────────── */

/** CAJ-14 · `data` es `null` mientras la jornada no tiene cuadre */
export const useCuadre = (idJornada: number) =>
  useQuery({
    ...SIEMPRE_FRESCO,
    queryKey: [...CAJA_KEY, 'cuadre', idJornada],
    queryFn: ({ signal }) => obtenerCuadre(idJornada, signal),
  })

/**
 * Las escrituras del cuadre no se reintentan solas. Al terminar, bien o mal, se vuelve a pedir todo lo de la
 * ventanilla: el cuadre del back dice en qué paso quedó y el cierre cambia la jornada actual.
 */
function useEscrituraCuadre<V, R>(escribir: (variables: V) => Promise<R>) {
  const cache = useQueryClient()
  return useMutation({ mutationFn: escribir, retry: false, onSettled: () => cache.invalidateQueries({ queryKey: CAJA_KEY }) })
}

export const useGenerarCuadre = (idJornada: number) => useEscrituraCuadre(() => generarCuadre(idJornada))

export const useRegistrarConteo = (idJornada: number) =>
  useEscrituraCuadre(({ conteo, desglose }: { conteo: Conteo; desglose: readonly PiezaDotacion[] }) => registrarConteo(idJornada, conteo, desglose))

/** Cómo va la devolución del cuadre; se refresca al volver a la pestaña por si el supervisor ya la confirmó */
export const useDevolucion = (idJornada: number, idCuadre: number | null) =>
  useQuery({
    ...SIEMPRE_FRESCO,
    queryKey: [...CAJA_KEY, 'devolucion', idJornada, idCuadre],
    queryFn: async ({ signal }) => estadoDevolucion(idCuadre as number, await listarSolicitudesDevolucion(idJornada, signal)),
    enabled: idCuadre !== null,
  })

export const useSolicitarDevolucion = (idJornada: number, idCuadre: number) =>
  useEscrituraCuadre(async ({ solicitud, clave }: { solicitud: SolicitarDevolucion; clave: string }) => {
    await solicitarDevolucion(idJornada, solicitud, clave)
    recordarDevolucion(idCuadre)
  })

export const useCancelarDevolucion = (idJornada: number, idCuadre: number) =>
  useEscrituraCuadre(async (clave: string) => {
    await cancelarDevolucion(idJornada, clave)
    olvidarDevolucion(idCuadre)
  })

export const useCerrarJornada = (idJornada: number, idCuadre: number | null) =>
  useEscrituraCuadre(async () => {
    try {
      return await cerrarJornada(idJornada)
    } catch (error) {
      if (idCuadre !== null && toApiError(error).code === 'EFECTIVO_NO_DEVUELTO') olvidarDevolucion(idCuadre)
      throw error
    }
  })

/* ── El supervisor resuelve los cierres de su agencia ────────────────── */

/** Cuadre y devoluciones pendientes de cada jornada abierta: el backend no tiene una consulta por agencia */
export const useCierresPorJornada = (jornadas: readonly Jornada[]) =>
  useQueries({
    queries: jornadas.map(({ idJornadaCaja }) => ({
      ...SIEMPRE_FRESCO,
      queryKey: [...CAJA_KEY, 'cierre-supervisor', idJornadaCaja],
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const [cuadre, devoluciones] = await Promise.all([obtenerCuadre(idJornadaCaja, signal), listarSolicitudesDevolucion(idJornadaCaja, signal)])
        return { idJornada: idJornadaCaja, cuadre, devoluciones }
      },
    })),
  })

export const useConfirmarDevolucion = () =>
  useEscrituraCuadre(({ idJornada, solicitud }: { idJornada: number; solicitud: SolicitudDevolucion }) => confirmarDevolucion(idJornada, solicitud))

export const useAutorizarCuadre = () =>
  useEscrituraCuadre(({ idJornada, observaciones }: { idJornada: number; observaciones: string }) => autorizarCuadre(idJornada, observaciones))
