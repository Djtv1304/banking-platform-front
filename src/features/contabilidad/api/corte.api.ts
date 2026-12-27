import { apiClient, toApiError } from '@/shared/api'
import {
  contextoCorteSchema, identificador, leerPlan, preparacionCorteSchema, solicitudCorteSchema,
  type PreparacionCorte,
} from '@/features/contabilidad/api/corte.contract'

const ruta = '/api/v1/contabilidad/cortes-e201'

export async function consultarContextoCorte(signal?: AbortSignal) {
  const { data } = await apiClient.get<unknown>(ruta + '/contexto', { signal })
  return contextoCorteSchema.parse(data)
}

export async function prepararCorte({ entrada, clave }: { entrada: PreparacionCorte; clave: string }) {
  const plan = preparacionCorteSchema.parse(entrada)
  const { data } = await apiClient.post<unknown>(ruta, plan, { headers: { 'Idempotency-Key': clave } })
  return solicitudCorteSchema.parse(data)
}

export async function consultarCorte(id: string, signal?: AbortSignal) {
  const uuid = identificador.parse(id)
  const { data } = await apiClient.get<unknown>(ruta + '/' + uuid, { signal })
  return leerPlan(data, uuid)
}

export const mensajeMatrizCorte = 'Selecciona una agencia Matriz activa para acceder al corte contable.'

export function errorCorte(error: unknown, escritura: boolean, traducir: (texto: string) => string = texto => texto) {
  const e = toApiError(error)
  if (e.code === 'ACCESO_EXCLUSIVO_MATRIZ') return traducir(mensajeMatrizCorte)
  if (e.code === 'PLAN_NO_ENCONTRADO') return traducir('No se encontró el manifiesto del corte.')
  if (e.code === 'PLAN_NO_APROBABLE') return traducir('La clave de preparación ya se usó con otros datos. Prepara un nuevo corte.')
  if (e.status === 403) return traducir('No tienes permiso para esta operación.')
  if (e.status !== null && e.status < 500) return [e.message, ...e.bloqueos].join(' ')
  return escritura
    ? traducir('No se pudo confirmar la preparación. Reintenta con los mismos controles y evidencias para recuperar la solicitud.')
    : traducir('No se pudo verificar el manifiesto del corte.')
}
