import { z } from 'zod'

import type { FiltrosBusqueda } from '@/features/auditoria/api/auditoria.contract'

const opcional = (patron: RegExp, mensaje: string) => z.string().trim().refine((v) => v === '' || patron.test(v), mensaje)
const texto = z.string().trim().max(100, 'Máximo 100 caracteres.')
/** Rango obligatorio (el servidor responde 400 RANGO_REQUERIDO si falta) y filtros acotados. */
export const esquemaFiltros = z.object({
  desde: z.string().min(1, 'Indica la fecha de inicio.'),
  hasta: z.string().min(1, 'Indica la fecha de fin.'),
  usuario: opcional(/^[1-9]\d{0,9}$/, 'El usuario es un número interno.'),
  agencia: opcional(/^\d{3}$/, 'La agencia tiene 3 dígitos.'),
  modulo: texto,
  codigoEvento: texto,
  resultado: z.enum(['', 'Exitoso', 'Fallido']),
  tipoObjetivo: opcional(/^[a-z_]{1,40}$/, 'Elige un tipo de la lista.'),
  cedula: texto.optional(), numeroCuenta: texto.optional(), idObjetivo: texto,
  origen: texto,
  canal: texto,
  correlacion: z.string().trim().max(64, 'Máximo 64 caracteres.'),
  idSolicitud: opcional(/^[1-9]\d{0,17}$/, 'La solicitud es un número.'),
}).refine((d) => !d.desde || !d.hasta || d.hasta >= d.desde, { message: 'La fecha de fin no puede ser anterior a la de inicio.', path: ['hasta'] })
export type FormularioFiltros = z.infer<typeof esquemaFiltros>
export type Filtros = Omit<FiltrosBusqueda, 'page' | 'pageSize'>

export type CampoFiltro = keyof FormularioFiltros

/** Listas encadenadas: al cambiar un filtro, los que dependen de él dejan de ser válidos.
 *  La agencia sale del catálogo y no depende del rango. El ID de traza tampoco: puede ser
 *  un código de soporte pegado por el usuario. */
const DEL_RANGO = ['modulo', 'codigoEvento', 'tipoObjetivo', 'idObjetivo', 'canal'] as const
export const DEPENDIENTES: Partial<Record<CampoFiltro, readonly CampoFiltro[]>> = {
  desde: DEL_RANGO,
  hasta: DEL_RANGO,
  modulo: ['codigoEvento', 'tipoObjetivo', 'idObjetivo', 'canal'],
  codigoEvento: ['tipoObjetivo', 'idObjetivo', 'canal'],
  tipoObjetivo: ['idObjetivo', 'canal'],
}

/** Consulta de las listas; null mientras el rango no sea válido. */
export function consultaOpciones(desde: string, hasta: string, modulo: string, codigoEvento: string, tipoObjetivo: string, idObjetivo: string) {
  if (!desde || !hasta || hasta < desde) return null
  return {
    desde, hasta,
    ...(modulo ? { modulo } : {}),
    ...(codigoEvento ? { codigoEvento } : {}),
    ...(tipoObjetivo ? { tipoObjetivo } : {}),
    ...(tipoObjetivo && idObjetivo ? { idObjetivo } : {}),
  }
}

/** Solo viajan los filtros con valor, siempre en el cuerpo (ASVS 14.2.1). */
export function aFiltros(form: FormularioFiltros): Filtros {
  const filtros: Filtros = { desde: form.desde, hasta: form.hasta }
  for (const clave of ['agencia', 'modulo', 'codigoEvento', 'tipoObjetivo', 'idObjetivo', 'origen', 'canal', 'correlacion'] as const) {
    if (form[clave]) filtros[clave] = form[clave]
  }
  if (form.cedula) filtros.cedula = form.cedula
  if (form.numeroCuenta) filtros.numeroCuenta = form.numeroCuenta
  if (form.resultado) filtros.resultado = form.resultado
  if (form.usuario) filtros.usuario = Number(form.usuario)
  if (form.idSolicitud) filtros.idSolicitud = Number(form.idSolicitud)
  return filtros
}
