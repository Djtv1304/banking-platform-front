import { z } from 'zod'

import {
  detalleAlertaGestionSchema,
  paginaAlertasGestionSchema,
  pendientesSchema,
  reglaGestionSchema,
  responsableSchema,
  type AccionAlerta,
  type EntradaRegla,
  type Responsable,
} from '@/features/alertas-gestion/api/alertas-gestion.contract'
import type { ParametrosAlertas } from '@/features/alertas-gestion/lib/filtros'
import { aceptadaSchema, apiClient } from '@/shared/api'

const ALERTAS = '/api/v1/notificaciones/alertas-negocio'
const REGLAS = '/api/v1/notificaciones/reglas-negocio'

const idResponsable = ({ tipo, id }: Pick<Responsable, 'tipo' | 'id'>) =>
  tipo === 'usuario' ? { idUsuarioResponsable: id } : { idCargoResponsable: id }

export async function listarAlertasGestion(params: ParametrosAlertas, signal?: AbortSignal) {
  const { data } = await apiClient.get(ALERTAS, { params, signal })
  return paginaAlertasGestionSchema.parse(data)
}

export async function obtenerAlertaGestion(idAlerta: number, signal?: AbortSignal) {
  const { data } = await apiClient.get(`${ALERTAS}/${idAlerta}`, { signal })
  return detalleAlertaGestionSchema.parse(data)
}

/** Lo que espera a quien consulta, también si es ADMIN o SUPERVISOR. */
export async function contarPendientes(signal?: AbortSignal) {
  const { data } = await apiClient.get(`${ALERTAS}/pendientes`, { signal })
  return pendientesSchema.parse(data).total
}

export async function buscarResponsables(q: string, signal?: AbortSignal) {
  const { data } = await apiClient.get(`${ALERTAS}/responsables`, { params: { q }, signal })
  return z.array(responsableSchema).parse(data)
}

/** El comentario viaja solo en el cuerpo. Uno opcional vacío se omite: el servidor no admite "". */
export async function cambiarAlerta(idAlerta: number, cambio: AccionAlerta) {
  const cuerpo = {
    version: cambio.version,
    ...(cambio.accion === 'reasignar' ? idResponsable(cambio.responsable) : {}),
    ...(cambio.accion !== 'tomar' && cambio.comentario ? { comentario: cambio.comentario } : {}),
  }
  const { data } = await apiClient.post(`${ALERTAS}/${idAlerta}/${cambio.accion}`, cuerpo)
  return detalleAlertaGestionSchema.parse(data)
}

export async function listarReglasGestion(signal?: AbortSignal) {
  const { data } = await apiClient.get(REGLAS, { signal })
  return z.array(reglaGestionSchema).parse(data)
}

/** 202: crea la solicitud; la regla no cambia hasta que otra persona la apruebe. */
export async function solicitarCambioRegla(codigo: string, { responsable, ...entrada }: EntradaRegla) {
  const { data } = await apiClient.put(`${REGLAS}/${encodeURIComponent(codigo)}`, {
    ...entrada,
    ...(responsable ? idResponsable(responsable) : {}),
  })
  return aceptadaSchema.parse(data)
}
