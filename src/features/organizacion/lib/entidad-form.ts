import { z } from 'zod'

import { MENSAJE_CORREO, MENSAJE_NOMBRE, MENSAJE_RAZON_SOCIAL, esCorreo, esRazonSocial, esRepresentante, pareceCorreo } from '@/shared/lib/validaciones'
import { isMessage, translate } from '@/shared/i18n/catalog'
import type { Language } from '@/shared/i18n/language-store'

import { entidadCreateSchema, type Entidad, type EntidadCreate, type EntidadPatch } from '@/features/organizacion/api/entidad'

const obligatorio = (max: number) =>
  z.string().trim().min(1, 'Completa este campo.').max(max, `Usa hasta ${max} caracteres.`)

const opcional = (max: number) =>
  z.string().trim().max(max, `Usa hasta ${max} caracteres.`)

/** Pares nombre → valor (códigos por ente de control y datos adicionales) */
const pares = z.array(z.object({
  clave: obligatorio(40),
  valor: obligatorio(100),
})).max(15, 'Registra 15 como máximo.').superRefine((lista, ctx) => {
  lista.forEach((par, i) => {
    if (lista.findIndex((otro) => otro.clave === par.clave) !== i) ctx.addIssue({ code: 'custom', path: [i, 'clave'], message: 'Ese nombre ya está en la lista.' })
  })
})

export const entidadFormSchema = z.object({
  codigoInterno: opcional(20),
  direccion: opcional(250),
  tipoCooperativa: z.enum(['', 'Abierta', 'Cerrada']),
  referenciaAutorizacionTerceros: opcional(100),
  codigosControl: pares,
  datosAdicionales: pares,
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
    (v) => !v || pareceCorreo(v),
    'Ingresa un correo válido.',
  ),
  sitioWeb: opcional(150).refine(
    (v) => !v || z.url({ protocol: /^https?$/ }).safeParse(v).success,
    'Ingresa una dirección completa con https:// o http://.',
  ),
})

export type EntidadForm = z.infer<typeof entidadFormSchema>

const REGLAS = [
  { campo: 'razonSocial', cumple: esRazonSocial, mensaje: MENSAJE_RAZON_SOCIAL },
  { campo: 'representanteLegal', cumple: esRepresentante, mensaje: MENSAJE_NOMBRE },
  { campo: 'nombreComercial', cumple: esRazonSocial, mensaje: MENSAJE_RAZON_SOCIAL },
  { campo: 'email', cumple: esCorreo, mensaje: MENSAJE_CORREO },
] as const

/** El esquema del formulario: la forma de nombres y correo se exige solo a lo que se ingresa o cambia. */
export function esquemaEntidad(anteriores?: EntidadForm) {
  return entidadFormSchema.superRefine((datos, ctx) => {
    for (const { campo, cumple, mensaje } of REGLAS) {
      const valor = datos[campo]
      if (valor && valor !== anteriores?.[campo] && !cumple(valor)) ctx.addIssue({ code: 'custom', path: [campo], message: mensaje })
    }
  })
}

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
    codigoInterno: '',
    direccion: '',
    tipoCooperativa: '',
    referenciaAutorizacionTerceros: '',
    codigosControl: [],
    datosAdicionales: [],
  }
}

const aPares = (datos: Record<string, string> | null | undefined) => Object.entries(datos ?? {}).map(([clave, valor]) => ({ clave, valor }))
/** Lista vacía = borrar la columna */
const dePares = (lista: { clave: string; valor: string }[]) => lista.length ? Object.fromEntries(lista.map((p) => [p.clave, p.valor])) : null

export function datosCrearEntidad(formulario: EntidadForm): EntidadCreate {
  const { codigoInterno, direccion, tipoCooperativa, referenciaAutorizacionTerceros, codigosControl, datosAdicionales, ...values } = entidadFormSchema.parse(formulario)
  return entidadCreateSchema.parse({
    ...values,
    // Los datos ampliados solo viajan si se registran
    ...(codigoInterno ? { codigoInterno } : {}),
    ...(direccion ? { direccion } : {}),
    ...(tipoCooperativa ? { tipoCooperativa } : {}),
    ...(referenciaAutorizacionTerceros ? { referenciaAutorizacionTerceros } : {}),
    ...(codigosControl.length ? { codigosControl: dePares(codigosControl) } : {}),
    ...(datosAdicionales.length ? { datosAdicionales: dePares(datosAdicionales) } : {}),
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
    codigoInterno: entidad.codigoInterno ?? '',
    direccion: entidad.direccion ?? '',
    tipoCooperativa: entidad.tipoCooperativa ?? '',
    referenciaAutorizacionTerceros: entidad.referenciaAutorizacionTerceros ?? '',
    codigosControl: aPares(entidad.codigosControl),
    datosAdicionales: aPares(entidad.datosAdicionales),
  }
}

export function cambiosEntidad(original: Entidad, formulario: EntidadForm): EntidadPatch {
  const values = entidadFormSchema.parse(formulario)
  const anteriores = valoresEntidad(original)
  const cambios: Record<string, unknown> = {}

  for (const key of Object.keys(values) as (keyof EntidadForm)[]) {
    const nuevo = values[key]
    if (Array.isArray(nuevo)) {
      if (JSON.stringify(dePares(nuevo)) !== JSON.stringify(dePares(anteriores[key] as typeof nuevo))) cambios[key] = dePares(nuevo)
      continue
    }
    // Un vacío ya persistido (NULL o '') no requiere otra escritura.
    if (nuevo === anteriores[key]) continue

    cambios[key] = key === 'segmento'
      ? (nuevo ? Number(nuevo) : null)
      : nuevo || null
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
