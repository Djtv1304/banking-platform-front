import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { hasAnyRole, obtenerContextoAgencias, useAuthStore } from '@/features/auth'
import { cargarValores, consultarValores, crearSerie, listarSeries } from '@/features/parametros/api/series.api'
import {
  SERIES_ROLES,
  VALORES_POR_PAGINA_MAXIMO,
  type CargaValores,
  type FiltroValores,
  type ValorNuevo,
  type ValorSerie,
} from '@/features/parametros/api/series.contract'

const SERIES = ['parametros', 'series'] as const
/** Páginas que se leen para mostrar qué valores cambian; un rango más amplio se confirma sin el detalle */
const PAGINAS_COMPARACION = 5

export function useSeries() {
  return useQuery({ queryKey: [...SERIES, 'lista'], queryFn: ({ signal }) => listarSeries(signal), retry: false })
}

/** ADMIN crea y carga, y solo desde la Matriz; las oficiales, además, con el permiso de plataforma */
export function useEdicionSeries() {
  const esAdmin = useAuthStore((s) => hasAnyRole(s.user?.roles ?? [], SERIES_ROLES.editar))
  const esPlataforma = !!useAuthStore((s) => s.user?.administradorPlataforma)
  const contexto = useQuery({ queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal), enabled: esAdmin })
  const puedeEditar = esAdmin && contexto.data?.agenciaEsMatriz === true
  return { puedeEditar, puedeEditarOficiales: puedeEditar && esPlataforma, fueraDeMatriz: esAdmin && contexto.isSuccess && !puedeEditar }
}

export function useValoresSerie(codigo: string, filtro: FiltroValores) {
  return useQuery({
    queryKey: [...SERIES, codigo, 'valores', filtro],
    queryFn: ({ signal }) => consultarValores(codigo, filtro, signal),
    placeholderData: keepPreviousData,
    retry: false,
  })
}

/** Valores vigentes entre la primera y la última fecha de la carga; `null` si son demasiados para compararlos */
export function useValoresVigentes(codigo: string, nuevos: readonly ValorNuevo[], activa: boolean) {
  const fechas = nuevos.map((v) => v.fecha).sort((a, b) => a.localeCompare(b))
  const desde = fechas[0]
  const hasta = fechas.at(-1)
  return useQuery({
    queryKey: [...SERIES, codigo, 'comparacion', desde, hasta],
    enabled: activa,
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const vigentes: ValorSerie[] = []
      for (let page = 1; page <= PAGINAS_COMPARACION; page++) {
        const pagina = await consultarValores(codigo, { desde, hasta, page, pageSize: VALORES_POR_PAGINA_MAXIMO }, signal)
        vigentes.push(...pagina.items)
        if (vigentes.length >= pagina.total || pagina.items.length === 0) return vigentes
      }
      return null
    },
  })
}

export function useCrearSerie() {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: crearSerie, onSettled: () => queryClient.invalidateQueries({ queryKey: SERIES }) })
}

export function useCargarValores(codigo: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (carga: CargaValores) => cargarValores(codigo, carga),
    onSettled: () => queryClient.invalidateQueries({ queryKey: SERIES }),
  })
}
