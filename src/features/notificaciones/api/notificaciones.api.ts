import { apiClient } from '@/shared/api'
import {
  clientesEncontradosSchema,
  detalleEnvioSchema,
  paginaEnviosSchema,
  type FiltrosEnvios,
} from '@/features/notificaciones/api/notificaciones.contract'

const BASE = '/api/v1/notificaciones/envios'

/** Los filtros vacíos no se envían. */
export async function listarEnvios(filtros: FiltrosEnvios, page: number, pageSize: number) {
  const elegidos = Object.fromEntries(Object.entries(filtros).filter(([, valor]) => valor !== ''))
  const { data } = await apiClient.get(BASE, { params: { ...elegidos, page, pageSize } })
  return paginaEnviosSchema.parse(data)
}

export async function obtenerEnvio(idEnvio: number) {
  const { data } = await apiClient.get(`${BASE}/${idEnvio}`)
  return detalleEnvioSchema.parse(data)
}

/** CLI-03 · el nombre va en el cuerpo, nunca en la URL. */
export async function buscarClientes(nombre: string, signal?: AbortSignal) {
  const { data } = await apiClient.post('/api/v1/clientes/busqueda', { nombre, page: 1, pageSize: 10 }, { signal })
  return clientesEncontradosSchema.parse(data)
}
