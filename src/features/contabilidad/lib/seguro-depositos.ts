import type { ApiError } from '@/shared/api'
import { MENSAJE_NO_DISPONIBLE, esNoDisponible } from '@/features/contabilidad/lib/mensajes'

export const FUNCION_CONSULTAR_SEGURO = 'contabilidad.seguroDepositos.consultar'

const PORCENTAJE = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 4 })

/** Las tasas llegan ya en porcentaje: 0.6 → «0,6 %» */
export const formatearTasaSeguro = (tasa: number) => `${PORCENTAJE.format(tasa)} %`

const PARAMETROS: Record<string, string> = {
  SEGURO_DEPOSITOS_PRIMA_FIJA: 'Tasa de la prima fija',
  SEGURO_DEPOSITOS_PRIMA_VARIABLE: 'Tasa de la prima variable',
  SEGURO_DEPOSITOS_COBERTURA: 'Cobertura por cliente',
}

/** Qué falta para poder calcular: los parámetros por su nombre y lo demás como lo describe el backend */
export const faltantesSeguro = (error: ApiError, traducir: (texto: string) => string = texto => texto) => error.bloqueos.map((bloqueo) => PARAMETROS[bloqueo] ? traducir(PARAMETROS[bloqueo]) : bloqueo)

export function mensajeErrorSeguro(error: ApiError, traducir: (texto: string) => string = texto => texto) {
  if (esNoDisponible(error)) return traducir(MENSAJE_NO_DISPONIBLE)
  if (error.code === 'PARAMETRO_SIN_VALOR') return traducir('No se puede calcular: faltan parámetros con un valor vigente al último día contable del mes.')
  if (error.code === 'MES_SIN_DIAS_CONTABLES') return traducir('El calendario no tiene días contables en ese mes.')
  if (error.code === 'ACCESO_EXCLUSIVO_MATRIZ') return traducir('El seguro de depósitos solo se consulta desde la agencia Matriz.')
  if (error.status === 403) return traducir('Tu rol no tiene acceso al seguro de depósitos.')
  // NO_CUBIERTOS_SIN_CUENTA: el backend distingue tres causas en su propio mensaje
  return error.message
}
