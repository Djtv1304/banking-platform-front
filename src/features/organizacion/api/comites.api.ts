import { apiClient } from '@/shared/api'
import {
  altaIntegranteSchema,
  anulacionIntegranteSchema,
  comiteSchema,
  comitesSchema,
  COMITES_ENDPOINTS as URL,
  personalSchema,
  type ComiteAlta,
  type IntegranteAlta,
  type SalidaAlta,
} from '@/features/organizacion/api/comites.contract'
import { validar } from '@/features/organizacion/api/organigrama.api'

export const obtenerComites = async (fecha: string, signal?: AbortSignal) =>
  validar(comitesSchema, await apiClient.get<unknown>(URL.comites, { params: { fecha }, signal }))

export const crearComite = async (body: ComiteAlta) => validar(comiteSchema, await apiClient.post<unknown>(URL.comites, body))
export const agregarIntegrante = async (idComite: number, body: IntegranteAlta) => validar(altaIntegranteSchema, await apiClient.post<unknown>(URL.integrantes(idComite), body))
export const registrarSalida = async (id: number, body: SalidaAlta) => validar(altaIntegranteSchema, await apiClient.post<unknown>(URL.cese(id), body))
export const anularIntegrante = async (id: number, body: { motivo: string; version: number }) => validar(anulacionIntegranteSchema, await apiClient.post<unknown>(URL.anulacion(id), body))
export const buscarPersonal = async (q: string, signal?: AbortSignal) => validar(personalSchema, await apiClient.get<unknown>(URL.personal, { params: { q }, signal }))
