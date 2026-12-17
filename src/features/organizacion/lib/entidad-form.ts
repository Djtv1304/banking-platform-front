import { z } from 'zod'
import { isMessage, translate } from '@/shared/i18n/catalog'
import type { Language } from '@/shared/i18n/language-store'

import { entidadCreateSchema, type Entidad, type EntidadCreate, type EntidadPatch } from '@/features/organizacion/api/entidad'

const obligatorio = (max: number) =>
  z.string().trim().min(1, 'Completa este campo.').max(max, `Usa hasta ${max} caracteres.`)

const opcional = (max: number) =>
  z.string().trim().max(max, `Usa hasta ${max} caracteres.`)

export const entidadFormSchema = z.object({
  ruc: z.string().trim().regex(
    /^[0-9]{10}001$/,
    'Usa 13 dígitos terminados en 001, según el contrato institucional.',
  ),
  razonSocial: obligatorio(250),
  nombreComercial: opcional(150),
  tipoOrganizacion: obligatorio(60),
  segmento: z.enum(['', '1', '2', '3', '4', '5']),
  numeroResolucionSeps: opcional(60),
  fechaConstitucion: z.iso.date('Ingresa una fecha válida.'),
  representanteLegal: obligatorio(250),
  identificacionRepresentante: z.string().trim().toUpperCase().regex(
    /^[0-9A-Z]{5,13}$/,
    'Usa entre 5 y 13 letras o dígitos.',
  ),
  telefono: opcional(15).refine(
    (v) => !v || (/^[0-9+() -]+$/.test(v) && /[0-9]/.test(v)),
    'Ingresa un teléfono con dígitos y signos de formato.',
  ),
  email: opcional(150).refine(
    (v) => !v || z.email().safeParse(v).success,
    'Ingresa un correo válido.',
  ),
  sitioWeb: opcional(150).refine(
    (v) => !v || z.url({ protocol: /^https?$/ }).safeParse(v).success,
    'Ingresa una dirección completa con https:// o http://.',
  ),
})

export type EntidadForm = z.infer<typeof entidadFormSchema>

/** Localiza mensajes propios de la validación del formulario. */
export function mensajeValidacionEntidad(message: string | undefined, language: Language) {
  if (!message) return undefined
  const max = /^Usa hasta (\d+) caracteres\.$/.exec(message)
  if (max) return translate(language, 'Usa hasta {max} caracteres.', { max: max[1] })
  return isMessage(message) ? translate(language, message) : message
}

/** Tipo de organización predeterminado confirmado en EntidadCreate. */
export function valoresEntidadInicial(): EntidadForm {
  return {
    ruc: '',
    razonSocial: '',
    nombreComercial: '',
    tipoOrganizacion: 'Cooperativa de Ahorro y Credito',
    segmento: '',
    numeroResolucionSeps: '',
    fechaConstitucion: '',
    representanteLegal: '',
    identificacionRepresentante: '',
    telefono: '',
    email: '',
    sitioWeb: '',
  }
}

export function datosCrearEntidad(formulario: EntidadForm): EntidadCreate {
  const values = entidadFormSchema.parse(formulario)
  return entidadCreateSchema.parse({
    ...values,
    nombreComercial: values.nombreComercial || null,
    segmento: values.segmento ? Number(values.segmento) : null,
    numeroResolucionSeps: values.numeroResolucionSeps || null,
    telefono: values.telefono || null,
    email: values.email || null,
    sitioWeb: values.sitioWeb || null,
  })
}

export function valoresEntidad(entidad: Entidad): EntidadForm {
  return {
    ruc: entidad.ruc,
    razonSocial: entidad.razonSocial,
    nombreComercial: entidad.nombreComercial ?? '',
    tipoOrganizacion: entidad.tipoOrganizacion,
    segmento: entidad.segmento?.toString() as EntidadForm['segmento'] ?? '',
    numeroResolucionSeps: entidad.numeroResolucionSeps ?? '',
    fechaConstitucion: entidad.fechaConstitucion,
    representanteLegal: entidad.representanteLegal,
    identificacionRepresentante: entidad.identificacionRepresentante,
    telefono: entidad.telefono ?? '',
    email: entidad.email ?? '',
    sitioWeb: entidad.sitioWeb ?? '',
  }
}

export function cambiosEntidad(original: Entidad, formulario: EntidadForm): EntidadPatch {
  const values = entidadFormSchema.parse(formulario)
  const anteriores = valoresEntidad(original)
  const cambios: Record<string, string | number | null> = {}

  for (const key of Object.keys(values) as (keyof EntidadForm)[]) {
    // Un vacío ya persistido (NULL o '') no requiere otra escritura.
    if (values[key] === anteriores[key]) continue

    cambios[key] = key === 'segmento'
      ? (values[key] ? Number(values[key]) : null)
      : values[key] || null
  }

  return cambios as EntidadPatch
}

export function fechaEntidad(valor: string, language: Language = 'es') {
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor.split('-').reverse().join('/')
  if (!/(Z|[+-]\d{2}:\d{2})$/.test(valor)) return translate(language, '{fecha} (sin zona informada)', { fecha: valor.replace('T', ' ') })

  return new Intl.DateTimeFormat(language === 'es' ? 'es-EC' : 'en-EC', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Guayaquil',
  }).format(new Date(valor))
}
