import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { listarArchivos, archivosClienteKey } from '@/features/clientes/api/archivos'
import { buscarClientes, getCliente } from '@/features/clientes/api/clientes.api'
import type { ParametrosBusqueda } from '@/features/clientes/api/clientes.contract'

/*
 * Consultas de clientes (C-03). Los datos cambian con cada registro o edición, así que no se
 * guardan por sesión como los catálogos: se piden de nuevo al volver a la pantalla.
 * Llegan enmascarados y la caché es solo en memoria (nada se persiste en el navegador).
 */

/** CLI-03 · Sin filtro (`null`) no se consulta. Al cambiar de página se mantiene la anterior a la vista */
export const useBuscarClientes = (params: ParametrosBusqueda | null, refrescarAlVolver = false) =>
  useQuery({
    queryKey: ['clientes', 'busqueda', params],
    queryFn: ({ signal }) => buscarClientes(params as ParametrosBusqueda, signal),
    enabled: params !== null,
    placeholderData: keepPreviousData,
    refetchOnMount: refrescarAlVolver ? 'always' : undefined,
    staleTime: refrescarAlVolver ? 0 : undefined,
  })

/** CLI-04 · Sin reintento: un 404 se muestra en cuanto llega */
export const clienteDetalleKey = (idCliente: number | undefined) => ['clientes', 'detalle', idCliente] as const

export const useCliente = (idCliente: number | undefined) =>
  useQuery({
    queryKey: clienteDetalleKey(idCliente),
    queryFn: ({ signal }) => getCliente(idCliente as number, signal),
    enabled: idCliente !== undefined,
    retry: false,
  })

export const useArchivosCliente = (idCliente: number, enabled = true) =>
  useQuery({
    queryKey: archivosClienteKey(idCliente),
    queryFn: ({ signal }) => listarArchivos(idCliente, signal),
    enabled,
    retry: false,
    gcTime: 0,
  })
