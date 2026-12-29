import { z } from 'zod'

/**
 * Regla de calendario de un subproducto (PAR-I03). Verdad: `productos/regla_calendario_api.py` del back.
 *
 * - GET  `/api/v1/productos/subproductos/{id}/regla-calendario`: regla vigente, opciones del tipo de producto e historial.
 * - PUT  misma ruta: propone una regla con su fecha de inicio (202). La aprueba otra persona (PRD-CONDICION).
 *
 * Corregir una fecha ya aprobada es otra solicitud con la misma fecha: la anterior queda «Reemplazada».
 */
export const desplazamientoSchema = z.enum(['NINGUNO', 'SIGUIENTE', 'ANTERIOR'])
export const conteoMesesSchema = z.enum(['COMPLETOS', 'REALES'])
export const baseDiasSchema = z.union([z.literal(360), z.literal(365)])

export const valoresReglaSchema = z.object({
  desplazamiento: desplazamientoSchema,
  baseDias: baseDiasSchema,
  conteoMeses: conteoMesesSchema,
})

const reglaRegistradaSchema = valoresReglaSchema.extend({
  idRegla: z.number().int().positive(),
  vigenciaDesde: z.iso.date(),
  revision: z.number().int().positive(),
  estado: z.enum(['Vigente', 'Programada', 'Anterior', 'Reemplazada']),
  responsable: z.string(),
  fechaCreacion: z.string(),
})

export const reglaCalendarioSchema = z.object({
  fechaConsulta: z.iso.date(),
  vigente: valoresReglaSchema,
  /** `null`: el tipo de producto no usa reglas de calendario */
  opciones: z
    .object({
      desplazamientos: z.array(desplazamientoSchema),
      basesDias: z.array(baseDiasSchema),
      conteosMeses: z.array(conteoMesesSchema),
    })
    .nullable(),
  historial: z.array(reglaRegistradaSchema),
  solicitudPendiente: z.number().int().positive().nullable(),
})

export type ValoresRegla = z.infer<typeof valoresReglaSchema>
export type ReglaRegistrada = z.infer<typeof reglaRegistradaSchema>
export type ReglaCalendario = z.infer<typeof reglaCalendarioSchema>
export type OpcionesRegla = NonNullable<ReglaCalendario['opciones']>
export type ReglaCalendarioNueva = ValoresRegla & { vigenciaDesde: string }
