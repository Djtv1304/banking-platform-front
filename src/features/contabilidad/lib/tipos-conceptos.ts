import { z } from 'zod'

import type { ApiError } from '@/shared/api'
import type { EstadoCatalogo, TipoAsiento } from '@/features/contabilidad/api/tipos-conceptos.contract'
import { normalizar } from '@/features/contabilidad/lib/arbol'
import { MENSAJE_NO_DISPONIBLE, esNoDisponible } from '@/features/contabilidad/lib/mensajes'

export const FUNCION_EDITAR_TIPOS_CONCEPTOS = 'contabilidad.tiposConceptos.editar'

export const LARGO_MAXIMO = { nombre: 80, descripcion: 250, codigo: 30, detalle: 200 } as const

const texto = (vacio: string, maximo: number) =>
  z.string().trim().min(1, vacio).max(maximo, `Usa ${maximo} caracteres como máximo.`)

export const tipoAsientoFormSchema = z.object({
  nombre: texto('Escribe el nombre del tipo de asiento.', LARGO_MAXIMO.nombre),
  descripcion: texto('Escribe la descripción.', LARGO_MAXIMO.descripcion),
})

const detalle = texto('Escribe el detalle del concepto.', LARGO_MAXIMO.detalle)

/** Alta: el código se escribe en cualquier caja y se envía en mayúsculas, como lo pide el backend */
export const conceptoNuevoFormSchema = z.object({
  codigo: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, 'Escribe el código del concepto.')
    .max(LARGO_MAXIMO.codigo, `Usa ${LARGO_MAXIMO.codigo} caracteres como máximo.`)
    .regex(/^[A-Z][A-Z0-9_]*$/, 'Empieza con una letra y usa solo letras sin tilde, números o guion bajo.'),
  detalle,
})

/** Edición: el código no cambia, así que no se valida de nuevo */
export const conceptoEdicionFormSchema = z.object({ codigo: z.string(), detalle })

export type TipoAsientoFormData = z.infer<typeof tipoAsientoFormSchema>
export type ConceptoFormData = z.infer<typeof conceptoNuevoFormSchema>

/** Los campos que de verdad cambian; null si no cambia ninguno (el backend rechaza un cuerpo vacío) */
export function soloCambios<T extends object>(actual: T, nuevo: Partial<T>): Partial<T> | null {
  const cambios = Object.fromEntries(
    Object.entries(nuevo).filter(([campo, valor]) => actual[campo as keyof T] !== valor),
  ) as Partial<T>
  return Object.keys(cambios).length > 0 ? cambios : null
}

export const estadoContrario = (estado: EstadoCatalogo): EstadoCatalogo => (estado === 'Activo' ? 'Inactivo' : 'Activo')

/** Tipos que el backend busca por código y exige activos (TIPOS_PROTEGIDOS) */
const TIPOS_PROTEGIDOS = new Set(['ASIENTO_MANUAL', 'MANUAL_RECLASIFICACION'])

/** Por qué un tipo activo no se puede desactivar; null si se puede. El backend vuelve a comprobarlo */
export function motivoNoDesactivable(tipo: TipoAsiento): string | null {
  if (tipo.estado !== 'Activo') return null
  if (TIPOS_PROTEGIDOS.has(tipo.codigo)) return 'Lo usa el sistema'
  return !tipo.esManual && tipo.tienePlantillaVigente ? 'Con plantilla vigente' : null
}

const MODULOS: Record<string, string> = { Creditos: 'Créditos', Boveda: 'Bóveda' }
export const etiquetaModulo = (modulo: string | null, traducir: (texto: string) => string = texto => texto) => (modulo ? (Object.hasOwn(MODULOS, modulo) ? traducir(MODULOS[modulo]) : modulo) : traducir('Sin asignar'))

/** Filtra por texto, sin distinguir tildes ni mayúsculas, en los campos indicados */
export function filtrarPorTexto<T>(filas: readonly T[], busqueda: string, campos: (fila: T) => readonly string[]): readonly T[] {
  const termino = normalizar(busqueda)
  return termino ? filas.filter((fila) => campos(fila).some((valor) => normalizar(valor).includes(termino))) : filas
}

const MENSAJES: Record<string, string> = {
  TIPO_ASIENTO_NO_ENCONTRADO: 'El tipo de asiento ya no existe.',
  TIPO_ASIENTO_CON_PLANTILLA_VIGENTE: 'El tipo tiene una plantilla vigente: no se puede desactivar.',
  TIPO_ASIENTO_PROTEGIDO: 'El sistema usa este tipo de asiento: no se puede desactivar.',
  CONCEPTO_NO_ENCONTRADO: 'El concepto ya no existe.',
  CONCEPTO_DUPLICADO: 'Ya existe un concepto con ese código.',
  ACCESO_EXCLUSIVO_MATRIZ: 'Los tipos de asiento y los conceptos solo se gestionan desde la agencia Matriz.',
  USUARIO_INTERNO_NO_VINCULADO: 'Tu usuario no está habilitado para esta operación. Pide al administrador que lo vincule.',
}

export function mensajeErrorTiposConceptos(error: ApiError, traducir: (texto: string) => string = texto => texto) {
  if (esNoDisponible(error)) return traducir(MENSAJE_NO_DISPONIBLE)
  if (Object.hasOwn(MENSAJES, error.code)) return traducir(MENSAJES[error.code])
  if (error.status === 403) return traducir('Tu rol no puede cambiar los tipos de asiento ni los conceptos.')
  return error.message
}

/** Errores del servidor que van junto a un campo: los de validación y el código repetido */
export function erroresDeFormulario<C extends string>(error: ApiError, campos: readonly C[]) {
  const errores = new Map<C, string>()
  for (const { field, message } of error.fields) {
    const campo = campos.find((c) => c === field.replace(/^body\./, ''))
    if (campo && !errores.has(campo)) errores.set(campo, message)
  }
  const codigo = campos.find((c) => c === 'codigo')
  if (codigo && error.code === 'CONCEPTO_DUPLICADO') errores.set(codigo, MENSAJES.CONCEPTO_DUPLICADO)
  return errores
}
