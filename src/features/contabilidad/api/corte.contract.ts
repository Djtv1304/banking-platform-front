import { z } from 'zod'
import { estadoSolicitudSchema } from '@/features/aprobaciones/api/aprobaciones.contract'

export const CODIGO_CORTE = 'CON-CORTE-E201'

export const auxiliares = ['11010505', '11010510', '11010515', '21013505', '21013510'] as const
export const identificador = z.guid('Ingresa un UUID válido.')
const texto = (max: number) => z.string().max(max).refine(v => v.trim().length > 0, 'Completa este campo.')
const centavos = (n: number) => Math.round(n * 100)
const importe = z.number().nonnegative().refine(n => Number.isSafeInteger(centavos(n)) && centavos(n) / 100 === n,
  'Usa un importe con un máximo de dos decimales.')
const control = z.object({
  CodigoAuxiliar: z.enum(auxiliares), IdCustodio: texto(60), Monto: importe, Fuente: texto(250), Evidencia: texto(500),
})
const conciliacion = z.object({
  Libro210135: importe, LibroPN: importe, LibroPJ: importe, OperativoPN: importe, OperativoPJ: importe,
  LineasSinMapeo: z.number().int().nonnegative(), EsEnsayo: z.boolean(), Evidencia: texto(500),
})

export const manifiestoSchema = z.strictObject({
  IdCorte: identificador,
  FechaCorte: z.iso.datetime({ local: true, offset: true, error: 'Fecha y hora de corte inválidas.' }).max(35),
  NumeroAsiento: texto(20), IdFechaContable: z.number().int().positive(), IdAgencia: texto(3).length(3),
  Controles: z.array(control).min(1).max(1000),
  ConciliacionAhorro: conciliacion,
})
export type Manifiesto = z.infer<typeof manifiestoSchema>

// E201.usp_EjecutarCorte exige los cinco auxiliares, incluso cuando el saldo es cero.
export function diferencias(plan: Manifiesto) {
  const avisos: string[] = []
  const totales = new Map<string, number>()
  const claves = new Set<string>()
  for (const c of plan.Controles) {
    const clave = c.CodigoAuxiliar + '/' + c.IdCustodio.trim().toUpperCase()
    if (claves.has(clave)) avisos.push('Control duplicado para ' + clave + '.')
    claves.add(clave)
    totales.set(c.CodigoAuxiliar, (totales.get(c.CodigoAuxiliar) ?? 0) + centavos(c.Monto))
  }
  for (const codigo of auxiliares) if (!totales.has(codigo)) avisos.push('Falta el control del auxiliar ' + codigo + '.')
  const a = plan.ConciliacionAhorro
  if (a.EsEnsayo) avisos.push('Una conciliación de ensayo no autoriza un corte institucional.')
  if (a.LineasSinMapeo !== 0) avisos.push('Hay líneas de ahorro sin mapear.')
  if (centavos(a.Libro210135) !== centavos(a.LibroPN) + centavos(a.LibroPJ)) avisos.push('El mayor 210135 no coincide con la suma de PN y PJ.')
  if (a.LibroPN !== a.OperativoPN || totales.get('21013505') !== centavos(a.LibroPN)) avisos.push('Revisa el libro, el operativo y los controles de personas naturales.')
  if (a.LibroPJ !== a.OperativoPJ || totales.get('21013510') !== centavos(a.LibroPJ)) avisos.push('Revisa el libro, el operativo y los controles de personas jurídicas.')
  return avisos
}

export const hashPlanSchema = z.string().regex(/^[a-fA-F0-9]{64}$/)
const referenciaPlan = z.object({
  idPlan: identificador,
  hashPlan: hashPlanSchema,
  versionObjetivo: z.string().min(1),
})
export const solicitudCorteSchema = referenciaPlan.extend({
  idSolicitud: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  estado: estadoSolicitudSchema,
  requiereAprobacion: z.boolean(),
})
const planSchema = referenciaPlan.extend({ contenido: z.string() })
const congelado = manifiestoSchema.extend({
  IdPlan: identificador, PreparadoPor: z.number().int().positive(), Alcance: z.literal('EFECTIVO_AHORRO'),
})

export function leerPlan(data: unknown, solicitado: string) {
  const plan = planSchema.parse(data)
  const manifiesto = congelado.parse(JSON.parse(plan.contenido))
  const id = plan.idPlan.toLowerCase()
  if (manifiesto.IdPlan.toLowerCase() !== id || solicitado.toLowerCase() !== id) {
    throw new Error('El identificador del plan no coincide.')
  }
  return { ...plan, manifiesto }
}

export type PlanCorte = ReturnType<typeof leerPlan>

export const estadosCorte: Record<z.infer<typeof estadoSolicitudSchema>, string> = {
  Pendiente: 'Pendiente de aprobación.',
  Aprobada: 'Aprobación registrada. La ejecución o el cierre sigue en recuperación.',
  Ejecutada: 'Corte ejecutado. El movimiento contable quedó aplicado.',
  Rechazada: 'Solicitud rechazada. El corte quedó sin efecto.',
  Cancelada: 'Solicitud cancelada. El corte quedó sin efecto.',
  Fallida: 'Solicitud cerrada sin efecto contable.',
}
