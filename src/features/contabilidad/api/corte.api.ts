import { apiClient, toApiError } from '@/shared/api'
import {
  diferencias, identificador, leerPlan, manifiestoSchema, solicitudCorteSchema,
  type Manifiesto,
} from '@/features/contabilidad/api/corte.contract'

const ruta = '/api/v1/contabilidad/cortes-e201'

export async function prepararCorte(entrada: Manifiesto) {
  const plan = manifiestoSchema.parse(entrada)
  if (diferencias(plan).length) throw new Error('Conciliación pendiente.')
  const { data } = await apiClient.post<unknown>(ruta, plan)
  return solicitudCorteSchema.parse(data)
}

export async function consultarCorte(id: string, signal?: AbortSignal) {
  const uuid = identificador.parse(id)
  const { data } = await apiClient.get<unknown>(ruta + '/' + uuid, { signal })
  return leerPlan(data, uuid)
}

export const mensajeMatrizCorte = 'Selecciona una agencia Matriz activa para acceder al corte contable.'

export function errorCorte(error: unknown, escritura: boolean) {
  const e = toApiError(error)
  if (e.code === 'ACCESO_EXCLUSIVO_MATRIZ') return mensajeMatrizCorte
  if (e.code === 'PLAN_NO_ENCONTRADO') return 'No se encontró el manifiesto del corte.'
  if (e.code === 'PLAN_NO_APROBABLE') return 'Ya existe un plan con ese UUID y otros datos. Usa un UUID nuevo para corregirlo.'
  if (e.status === 403) return 'No tienes permiso para esta operación.'
  if (e.status === 422) return 'El servidor rechazó los datos. Revisa el manifiesto.'
  return escritura
    ? 'No se pudo confirmar la preparación. Reintenta con el mismo manifiesto y UUID para recuperar la solicitud.'
    : 'No se pudo verificar el manifiesto del corte.'
}
