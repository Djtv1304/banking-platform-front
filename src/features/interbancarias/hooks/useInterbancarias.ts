import { useCallback, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError } from '@/shared/api'
import { obtenerContextoAgencias } from '@/features/auth'
import {
  asignarTransito,
  cancelarOrden,
  consultarIntencion,
  crearOrden,
  descargarArchivoLote,
  devolverTransito,
  generarLote,
  listarInstituciones,
  listarMotivosRechazo,
  listarOrdenes,
  listarRecibidas,
  obtenerLoteRecibido,
  obtenerOrden,
  obtenerResolucion,
  recibirArchivo,
  recibirIndividual,
  registrarResultado,
  type FiltroRecibidas,
} from '@/features/interbancarias/api/interbancarias.api'
import {
  TAMANO_PAGINA_CURSOR,
  type AltaOrdenBody,
  type AsignarTransitoBody,
  type DevolverTransitoBody,
  type RecibidaIndividualBody,
  type ResultadoOrdenBody,
} from '@/features/interbancarias/api/interbancarias.contract'
import { claveParaOperacion, serializarEstable, sha256Hex } from '@/features/interbancarias/lib/idempotencia'
import { ordenEnCurso, trabajoEnCurso } from '@/features/interbancarias/lib/presentacion'

export const INTERBANCARIAS_KEY = ['interbancarias'] as const

/** Un 4xx (sin permiso, no encontrada, bandera apagada) no cambia por reintentar; un fallo de red o 5xx, una vez */
const reintentar = (fallos: number, error: Error) => fallos < 1 && !(error instanceof ApiError && error.status !== null && error.status < 500)

/** Seguimiento tras un 202: cada 4 s durante unos 2 minutos; luego queda el botón «Actualizar» */
const INTERVALO = 4000
const MAX_CONSULTAS = 30
const seguir = (enCurso: boolean, query: { state: { dataUpdateCount: number; error: unknown } }) => (enCurso && query.state.dataUpdateCount < MAX_CONSULTAS && !query.state.error ? INTERVALO : false)

/** Agencia operativa de la sesión: el backend la usa en todas las rutas interbancarias */
export function useAgenciaOperativa() {
  const contexto = useQuery({ queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal), retry: false })
  return { agencia: contexto.data?.idAgencia ?? null, cargando: contexto.isPending, error: contexto.error }
}

/**
 * Paginación por cursor de ID para TablaPaginada: se guarda el último ID de cada página visitada.
 * Hay página siguiente si la actual vino completa (100 filas). Cambiar `contexto` (agencia o filtros) vuelve al inicio.
 */
export function useCursor(contexto: string) {
  const [estado, setEstado] = useState({ contexto, cursores: [0], pagina: 1 })
  const vigente = estado.contexto === contexto ? estado : { contexto, cursores: [0], pagina: 1 }
  const desdeId = vigente.cursores[vigente.pagina - 1] ?? 0
  const cambiar = useCallback(
    (destino: number, ultimoId: number | null) =>
      setEstado((previo) => {
        const base = previo.contexto === contexto ? previo : { contexto, cursores: [0], pagina: 1 }
        const cursores = destino > base.pagina && ultimoId !== null ? [...base.cursores.slice(0, base.pagina), ultimoId] : base.cursores
        return { contexto, cursores, pagina: destino }
      }),
    [contexto],
  )
  return { pagina: vigente.pagina, desdeId, cambiar }
}

export const hayMas = (filas: readonly unknown[] | undefined) => (filas?.length ?? 0) >= TAMANO_PAGINA_CURSOR

/* ---------------- Consultas E7-14 ---------------- */

export const useInstituciones = (agencia: string | null) =>
  useQuery({
    queryKey: [...INTERBANCARIAS_KEY, agencia, 'instituciones'],
    queryFn: ({ signal }) => listarInstituciones(signal),
    enabled: agencia !== null,
    retry: reintentar,
    staleTime: 5 * 60_000,
  })

export const useMotivosRechazo = (agencia: string | null, habilitado: boolean) =>
  useQuery({
    queryKey: [...INTERBANCARIAS_KEY, agencia, 'motivos-rechazo'],
    queryFn: ({ signal }) => listarMotivosRechazo(signal),
    enabled: agencia !== null && habilitado,
    retry: reintentar,
    staleTime: 5 * 60_000,
  })

export const useOrdenes = (agencia: string | null, desdeId: number) =>
  useQuery({
    queryKey: [...INTERBANCARIAS_KEY, agencia, 'ordenes', desdeId],
    queryFn: ({ signal }) => listarOrdenes(desdeId, signal),
    enabled: agencia !== null,
    retry: reintentar,
    placeholderData: keepPreviousData,
  })

export const useOrden = (agencia: string | null, idOrden: number | null) =>
  useQuery({
    queryKey: [...INTERBANCARIAS_KEY, agencia, 'orden', idOrden],
    queryFn: ({ signal }) => obtenerOrden(idOrden as number, signal),
    enabled: agencia !== null && idOrden !== null,
    retry: reintentar,
    refetchInterval: (query) => seguir(!!query.state.data && ordenEnCurso(query.state.data), query),
  })

export const useIntencion = (agencia: string | null, idIntencion: string | null) =>
  useQuery({
    queryKey: [...INTERBANCARIAS_KEY, agencia, 'intencion', idIntencion],
    queryFn: ({ signal }) => consultarIntencion(idIntencion as string, signal),
    enabled: agencia !== null && idIntencion !== null,
    retry: reintentar,
    refetchInterval: (query) => {
      const d = query.state.data
      return seguir(!d || d.idOrden == null || trabajoEnCurso(d.estadoTrabajo), query)
    },
  })

/* ---------------- Consultas E7-15 ---------------- */

export const useLoteRecibido = (agencia: string | null, idLote: number | null) =>
  useQuery({
    queryKey: [...INTERBANCARIAS_KEY, agencia, 'lote-recibido', idLote],
    queryFn: ({ signal }) => obtenerLoteRecibido(idLote as number, signal),
    enabled: agencia !== null && idLote !== null,
    retry: reintentar,
    refetchInterval: (query) => seguir(trabajoEnCurso(query.state.data?.estadoRecuperacion), query),
  })

export const useRecibidas = (agencia: string | null, desdeId: number, filtro: FiltroRecibidas) =>
  useQuery({
    queryKey: [...INTERBANCARIAS_KEY, agencia, 'recibidas', desdeId, filtro],
    queryFn: ({ signal }) => listarRecibidas(desdeId, filtro, signal),
    enabled: agencia !== null,
    retry: reintentar,
    placeholderData: keepPreviousData,
  })

export const useResolucion = (agencia: string | null, idResolucion: number | null) =>
  useQuery({
    queryKey: [...INTERBANCARIAS_KEY, agencia, 'resolucion', idResolucion],
    queryFn: ({ signal }) => obtenerResolucion(idResolucion as number, signal),
    enabled: agencia !== null && idResolucion !== null,
    retry: reintentar,
    refetchInterval: (query) => {
      const d = query.state.data
      return seguir(!d || d.estado === 'Pendiente' || trabajoEnCurso(d.estadoTrabajo), query)
    },
  })

/* ---------------- Escrituras (Idempotency-Key estable ante respuestas inciertas) ---------------- */

/** `conservar`: la clave sigue disponible tras el éxito (el resultado en Revision solo se reactiva con la misma clave) */
async function conClave<T>(agencia: string, operacion: string, huella: string, ejecutar: (clave: string) => Promise<T>, conservar = false) {
  const { clave, cerrar } = claveParaOperacion(agencia, operacion, huella)
  try {
    const resultado = await ejecutar(clave)
    if (!conservar) cerrar()
    return resultado
  } catch (error) {
    cerrar(error)
    throw error
  }
}

const huellaDe = (cuerpo: unknown) => sha256Hex(serializarEstable(cuerpo))

function useInvalidar() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: INTERBANCARIAS_KEY })
}

export function useCrearOrden(agencia: string) {
  const invalidar = useInvalidar()
  return useMutation({
    mutationFn: async (body: AltaOrdenBody) => conClave(agencia, 'orden', await huellaDe(body), (clave) => crearOrden(body, clave)),
    onSettled: invalidar,
  })
}

export function useCancelarOrden() {
  const invalidar = useInvalidar()
  return useMutation({ mutationFn: (idOrden: number) => cancelarOrden(idOrden), onSettled: invalidar })
}

export function useGenerarLote(agencia: string) {
  const invalidar = useInvalidar()
  return useMutation({
    mutationFn: async (corte: string) => conClave(agencia, 'lote', await huellaDe({ corte }), (clave) => generarLote(corte, clave)),
    onSettled: invalidar,
  })
}

export function useRegistrarResultado(agencia: string, idOrden: number) {
  const invalidar = useInvalidar()
  return useMutation({
    mutationFn: async (body: ResultadoOrdenBody) =>
      conClave(agencia, `resultado:${idOrden}`, await huellaDe(body), (clave) => registrarResultado(idOrden, body, clave), true),
    onSettled: invalidar,
  })
}

export function useDescargarLote() {
  return useMutation({ mutationFn: (idLote: number) => descargarArchivoLote(idLote) })
}

export function useRecibirIndividual(agencia: string) {
  const invalidar = useInvalidar()
  return useMutation({
    mutationFn: async (body: RecibidaIndividualBody) =>
      conClave(agencia, 'recibida', await huellaDe(body), (clave) => recibirIndividual(body, clave)),
    onSettled: invalidar,
  })
}

export function useRecibirArchivo(agencia: string) {
  const invalidar = useInvalidar()
  return useMutation({
    mutationFn: async (archivo: File) =>
      conClave(agencia, 'recibidas-archivo', await sha256Hex(await archivo.arrayBuffer()), (clave) => recibirArchivo(archivo, clave)),
    onSettled: invalidar,
  })
}

export function useAsignarTransito(agencia: string, idRecibida: number) {
  const invalidar = useInvalidar()
  return useMutation({
    mutationFn: async (body: AsignarTransitoBody) =>
      conClave(agencia, `asignacion:${idRecibida}`, await huellaDe(body), (clave) => asignarTransito(idRecibida, body, clave)),
    onSettled: invalidar,
  })
}

export function useDevolverTransito(agencia: string, idRecibida: number) {
  const invalidar = useInvalidar()
  return useMutation({
    mutationFn: async (body: DevolverTransitoBody) =>
      conClave(agencia, `devolucion:${idRecibida}`, await huellaDe(body), (clave) => devolverTransito(idRecibida, body, clave)),
    onSettled: invalidar,
  })
}
