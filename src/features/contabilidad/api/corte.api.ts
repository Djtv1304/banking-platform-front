import { apiClient, toApiError } from '@/shared/api'
import {
  aprobacionSchema, diferencias, identificador, leerPlan, leerRecibo, manifiestoSchema,
  type Manifiesto, type PlanCorte,
} from '@/features/contabilidad/api/corte.contract'

const ruta = '/api/v1/contabilidad/cortes-e201'

export async function prepararCorte(entrada: Manifiesto) {
  const plan = manifiestoSchema.parse(entrada)
  if (diferencias(plan).length) throw new Error('Conciliación pendiente.')
  const { data } = await apiClient.post<unknown>(ruta, plan)
  return leerPlan(data)
}

export async function consultarCorte(id: string) {
  const uuid = identificador.parse(id)
  const { data } = await apiClient.get<unknown>(ruta + '/' + uuid)
  return leerPlan(data, uuid)
}

export async function aprobarCorte(plan: PlanCorte, comentario: string) {
  if (plan.IdSolicitud !== null || diferencias(plan.contenido).length) throw new Error('Plan no aprobable.')
  const body = aprobacionSchema.parse({ hashPlan: plan.HashPlan, comentario })
  const { data } = await apiClient.post<unknown>(ruta + '/' + plan.IdPlan + '/aprobaciones', body)
  return leerRecibo(data, plan)
}

const mensajes: Record<string, string> = {
  PLAN_NO_ENCONTRADO: 'No se encontró el plan. Verifica su identificador.',
  AUTOAPROBACION_PROHIBIDA: 'El preparador no puede aprobar su propio plan. Debe revisarlo otra persona.',
  PLAN_NO_APROBABLE: 'El hash no coincide o el plan ya está aprobado. Verifica el recibo antes de continuar.',
  OBJETIVO_CAMBIO: 'El objetivo cambió desde la preparación. Solicita un plan actualizado.',
  VINCULO_PREPARADOR_CAMBIO: 'Cambió la vinculación institucional del preparador. Solicita una nueva revisión.',
  CORTE_NO_CONFIGURADO: 'El servicio de corte no está configurado. Comunícate con el administrador.',
  USUARIO_INTERNO_NO_VINCULADO: 'Tu sesión no tiene un vínculo institucional activo y único.',
  ORGANIZACION_NO_AUTORIZADA: 'La sesión no pertenece a la institución autorizada.',
  PERMISO_CORTE_REQUERIDO: 'Falta la habilitación institucional para esta operación o el comentario.',
}
export function errorCorte(error: unknown, escritura: boolean) {
  const e = toApiError(error)
  if (Object.hasOwn(mensajes, e.code)) return mensajes[e.code]
  if (e.status === 403) return 'No tienes permiso para esta operación.'
  if (e.status === 422) return 'El servidor rechazó los datos. Revisa el manifiesto y el comentario.'
  return escritura
    ? 'No se pudo confirmar el resultado. Verifica el registro institucional antes de repetir la operación.'
    : 'No se pudo verificar el plan. Comprueba el ID y el manifiesto con el preparador.'
}
