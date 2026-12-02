import { z } from 'zod'

import type { TonoInsignia } from '@/shared/ui'
import { armarDesglose, totalDesglose, type Cantidades } from '@/features/boveda'

import type { Cuadre, RegistrarDevolucion } from '@/features/caja/api/caja.contract'
import { idElegido, validarPiezas } from '@/features/caja/lib/dotacion'
import { formatearMonto } from '@/features/caja/lib/formato'

/* Cuadre y cierre de la jornada (E7-09), sin UI para poder probarlo aparte */

export const PASOS_CUADRE = ['iniciar', 'contar', 'devolver', 'autorizar', 'cerrar'] as const
export type PasoCuadre = (typeof PASOS_CUADRE)[number]

export const TITULO_PASO: Record<PasoCuadre, string> = {
  iniciar: 'Hoja de cuadre',
  contar: 'Conteo del efectivo',
  devolver: 'Devolución a la bóveda',
  autorizar: 'Autorización de la diferencia',
  cerrar: 'Cierre de la jornada',
}

const cero = (valor: number | null | undefined) => Math.round((valor ?? 0) * 100) === 0

/**
 * En qué paso está la jornada, según lo que guarda el back (así se retoma tras recargar o volver a iniciar
 * sesión). Mientras quede efectivo contado en la ventanilla falta devolverlo; con la ventanilla en 0 solo
 * falta la autorización, si hay diferencia, y el cierre.
 */
export function pasoCuadre(cuadre: Cuadre | null): PasoCuadre {
  if (cuadre === null) return 'iniciar'
  if (cuadre.saldoFinalFisico == null) return 'contar'
  if (!cero(cuadre.saldoFinalFisico)) return 'devolver'
  if (!cero(cuadre.diferenciaDinero) && cuadre.idAutorizadoPor == null) return 'autorizar'
  return 'cerrar'
}

export const ESTADO_CUADRE: Record<string, { texto: string; tono: TonoInsignia }> = {
  PENDIENTE: { texto: 'Sin contar', tono: 'neutro' },
  CUADRADO: { texto: 'Cuadrado', tono: 'exito' },
  SOBRANTE: { texto: 'Sobrante', tono: 'advertencia' },
  FALTANTE: { texto: 'Faltante', tono: 'peligro' },
}

export const estadoCuadre = (estado: string) => ESTADO_CUADRE[estado.trim().toUpperCase()] ?? { texto: estado, tono: 'neutro' as TonoInsignia }

/** «Faltante de $5,00», «Sobrante de $2,50» o «Sin diferencia» */
export function textoDiferencia(diferencia: number | null | undefined) {
  if (diferencia == null) return 'Sin contar'
  if (cero(diferencia)) return 'Sin diferencia'
  return `${diferencia < 0 ? 'Faltante' : 'Sobrante'} de ${formatearMonto(Math.abs(diferencia))}`
}

/** Renglones de la hoja de cuadre: lo que entra suma, lo que sale resta */
export function renglonesHoja(cuadre: Cuadre) {
  return [
    { concepto: 'Dinero inicial', monto: cuadre.saldoInicial, signo: '' },
    { concepto: 'Dotaciones recibidas', monto: cuadre.totalDotaciones, signo: '+' },
    { concepto: 'Depósitos', monto: cuadre.totalDepositos, signo: '+' },
    { concepto: 'Pagos', monto: cuadre.totalPagos, signo: '+' },
    { concepto: 'Retiros', monto: cuadre.totalRetiros, signo: '−' },
    { concepto: 'Devoluciones a la bóveda', monto: cuadre.totalDevolucionesBoveda, signo: '−' },
  ]
}

/* ── El conteo se guarda en la pestaña para no perderlo si la sesión expira ── */

const claveConteo = (idJornada: number) => `caja:conteo:${idJornada}`

export function leerConteoGuardado(idJornada: number): Cantidades {
  try {
    const crudo = sessionStorage.getItem(claveConteo(idJornada))
    const valor: unknown = crudo ? JSON.parse(crudo) : null
    return z.record(z.string(), z.string()).catch({}).parse(valor ?? {})
  } catch {
    return {}
  }
}

export function guardarConteo(idJornada: number, cantidades: Cantidades) {
  try {
    sessionStorage.setItem(claveConteo(idJornada), JSON.stringify(cantidades))
  } catch {
    // Sin almacenamiento (modo privado o lleno) el conteo vive solo en el formulario
  }
}

export function olvidarConteo(idJornada: number) {
  try {
    sessionStorage.removeItem(claveConteo(idJornada))
  } catch {
    // Nada que borrar
  }
}

/* ── Formularios ─────────────────────────────────────────────────────── */

export const OBSERVACION_CUADRE_MAXIMA = 500

const observacion = z
  .string()
  .trim()
  .max(OBSERVACION_CUADRE_MAXIMA, `Máximo ${OBSERVACION_CUADRE_MAXIMA} caracteres.`)
  .transform((valor) => valor || undefined)

export interface ConteoForm {
  cantidades: Cantidades
  observaciones: string
}

/** El conteo puede ser 0: una ventanilla sin efectivo también se cuadra */
export const conteoFormSchema = z
  .object({ cantidades: z.record(z.string(), z.string()), observaciones: observacion })
  .superRefine((valor, ctx) => validarPiezas(valor.cantidades, ctx))

export interface DevolucionForm {
  idBovedaDestino: string
  autorizadoPor: string
  observacion: string
  cantidades: Cantidades
}

/**
 * Se devuelve todo lo contado, en una sola devolución (el back no admite otra): las piezas deben sumar
 * exactamente el conteo registrado.
 */
export const devolucionFormSchema = (idCuadreCaja: number, contado: number, valores: ReadonlyMap<number, number>) =>
  z
    .object({
      idBovedaDestino: z.string(),
      autorizadoPor: z.string(),
      observacion,
      cantidades: z.record(z.string(), z.string()),
    })
    .superRefine((valor, ctx) => {
      if (idElegido(valor.idBovedaDestino) === null) ctx.addIssue({ code: 'custom', path: ['idBovedaDestino'], message: 'Elige la bóveda que recibe el efectivo.' })
      if (idElegido(valor.autorizadoPor) === null) ctx.addIssue({ code: 'custom', path: ['autorizadoPor'], message: 'Elige el supervisor que recibe el efectivo.' })
      validarPiezas(valor.cantidades, ctx, 'Ingresa las piezas que devuelves.')
      const total = totalDesglose(armarDesglose(valor.cantidades), valores)
      if (armarDesglose(valor.cantidades).length > 0 && Math.round(total * 100) !== Math.round(contado * 100)) {
        ctx.addIssue({ code: 'custom', path: ['cantidades'], message: `Las piezas deben sumar lo que contaste: ${formatearMonto(contado)}.` })
      }
    })
    .transform(
      (valor): RegistrarDevolucion => ({
        idCuadreCaja,
        idBovedaDestino: idElegido(valor.idBovedaDestino) as number,
        autorizadoPor: idElegido(valor.autorizadoPor) as number,
        desglose: armarDesglose(valor.cantidades),
        ...(valor.observacion ? { observacion: valor.observacion } : {}),
      }),
    )
