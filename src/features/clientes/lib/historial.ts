import { z } from 'zod'
import { LOCALES, type Language } from '@/shared/i18n/language-store'

const detalleSchema = z.object({ v: z.literal(1), valorNuevo: z.union([z.string(), z.number(), z.boolean(), z.null()]), motivo: z.string() })

export function leerDetalleHistorial(observaciones: string) {
  try {
    const detalle = detalleSchema.safeParse(JSON.parse(observaciones))
    if (detalle.success) return { nuevo: detalle.data.valorNuevo, motivo: detalle.data.motivo, tieneDetalle: true }
  } catch {
    // El legado puede contener texto libre; se conserva sin inventar valores.
  }
  return { nuevo: null, motivo: observaciones, tieneDetalle: false }
}

const opcionesFecha = { dateStyle: 'medium', timeZone: 'UTC' } as const
const fechasHistorial = {
  es: new Intl.DateTimeFormat(LOCALES.es, opcionesFecha),
  en: new Intl.DateTimeFormat(LOCALES.en, opcionesFecha),
}

export function formatearFechaHistorial(fecha: string, idioma: Language) {
  const visible = fecha.replace('T', ' ')
  const partes = /^(\d{4}-\d{2}-\d{2})(?= |$)/.exec(visible)
  if (!partes) return visible

  const dia = partes[1]
  // Se formatea el día registrado sin desplazar la hora ni la zona recibidas.
  const fechaCalendario = new Date(dia + 'T00:00:00Z')
  if (!Number.isFinite(fechaCalendario.getTime()) || fechaCalendario.toISOString().slice(0, 10) !== dia) return visible

  return fechasHistorial[idioma].format(fechaCalendario) + visible.slice(dia.length)
}
