import { z } from 'zod'

import { aceptadaSchema, ApiError, apiClient } from '@/shared/api'
import {
  cargoSchema,
  encargoSchema,
  ocupacionSchema,
  organigramaSchema,
  ORGANIGRAMA_ENDPOINTS as URL,
  unidadSchema,
  type CargoAlta,
  type CargoCambio,
  type EncargoAlta,
  type OcupacionAlta,
  type UnidadAlta,
  type UnidadCambio,
} from '@/features/organizacion/api/organigrama.contract'

export function validar<T>(schema: z.ZodType<T>, { data, status }: { data: unknown; status: number }) {
  const result = schema.safeParse(data)
  if (!result.success) throw new ApiError('No pudimos leer la respuesta del servidor.', status, 'respuesta_invalida')
  return result.data
}

export const obtenerOrganigrama = async (fecha: string, signal?: AbortSignal) =>
  validar(organigramaSchema, await apiClient.get<unknown>(URL.organigrama, { params: { fecha }, signal }))

export const crearUnidad = async (body: UnidadAlta) => validar(unidadSchema, await apiClient.post<unknown>(URL.unidades, body))
export const editarUnidad = async (id: number, body: UnidadCambio) => validar(unidadSchema, await apiClient.put<unknown>(URL.unidad(id), body))
export const crearCargo = async (body: CargoAlta) => validar(cargoSchema, await apiClient.post<unknown>(URL.cargos, body))
export const editarCargo = async (id: number, body: CargoCambio) => validar(cargoSchema, await apiClient.put<unknown>(URL.cargo(id), body))
export const crearOcupacion = async (body: OcupacionAlta) => validar(ocupacionSchema, await apiClient.post<unknown>(URL.ocupaciones, body))
export const cerrarOcupacion = async (id: number, hasta: string) => validar(ocupacionSchema, await apiClient.patch<unknown>(URL.ocupacion(id), { hasta }))

export const listarEncargos = async (signal?: AbortSignal) => validar(z.array(encargoSchema), await apiClient.get<unknown>(URL.encargos, { signal }))
export const listarAvisosEncargo = async (signal?: AbortSignal) => validar(z.array(encargoSchema), await apiClient.get<unknown>(URL.avisos, { signal }))
/** No crea el encargo: lo deja pendiente de otro administrador (202, cola de aprobaciones). */
export async function solicitarEncargo(body: EncargoAlta) {
  const respuesta = await apiClient.post<unknown>(URL.encargos, body)
  if (respuesta.status !== 202) throw new ApiError('El servidor no confirmó una solicitud pendiente. Consulta el estado antes de repetir.', respuesta.status, 'respuesta_invalida')
  return validar(aceptadaSchema, respuesta)
}
export const revocarEncargo = async (id: number) => validar(encargoSchema, await apiClient.post<unknown>(URL.revocar(id)))
