import { apiClient } from '@/shared/api'
import {
  altaMiembroSchema,
  anulacionSchema,
  ceseSchema,
  gobiernoSchema,
  GOBIERNO_ENDPOINTS as URL,
  organoSchema,
  type CeseAlta,
  type DignidadAlta,
  type MiembroAlta,
  type OrganoAlta,
} from '@/features/organizacion/api/gobierno.contract'
import { validar } from '@/features/organizacion/api/organigrama.api'

export const obtenerGobierno = async (fecha: string, signal?: AbortSignal) =>
  validar(gobiernoSchema, await apiClient.get<unknown>(URL.gobierno, { params: { fecha }, signal }))

export const crearOrgano = async (body: OrganoAlta) => validar(organoSchema, await apiClient.post<unknown>(URL.organos, body))
export const registrarMiembro = async (body: MiembroAlta) => validar(altaMiembroSchema, await apiClient.post<unknown>(URL.miembros, body))
export const registrarCese = async (id: number, body: CeseAlta) => validar(ceseSchema, await apiClient.post<unknown>(URL.cese(id), body))
export const anularMiembro = async (id: number, body: { motivo: string; version: number }) => validar(anulacionSchema, await apiClient.post<unknown>(URL.anulacion(id), body))
export const anotarRegistro = async (id: number, body: { fechaRegistro: string; version: number }) => validar(altaMiembroSchema, await apiClient.post<unknown>(URL.registro(id), body))
export const designar = async (id: number, body: DignidadAlta) => validar(altaMiembroSchema, await apiClient.post<unknown>(URL.dignidades(id), body))
export const cesarDignidad = async (id: number, body: { hasta: string; version: number }) => validar(altaMiembroSchema, await apiClient.post<unknown>(URL.ceseDignidad(id), body))
