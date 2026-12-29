import { z } from 'zod'

import { toApiError } from '@/shared/api'
import type { Cargo, Unidad } from '@/features/organizacion/api/organigrama.contract'
import type { Message } from '@/shared/i18n/catalog'

/** Atributos de un control: id, error enlazado y estado inválido. */
export const campo = (id: string, error?: string, ayuda?: string) => ({ id, 'aria-invalid': Boolean(error), 'aria-describedby': error ? `${id}-error` : ayuda ? `${id}-ayuda` : undefined })

export interface NodoUnidad {
  unidad: Unidad
  cargos: Cargo[]
  hijas: NodoUnidad[]
}

/**
 * Árbol de unidades con sus cargos. Una unidad cuya superior no llega (está inactiva) se muestra como raíz,
 * y los cargos cuya unidad no llega se devuelven aparte: nada se pierde de la vista.
 */
export function armarArbol(unidades: readonly Unidad[], cargos: readonly Cargo[]) {
  const nodos = new Map(unidades.map((unidad) => [unidad.idUnidad, { unidad, cargos: [] as Cargo[], hijas: [] as NodoUnidad[] }]))
  const raices: NodoUnidad[] = []
  for (const nodo of nodos.values()) {
    const superior = nodo.unidad.idUnidadSuperior === null ? undefined : nodos.get(nodo.unidad.idUnidadSuperior)
    if (superior) superior.hijas.push(nodo)
    else raices.push(nodo)
  }
  const sinUnidad: Cargo[] = []
  for (const cargo of cargos) (nodos.get(cargo.idUnidad)?.cargos ?? sinUnidad).push(cargo)
  return { raices, sinUnidad }
}

/** Unidades que pueden ser superiores de `id` sin formar un ciclo: todas menos ella y sus descendientes. */
export function superioresPosibles(unidades: readonly Unidad[], id: number | null) {
  if (id === null) return [...unidades]
  const excluidas = new Set([id])
  for (let antes = 0; antes !== excluidas.size;) {
    antes = excluidas.size
    for (const u of unidades) if (u.idUnidadSuperior !== null && excluidas.has(u.idUnidadSuperior)) excluidas.add(u.idUnidad)
  }
  return unidades.filter((u) => !excluidas.has(u.idUnidad))
}

const codigo = z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{1,20}$/, 'Usa hasta 20 letras, números, guiones o guiones bajos.')
const nombre = z.string().trim().min(1, 'Este campo es obligatorio.').max(120, 'Usa como máximo 120 caracteres.')
const texto = z.string().trim().min(1, 'Este campo es obligatorio.').max(2000, 'Usa como máximo 2000 caracteres.')
const fechaObligatoria = z.iso.date('Escribe una fecha válida.')
const fechaOpcional = z.union([z.literal(''), z.iso.date('Escribe una fecha válida.')])
const eleccion = z.string().min(1, 'Elige una opción.')

const FIN_ANTERIOR = 'La fecha final no puede ser anterior a la inicial.'

export const esquemaUnidad = (alta: boolean) => z.object({
  codigo: alta ? codigo : z.string(),
  nombre,
  idUnidadSuperior: z.string(),
  estado: z.enum(['A', 'I']),
})

export const esquemaCargo = (alta: boolean) => z.object({
  codigo: alta ? codigo : z.string(),
  nombre,
  idUnidad: eleccion,
  funciones: texto,
  responsabilidades: texto,
  perfilRequerido: texto,
  esCritico: z.boolean(),
  idCargoSubrogante: z.string(),
  vigenciaDesde: fechaObligatoria,
  vigenciaHasta: fechaOpcional,
}).superRefine((v, ctx) => {
  if (v.esCritico && !v.idCargoSubrogante) ctx.addIssue({ code: 'custom', path: ['idCargoSubrogante'], message: 'Un puesto crítico exige su cargo subrogante.' })
  if (v.vigenciaHasta && v.vigenciaHasta < v.vigenciaDesde) ctx.addIssue({ code: 'custom', path: ['vigenciaHasta'], message: FIN_ANTERIOR })
})

export const esquemaOcupacion = z.object({ usuarioId: eleccion, desde: fechaObligatoria, hasta: fechaOpcional })
  .refine((v) => !v.hasta || v.hasta >= v.desde, { path: ['hasta'], message: FIN_ANTERIOR })

/** `hastaActual`: una ocupación cerrada se puede acortar, no reabrir. */
export const esquemaCierre = (desde: string, hastaActual: string | null = null) => z.object({ hasta: fechaObligatoria })
  .refine((v) => v.hasta >= desde, { path: ['hasta'], message: FIN_ANTERIOR })
  .refine((v) => !hastaActual || v.hasta <= hastaActual, { path: ['hasta'], message: 'Una ocupación cerrada no se reabre; registra otra.' })

/** Plazo máximo de un encargo, contando ambos extremos. */
export const MAX_DIAS_ENCARGO = 90

export const esquemaEncargo = (hoy: string) => z.object({
  idDelegante: eleccion,
  idSustituto: eleccion,
  desde: fechaObligatoria,
  hasta: fechaObligatoria,
  motivo: z.string().trim().min(1, 'Escribe el motivo.').max(300, 'Usa como máximo 300 caracteres.'),
}).superRefine((v, ctx) => {
  if (v.idSustituto && v.idSustituto === v.idDelegante) ctx.addIssue({ code: 'custom', path: ['idSustituto'], message: 'El reemplazo debe ser otra persona.' })
  if (v.desde && v.desde < hoy) ctx.addIssue({ code: 'custom', path: ['desde'], message: 'El encargo no puede ser retroactivo.' })
  if (v.hasta && v.hasta < v.desde) ctx.addIssue({ code: 'custom', path: ['hasta'], message: FIN_ANTERIOR })
  else if (v.desde && v.hasta && (Date.parse(v.hasta) - Date.parse(v.desde)) / 86_400_000 >= MAX_DIAS_ENCARGO) {
    ctx.addIssue({ code: 'custom', path: ['hasta'], message: 'El encargo no puede superar 90 días.' })
  }
})

const ERRORES: Readonly<Record<string, Message>> = {
  JERARQUIA_CIRCULAR: 'La jerarquía de unidades no admite ciclos.',
  OCUPACION_SOLAPADA: 'La persona ya ocupa un cargo en ese rango.',
  ENCARGO_SOLAPADO: 'El titular ya tiene un encargo en ese rango.',
  ENCARGO_ENCADENADO: 'Un ausente no puede reemplazar ni encadenar encargos.',
  ORGANIGRAMA_OCUPADO: 'Otro cambio está en curso. Vuelve a intentarlo.',
  CODIGO_DUPLICADO: 'Ya existe un registro con ese código.',
  DATOS_INCOMPATIBLES: 'Las referencias o fechas no son válidas.',
  CARGO_NO_VIGENTE: 'El cargo no está vigente en ese rango.',
  USUARIO_NO_DISPONIBLE: 'El usuario no está activo.',
  RANGO_INVALIDO: 'La fecha final no puede ser anterior a la inicial.',
  RANGO_PASADO: 'El encargo no puede ser retroactivo.',
  AUTOASIGNACION_NO_PERMITIDA: 'Otra persona debe registrar tu encargo como reemplazo.',
  REEMPLAZO_INCOMPATIBLE: 'Quien audita no puede reemplazar en aprobaciones.',
  ENCARGO_FINALIZADO: 'El encargo ya terminó.',
  ENCARGO_VENCIDO: 'El rango del encargo ya terminó. Rechaza la solicitud.',
  OCUPACIONES_FUERA_DE_VIGENCIA: 'Cierra o ajusta antes las ocupaciones fuera de esa vigencia.',
  OCUPACION_CERRADA: 'Una ocupación cerrada no se reabre; registra otra.',
}

/** Mensaje propio para los rechazos conocidos; `undefined` deja el del servidor. */
export const mensajeOrganigrama = (error: unknown): Message | undefined => mensajeCodigoOrganigrama(toApiError(error).code)

export const mensajeCodigoOrganigrama = (code: string | null | undefined): Message | undefined =>
  code && Object.hasOwn(ERRORES, code) ? ERRORES[code] : undefined

/** `YYYY-MM-DD` como fecha de calendario: sin zona horaria que la mueva de día. */
export const textoFecha = (iso: string, idioma: 'es' | 'en') =>
  new Intl.DateTimeFormat(idioma === 'en' ? 'en-US' : 'es-EC', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
