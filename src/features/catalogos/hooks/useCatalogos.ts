import { useMutation, useQuery, useQueryClient, type UseQueryOptions } from '@tanstack/react-query'

import {
  actualizarRegistroCatalogo,
  crearRegistroCatalogo,
  crearTasaInteres,
  eliminarRegistroCatalogo,
  getActividadesEconomicas,
  getAgencias,
  getCanales,
  getCatalogosAdministrables,
  getComisiones,
  getCiudades,
  getDenominaciones,
  getMotivosEstadoTarjeta,
  getPaises,
  getProductos,
  getRedes,
  getRegistrosCatalogo,
  pedirConfirmacion,
  getSeguros,
  getSistemasAmortizacion,
  getTasasInteres,
  getTiposAntecedente,
  getTiposCredito,
  getTiposMovimientoCaja,
} from '@/features/catalogos/api/catalogos.api'
import type { Confirmacion, TipoProducto, TipoTarjeta, ValorCampo } from '@/features/catalogos/api/catalogos.contract'

/*
 * Catálogos con caché por sesión (F-09).
 *
 * Los catálogos casi no cambian (se mantienen por semilla, F-07): cada uno se pide una sola vez y
 * se reutiliza en todos los formularios. La caché vive en memoria y dura lo que dura la sesión:
 * el login y el logout terminan en una carga completa de la página (redirecciones de WorkOS),
 * que la vacía.
 *
 * Mientras cargan, o si fallan, `data` es `[]`: los formularios pueden usar `data.map(...)` sin
 * comprobar `undefined`. `isLoading` e `isError` siguen disponibles para mostrar el estado.
 */

const POR_SESION = { staleTime: Infinity, gcTime: Infinity } as const
const CON_VIGENCIA = { staleTime: 60_000, refetchInterval: 60_000, refetchOnMount: 'always' } as const

const VACIO: never[] = []

function useCatalogo<T>(options: UseQueryOptions<T[]>) {
  const query = useQuery({ ...POR_SESION, ...options })
  return { ...query, data: query.data ?? (VACIO as T[]) }
}

export const usePaises = () => useCatalogo({
  ...CON_VIGENCIA,
  queryKey: ['catalogos', 'paises'],
  queryFn: getPaises,
})

/** Ciudades de un país (vacío hasta elegir el país) */
export const useCiudades = (codigoPais: string | undefined) =>
  useCatalogo({
    ...CON_VIGENCIA,
    queryKey: ['catalogos', 'ciudades', codigoPais],
    queryFn: () => getCiudades(codigoPais as string),
    enabled: !!codigoPais,
  })

/** Solo activas (las filtra el backend) */
export const useActividadesEconomicas = () =>
  useCatalogo({ ...CON_VIGENCIA, queryKey: ['catalogos', 'actividades-economicas'], queryFn: getActividadesEconomicas })

export const useTiposAntecedente = () =>
  useCatalogo({ ...CON_VIGENCIA, queryKey: ['catalogos', 'tipos-antecedente'], queryFn: getTiposAntecedente })

export const useMotivosEstadoTarjeta = () =>
  useCatalogo({ ...CON_VIGENCIA, queryKey: ['catalogos', 'motivos-estado-tarjeta'], queryFn: getMotivosEstadoTarjeta })

export const useDenominaciones = () =>
  useCatalogo({ queryKey: ['catalogos', 'denominaciones'], queryFn: getDenominaciones })

/** CAT-06 para selección de agencias activas. Los consumidores conservan compatibilidad con respuestas anteriores. */
export const useAgencias = () => useCatalogo({ queryKey: ['catalogos', 'agencias'], queryFn: getAgencias })

/**
 * Sin `tipo`, todos los productos activos; con `tipo`, solo los de ese tipo. Con `tipoTarjeta`, solo
 * los subproductos de tarjeta de ese tipo: al cambiarlo en el formulario de emisión cambia la clave
 * y se cargan (una vez por sesión) las opciones congruentes.
 */
export const useProductos = (tipo?: TipoProducto, tipoTarjeta?: TipoTarjeta, idCliente?: number) =>
  useCatalogo({
    queryKey: ['catalogos', 'productos', tipo ?? 'todos', tipoTarjeta ?? 'todas', idCliente ?? 'sin-cliente'],
    queryFn: () => getProductos(tipo, tipoTarjeta, idCliente),
  })

export const useRedes = () => useCatalogo({ queryKey: ['catalogos', 'redes'], queryFn: getRedes })

export const useCanales = () => useCatalogo({ queryKey: ['catalogos', 'canales'], queryFn: getCanales })

export const useTiposCredito = () =>
  useCatalogo({ queryKey: ['catalogos', 'tipos-credito'], queryFn: getTiposCredito })

export const useTiposMovimientoCaja = () =>
  useCatalogo({ queryKey: ['catalogos', 'tipos-movimiento-caja'], queryFn: getTiposMovimientoCaja })

export const useSistemasAmortizacion = () =>
  useCatalogo({ ...CON_VIGENCIA, queryKey: ['catalogos', 'sistemas-amortizacion'], queryFn: getSistemasAmortizacion })

const CLAVE_TASAS = ['catalogos', 'tasas-interes'] as const

/** Las tasas sí cambian (las crea el ADMIN): no se guardan por sesión, se invalidan al crear */
export function useTasasInteres(idTipoCredito?: number) {
  const query = useQuery({
    queryKey: [...CLAVE_TASAS, idTipoCredito ?? 'todas'],
    queryFn: () => getTasasInteres(idTipoCredito),
  })
  return { ...query, data: query.data ?? (VACIO as Awaited<ReturnType<typeof getTasasInteres>>) }
}

/** Sin reintento: una escritura no se repite sola */
export function useCrearTasaInteres() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: crearTasaInteres,
    retry: false,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CLAVE_TASAS }),
  })
}

export const useCatalogosAdministrables = () =>
  useCatalogo({ ...CON_VIGENCIA, queryKey: ['catalogos', 'administracion', 'descriptores-v3'], queryFn: getCatalogosAdministrables })

/** Sin caché por sesión: el ADMIN los cambia */
export function useRegistrosCatalogo(clave: string | null) {
  const query = useQuery({
    queryKey: ['catalogos', 'administracion', clave],
    queryFn: () => getRegistrosCatalogo(clave ?? ''),
    enabled: clave !== null,
  })
  return { ...query, data: query.data ?? (VACIO as Awaited<ReturnType<typeof getRegistrosCatalogo>>) }
}

/** Al guardar se refrescan todos los catálogos: los formularios del resto de la app los usan */
export function useActualizarRegistroCatalogo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ clave, id, body }: { clave: string; id: string; body: Record<string, ValorCampo> }) =>
      actualizarRegistroCatalogo(clave, id, body),
    retry: false,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['catalogos'] }),
  })
}

/** Cambian desde Catálogos: sin caché por sesión (se invalidan con ['catalogos']) */
export function useComisiones() {
  const query = useQuery({ queryKey: ['catalogos', 'comisiones'], queryFn: getComisiones })
  return { ...query, data: query.data ?? (VACIO as Awaited<ReturnType<typeof getComisiones>>) }
}

export function useSeguros() {
  const query = useQuery({ queryKey: ['catalogos', 'seguros'], queryFn: getSeguros })
  return { ...query, data: query.data ?? (VACIO as Awaited<ReturnType<typeof getSeguros>>) }
}

export function useCrearRegistroCatalogo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ clave, body, confirmacion }: { clave: string; body: Record<string, ValorCampo>; confirmacion?: Confirmacion }) =>
      crearRegistroCatalogo(clave, body, confirmacion),
    retry: false,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['catalogos'] }),
  })
}

export function useEliminarRegistroCatalogo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ clave, id, confirmacion }: { clave: string; id: string; confirmacion?: Confirmacion }) =>
      eliminarRegistroCatalogo(clave, id, confirmacion),
    retry: false,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['catalogos'] }),
  })
}

/** Pide un código nuevo cada vez que se abre la confirmación (sin caché) */
export function useCodigoConfirmacion(clave: string, activo: boolean) {
  return useQuery({
    queryKey: ['catalogos', 'confirmacion', clave],
    queryFn: () => pedirConfirmacion(clave),
    enabled: activo,
    gcTime: 0,
    staleTime: 0,
    retry: false,
  })
}
