import { z } from 'zod'

import type { ApiError } from '@/shared/api'
import type { Feriado, FeriadoEntrada, FeriadoParche } from '@/features/contabilidad/api/feriados.contract'
import { MENSAJE_NO_DISPONIBLE, esNoDisponible } from '@/features/contabilidad/lib/mensajes'

/** Quién registra, cambia y borra feriados (el backend exige además la agencia Matriz) */
export const ROLES_FERIADOS = ['CONTADOR', 'ADMIN', 'SUPERVISOR'] as const

export const MAXIMO_DIAS_FERIADO = 15
export const LARGO_MAXIMO_NOMBRE_FERIADO = 150
export const LARGO_MAXIMO_MOTIVO_TRASLADO = 200

const ES_FECHA = /^\d{4}-\d{2}-\d{2}$/

/** Primer año que el backend deja consultar (`anio >= 1900`): lo anterior se guardaría y no se vería en ninguna lista */
export const PRIMER_ANIO_FERIADOS = 1900
const MENSAJE_ANIO = `Revisa el año: desde ${PRIMER_ANIO_FERIADOS}, con 4 dígitos.`
const anioValido = (fecha: string) => !ES_FECHA.test(fecha) || Number(fecha.slice(0, 4)) >= PRIMER_ANIO_FERIADOS

const fechaFeriado = (mensaje: string) =>
  z.string().regex(ES_FECHA, mensaje).refine(anioValido, MENSAJE_ANIO)

/** Días calendario entre dos fechas `YYYY-MM-DD`, contando las dos */
export const diasDelRango = (desde: string, hasta: string) =>
  Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000) + 1

export const feriadoFormSchema = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(1, 'Escribe el nombre del feriado.')
      .max(LARGO_MAXIMO_NOMBRE_FERIADO, `Máximo ${LARGO_MAXIMO_NOMBRE_FERIADO} caracteres.`),
    fechaDesde: fechaFeriado('Elige el primer día de descanso.'),
    fechaHasta: fechaFeriado('Elige el último día de descanso.'),
    local: z.boolean(),
    idCiudad: z.string(),
    trasladado: z.boolean(),
    fechaOriginal: z.string(),
    motivoTraslado: z.string().trim().max(LARGO_MAXIMO_MOTIVO_TRASLADO, `Máximo ${LARGO_MAXIMO_MOTIVO_TRASLADO} caracteres.`),
  })
  .superRefine((valores, ctx) => {
    const { fechaDesde, fechaHasta } = valores
    if (ES_FECHA.test(fechaDesde) && ES_FECHA.test(fechaHasta)) {
      if (fechaHasta < fechaDesde) {
        ctx.addIssue({ code: 'custom', path: ['fechaHasta'], message: 'El último día no puede ser anterior al primero.' })
      } else if (diasDelRango(fechaDesde, fechaHasta) > MAXIMO_DIAS_FERIADO) {
        ctx.addIssue({ code: 'custom', path: ['fechaHasta'], message: `Un feriado dura como máximo ${MAXIMO_DIAS_FERIADO} días.` })
      }
    }
    if (valores.local && !valores.idCiudad) {
      ctx.addIssue({ code: 'custom', path: ['idCiudad'], message: 'Elige la ciudad.' })
    }
    if (!valores.trasladado) return
    if (!ES_FECHA.test(valores.fechaOriginal)) {
      ctx.addIssue({ code: 'custom', path: ['fechaOriginal'], message: 'Indica el día en que caía el feriado.' })
    } else if (!anioValido(valores.fechaOriginal)) {
      ctx.addIssue({ code: 'custom', path: ['fechaOriginal'], message: MENSAJE_ANIO })
    } else if (valores.fechaOriginal >= fechaDesde && valores.fechaOriginal <= fechaHasta) {
      ctx.addIssue({ code: 'custom', path: ['fechaOriginal'], message: 'El día original no puede caer dentro del descanso trasladado.' })
    }
    if (!valores.motivoTraslado) {
      ctx.addIssue({ code: 'custom', path: ['motivoTraslado'], message: 'Explica por qué se trasladó.' })
    }
  })

/**
 * El formulario real: además exige que el descanso empiece después de la fecha contable vigente.
 * El backend solo lo controla en los días que ya tienen calendario; lo pasado sin calendario lo guardaría.
 */
export const feriadoFormSchemaDesde = (fechaVigente: string) =>
  feriadoFormSchema.superRefine((valores, ctx) => {
    if (ES_FECHA.test(valores.fechaDesde) && valores.fechaDesde <= fechaVigente) {
      ctx.addIssue({ code: 'custom', path: ['fechaDesde'], message: 'Elige un día posterior a la fecha contable vigente.' })
    }
  })

export type FeriadoFormInput = z.input<typeof feriadoFormSchema>
export type FeriadoFormData = z.output<typeof feriadoFormSchema>

export const valoresIniciales = (feriado: Feriado | null, soloLocal = false): FeriadoFormInput => ({
  nombre: feriado?.nombre ?? '',
  fechaDesde: feriado?.fechaDesde ?? '',
  fechaHasta: feriado?.fechaHasta ?? '',
  local: feriado ? esLocal(feriado) : soloLocal,
  idCiudad: feriado?.idCiudad ? String(feriado.idCiudad) : '',
  trasladado: feriado?.esTrasladado ?? false,
  fechaOriginal: feriado?.fechaOriginal ?? '',
  motivoTraslado: feriado?.motivoTraslado ?? '',
})

export function aEntrada(datos: FeriadoFormData): FeriadoEntrada {
  const { nombre, fechaDesde, fechaHasta } = datos
  return {
    nombre,
    fechaDesde,
    fechaHasta,
    ...(datos.local && { idCiudad: Number(datos.idCiudad) }),
    ...(datos.trasladado && { fechaOriginal: datos.fechaOriginal, motivoTraslado: datos.motivoTraslado }),
  }
}

/** Solo lo que cambió respecto del feriado guardado; `null` si no cambió nada */
export function aParche(feriado: Feriado, datos: FeriadoFormData): FeriadoParche | null {
  const parche: FeriadoParche = {}
  if (datos.nombre !== feriado.nombre) parche.nombre = datos.nombre
  if (datos.fechaDesde !== feriado.fechaDesde) parche.fechaDesde = datos.fechaDesde
  if (datos.fechaHasta !== feriado.fechaHasta) parche.fechaHasta = datos.fechaHasta
  if (esLocal(feriado) && Number(datos.idCiudad) !== feriado.idCiudad) parche.idCiudad = Number(datos.idCiudad)
  if (!datos.trasladado) {
    if (feriado.esTrasladado || feriado.fechaOriginal !== null) {
      parche.fechaOriginal = null
      parche.motivoTraslado = null
    }
  } else if (datos.fechaOriginal !== feriado.fechaOriginal || datos.motivoTraslado !== feriado.motivoTraslado) {
    parche.fechaOriginal = datos.fechaOriginal
    parche.motivoTraslado = datos.motivoTraslado
  }
  return Object.keys(parche).length ? parche : null
}

/** Rige solo en una ciudad y no cambia el calendario contable */
export const esLocal = (feriado: Pick<Feriado, 'festivaNacional'>) => !feriado.festivaNacional

/** Se cambia o se borra solo si aún no empieza; uno nacional, además, solo con el permiso de plataforma */
export const esModificable = (feriado: Pick<Feriado, 'fechaDesde' | 'festivaNacional'>, fechaVigente: string, esPlataforma: boolean) =>
  feriado.fechaDesde > fechaVigente && (esPlataforma || esLocal(feriado))

const MENSAJES: Record<string, string> = {
  FERIADO_LOCAL_NO_SOPORTADO: 'Los feriados locales todavía no se pueden cambiar desde aquí.',
  RANGO_INVALIDO: 'El último día no puede ser anterior al primero.',
  RANGO_DEMASIADO_LARGO: `Un feriado dura como máximo ${MAXIMO_DIAS_FERIADO} días.`,
  TRASLADO_INCOMPLETO: 'Un traslado necesita el día original y el motivo.',
  TRASLADO_INVALIDO: 'El día original no puede caer dentro del descanso trasladado.',
  CAMBIO_VACIO: 'No cambiaste nada.',
  FERIADO_NO_ENCONTRADO: 'El feriado ya no existe. Recarga la lista.',
  FERIADO_DUPLICADO: 'Se cruza con otro feriado del mismo alcance, o ya existe uno con ese nombre y ese primer día.',
  FERIADO_AMBITO_INMUTABLE: 'Un feriado nacional no pasa a ser local. Elimínalo y regístralo con su ciudad.',
  CIUDAD_NO_ENCONTRADA: 'La ciudad elegida no existe en el catálogo.',
  FECHA_EN_CURSO: 'Solo se pueden cambiar días posteriores a la fecha contable vigente.',
  DIA_CERRADO: 'Uno de los días ya está cerrado contablemente.',
  PERIODO_CERRADO: 'El mes de una de las fechas ya está cerrado.',
  FECHA_CON_MOVIMIENTOS: 'Una de las fechas ya tiene asientos u operaciones registradas.',
  ACCESO_EXCLUSIVO_MATRIZ: 'Los feriados solo se cambian desde la agencia Matriz.',
  USUARIO_INTERNO_NO_VINCULADO: 'Tu usuario no está habilitado para esta operación. Pide al administrador que lo vincule.',
}

export function mensajeErrorFeriados(error: ApiError, operacion: 'consulta' | 'mantenimiento', traducir: (texto: string) => string = texto => texto) {
  if (esNoDisponible(error)) return traducir(MENSAJE_NO_DISPONIBLE)
  if (Object.hasOwn(MENSAJES, error.code)) return traducir(MENSAJES[error.code])
  if (error.status === 403) {
    return operacion === 'consulta' ? traducir('Tu rol no tiene acceso a los feriados.') : traducir('Tu rol no puede cambiar los feriados.')
  }
  return error.message
}

/** «1 ene 2027» o «24 – 25 dic 2026» */
export function rangoFeriado(feriado: Pick<Feriado, 'fechaDesde' | 'fechaHasta'>, formatear: (iso: string) => string) {
  return feriado.fechaDesde === feriado.fechaHasta
    ? formatear(feriado.fechaDesde)
    : `${formatear(feriado.fechaDesde)} – ${formatear(feriado.fechaHasta)}`
}
