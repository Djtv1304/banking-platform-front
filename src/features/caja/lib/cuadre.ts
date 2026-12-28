import { z } from 'zod'
import { useAuthStore } from '@/features/auth'
import { translate } from '@/shared/i18n/catalog'
import type { Language } from '@/shared/i18n/language-store'

import type { TonoInsignia } from '@/shared/ui'
import { armarDesglose, totalDesglose, type Cantidades } from '@/features/boveda'

import type { Cuadre, SolicitarDevolucion, SolicitudDevolucion } from '@/features/caja/api/caja.contract'
import { idElegido, validarPiezas } from '@/features/caja/lib/dotacion'
import { formatearMonto } from '@/features/caja/lib/formato'

/* Cuadre y cierre de la jornada (E7-09), sin UI para poder probarlo aparte */

export const PASOS_CUADRE = ['iniciar', 'contar', 'autorizar', 'devolver', 'cerrar'] as const
export type PasoCuadre = (typeof PASOS_CUADRE)[number]

export const TITULO_PASO: Record<PasoCuadre, string> = {
  iniciar: 'Hoja de cuadre',
  contar: 'Conteo del efectivo',
  autorizar: 'Autorización de la diferencia',
  devolver: 'Devolución a la bóveda',
  cerrar: 'Cierre de la jornada',
}

const cero = (valor: number | null | undefined) => Math.round((valor ?? 0) * 100) === 0

/** Cómo va la devolución: las solicitudes que esperan al supervisor y si la de este cuadre ya se confirmó */
export interface EstadoDevolucion {
  pendientes: SolicitudDevolucion[]
  entregada: boolean
}

/**
 * En qué paso está la jornada, según lo que guarda el back (así se retoma tras recargar o volver a iniciar
 * sesión). La diferencia se autoriza antes de devolver: sin eso el supervisor no puede confirmar la devolución.
 */
export function pasoCuadre(cuadre: Cuadre | null, devolucion?: EstadoDevolucion): PasoCuadre {
  if (cuadre === null) return 'iniciar'
  if (cuadre.saldoFinalFisico == null) return 'contar'
  if (!cero(cuadre.diferenciaDinero) && cuadre.idAutorizadoPor == null) return 'autorizar'
  if (devolucion?.pendientes.length || (!cero(cuadre.saldoFinalFisico) && !devolucion?.entregada)) return 'devolver'
  return 'cerrar'
}

interface CierreJornada {
  idJornada: number
  cuadre: Cuadre | null
  devoluciones: SolicitudDevolucion[]
}

/** Lo que espera al supervisor en todas las ventanillas: diferencias sin autorizar y devoluciones sin confirmar */
export function cierresPorResolver(cierres: readonly (CierreJornada | undefined)[]) {
  const cargados = cierres.filter((cierre) => cierre !== undefined)
  return {
    diferencias: cargados.flatMap(({ idJornada, cuadre }) => (cuadre && pasoCuadre(cuadre) === 'autorizar' ? [{ idJornada, cuadre }] : [])),
    devoluciones: cargados.flatMap(({ idJornada, devoluciones }) => devoluciones.map((solicitud) => ({ idJornada, solicitud }))),
  }
}

export const ESTADO_CUADRE: Record<string, { texto: string; tono: TonoInsignia }> = {
  PENDIENTE: { texto: 'Sin contar', tono: 'neutro' },
  CUADRADO: { texto: 'Cuadrado', tono: 'exito' },
  SOBRANTE: { texto: 'Sobrante', tono: 'advertencia' },
  FALTANTE: { texto: 'Faltante', tono: 'peligro' },
}

export const estadoCuadre = (estado: string) => ESTADO_CUADRE[estado.trim().toUpperCase()] ?? { texto: estado, tono: 'neutro' as TonoInsignia }

/** «Faltante de $5,00», «Sobrante de $2,50» o «Sin diferencia» */
export function textoDiferencia(diferencia: number | null | undefined, language: Language = 'es') {
  if (diferencia == null) return translate(language, 'Sin contar')
  if (cero(diferencia)) return translate(language, 'Sin diferencia')
  return translate(language, diferencia < 0 ? 'Faltante de {monto}' : 'Sobrante de {monto}', { monto: formatearMonto(Math.abs(diferencia), language) })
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

/** Los borradores de una cooperativa no se leen con la sesión de otra */
const deLaCooperativa = () => useAuthStore.getState().user?.idOrganizacion ?? ''

const claveConteo = (idJornada: number) => `caja:conteo:${deLaCooperativa()}:${idJornada}`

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

/*
 * El back no dice si una devolución se confirmó: solo deja de listarla. Como nada más el cajero la cancela,
 * una enviada que ya no está pendiente se da por confirmada, y el cierre lo comprueba (EFECTIVO_NO_DEVUELTO).
 */
const claveDevolucion = (idCuadre: number) => `caja:devolucion:${deLaCooperativa()}:${idCuadre}`

export function recordarDevolucion(idCuadre: number) {
  try {
    sessionStorage.setItem(claveDevolucion(idCuadre), 'enviada')
  } catch {
    // Sin almacenamiento, el cajero indica que ya la entregó
  }
}

export function olvidarDevolucion(idCuadre: number) {
  try {
    sessionStorage.removeItem(claveDevolucion(idCuadre))
  } catch {
    // Nada que borrar
  }
}

function devolucionEnviada(idCuadre: number) {
  try {
    return sessionStorage.getItem(claveDevolucion(idCuadre)) !== null
  } catch {
    return false
  }
}

export function estadoDevolucion(idCuadre: number, pendientes: SolicitudDevolucion[]): EstadoDevolucion {
  const pendiente = pendientes.some((solicitud) => solicitud.datos.idCuadreCaja === idCuadre)
  if (pendiente) recordarDevolucion(idCuadre)
  return { pendientes, entregada: !pendiente && devolucionEnviada(idCuadre) }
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
      (valor): SolicitarDevolucion => ({
        idCuadreCaja,
        idBovedaDestino: idElegido(valor.idBovedaDestino) as number,
        autorizadoPor: idElegido(valor.autorizadoPor) as number,
        desglose: armarDesglose(valor.cantidades),
        ...(valor.observacion ? { observacion: valor.observacion } : {}),
      }),
    )
