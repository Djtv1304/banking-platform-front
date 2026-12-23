/**
 * E4-08 (#386) · Inicio de la contabilidad: tipo del asiento manual y mensajes de la confirmación.
 */
import type { TipoAsiento } from '@/features/contabilidad/api/tipos-conceptos.contract'
import type { ApiError } from '@/shared/api'

export type TipoAsientoManual = 'MANUAL' | 'APERTURA'

/** Código del tipo de asiento que el backend guarda para la apertura (repository.TIPO_ASIENTO_APERTURA) */
export const CODIGO_TIPO_APERTURA = 'MANUAL_APERTURA'

/** `?tipo=APERTURA` en «nuevo asiento»; cualquier otro valor es un asiento manual */
export const tipoDeConsulta = (valor: string | null): TipoAsientoManual => (valor === 'APERTURA' ? 'APERTURA' : 'MANUAL')

/** El borrador guardado sólo trae `idTipoAsiento`: el código sale del catálogo de tipos */
export function tipoDeBorrador(idTipoAsiento: number, tipos: readonly Pick<TipoAsiento, 'idTipoAsiento' | 'codigo'>[]): TipoAsientoManual {
  const codigo = tipos.find(tipo => tipo.idTipoAsiento === idTipoAsiento)?.codigo
  return codigo?.trim().toUpperCase() === CODIGO_TIPO_APERTURA ? 'APERTURA' : 'MANUAL'
}

const MENSAJES: Record<string, string> = {
  APERTURA_YA_REGISTRADA: 'Ya hay un asiento de apertura contabilizado: no hace falta empezar desde cero.',
  APERTURA_YA_CONFIRMADA: 'El inicio desde cero ya estaba confirmado.',
  USUARIO_INTERNO_NO_VINCULADO: 'Tu usuario no está vinculado a un funcionario: pide a un administrador que lo vincule.',
}

export function mensajeErrorApertura(error: ApiError, traducir: (texto: string) => string = texto => texto): string {
  if (Object.hasOwn(MENSAJES, error.code)) return traducir(MENSAJES[error.code])
  if (error.status === 403) return traducir('Tu rol no puede confirmar el inicio de la contabilidad.')
  return error.message
}
