import { z } from 'zod'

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

export const aprobacionSchema = z.strictObject({
  hashPlan: z.string().regex(/^[a-fA-F0-9]{64}$/),
  comentario: z.string().trim().min(1).max(500),
})
const respuesta = z.object({
  IdPlan: identificador, Contenido: z.string(), HashPlan: aprobacionSchema.shape.hashPlan,
  IdSolicitud: z.number().int().negative().nullable(),
})
const congelado = manifiestoSchema.extend({
  IdPlan: identificador, PreparadoPor: z.number().int().positive(), Alcance: z.literal('EFECTIVO_AHORRO'),
})
export function leerPlan(data: unknown, solicitado?: string) {
  const plan = respuesta.parse(data)
  const contenido = congelado.parse(JSON.parse(plan.Contenido))
  const id = plan.IdPlan.toLowerCase()
  if (contenido.IdPlan.toLowerCase() !== id || (solicitado && solicitado.toLowerCase() !== id)) {
    throw new Error('El identificador del plan no coincide.')
  }
  return { ...plan, contenido }
}
export type PlanCorte = ReturnType<typeof leerPlan>

export function leerRecibo(data: unknown, revisado: PlanCorte) {
  const recibo = leerPlan(data, revisado.IdPlan)
  if (recibo.IdSolicitud === null || recibo.HashPlan !== revisado.HashPlan || recibo.Contenido !== revisado.Contenido) {
    throw new Error('El recibo no corresponde al plan revisado.')
  }
  return recibo
}
