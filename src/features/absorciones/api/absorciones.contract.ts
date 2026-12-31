import { z } from 'zod'

/** PAR-I09 · Absorber otra entidad: quién la opera */
export const ABSORCIONES_ROLES: readonly string[] = ['ADMIN', 'CONTADOR']

export const ANEXOS = ['CLIENTES', 'CUENTAS', 'BALANCE'] as const
export type Anexo = (typeof ANEXOS)[number]

export const absorcionSchema = z.object({
  idAbsorcion: z.number(),
  codigoOrigen: z.string(),
  nombreOrigen: z.string(),
  fechaCorte: z.string(),
  estado: z.string(),
  anexos: z.array(z.string()),
})

export const equivalenciaSchema = z.object({
  catalogo: z.enum(['SUBPRODUCTO', 'CUENTA_CONTABLE']),
  codigoOrigen: z.string(),
  codigoDestino: z.string(),
})

// Los importes llegan como texto decimal: se muestran tal cual, sin recalcular
const importe = z.union([z.string(), z.number()]).transform(String)

export const simulacionSchema = z.object({
  clientes: z.number(),
  nuevos: z.number(),
  unidos: z.number(),
  cuentas: z.number(),
  totalCuentas: importe,
  totalDeudor: importe,
  totalAcreedor: importe,
  cuadre: z.array(z.object({ codigoCuenta: z.string(), saldoBalance: importe, saldoAnexo: importe.nullable(), diferencia: importe })),
  sinEquivalencia: z.array(equivalenciaSchema.pick({ catalogo: true }).extend({ codigo: z.string() })),
  hallazgos: z.array(z.object({ anexo: z.enum(ANEXOS), numeroFila: z.number(), motivo: z.string() })),
  repetidos: z.array(z.object({ numeroFila: z.number(), numeroAnterior: z.string() })),
  puedeConfirmar: z.boolean(),
})

export const preparacionSchema = z.object({ clientes: z.number(), cuentas: z.number(), pendientes: z.number() })

export type Absorcion = z.infer<typeof absorcionSchema>
export type AbsorcionNueva = Pick<Absorcion, 'codigoOrigen' | 'nombreOrigen' | 'fechaCorte'>
export type Equivalencia = z.infer<typeof equivalenciaSchema>
export type Simulacion = z.infer<typeof simulacionSchema>
export type Preparacion = z.infer<typeof preparacionSchema>
