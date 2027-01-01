import type { ActividadOficina, MatrizOficina, TipoAgencia } from '@/features/organizacion/api/agencias.contract'

/** Transacciones que el backend contrasta con la matriz (PAR-006) */
export const TRANSACCIONES_MATRIZ = [
  'Deposito', 'Retiro', 'Transferencia_Enviada', 'Desembolso_Credito', 'Pago_Credito',
  'Aporte_Certificado', 'Aporte_Debito_Ahorro', 'Redencion_Certificado', 'Ejecucion_Retencion',
] as const

export type Fila = MatrizOficina['actividades'][number]
export const claveFila = (f: Pick<Fila, 'codigoTransaccion' | 'idProducto'>) => `${f.codigoTransaccion}:${f.idProducto ?? ''}`

/**
 * La matriz completa del tipo, fila a fila: sin configurar, todo permitido (es lo que rige hoy);
 * configurada, lo que no figura está bloqueado. Las excepciones por producto se conservan.
 */
export function filasDelTipo(actividades: readonly ActividadOficina[], tipo: TipoAgencia, interbancarias: readonly string[] = []) {
  const delTipo = actividades.filter((a) => a.tipoAgencia === tipo)
  const configurado = delTipo.length > 0
  const codigos = [...new Set<string>([...TRANSACCIONES_MATRIZ, ...interbancarias, ...delTipo.map((a) => a.codigoTransaccion)])]
  const generales: Fila[] = codigos.map((codigoTransaccion) => ({
    codigoTransaccion,
    idProducto: null,
    permitida: configurado ? delTipo.some((a) => a.codigoTransaccion === codigoTransaccion && a.idProducto === null && a.permitida) : true,
  }))
  const porProducto: Fila[] = delTipo
    .filter((a) => a.idProducto !== null)
    .map(({ codigoTransaccion, idProducto, permitida }) => ({ codigoTransaccion, idProducto, permitida }))
  return { configurado, filas: [...generales, ...porProducto] }
}

/** El detalle de una solicitud trae `antes` en snake_case y `despues` en camelCase */
export function normalizarFilas(valor: unknown): Fila[] {
  if (!Array.isArray(valor)) return []
  return valor.flatMap((item: unknown) => {
    if (!item || typeof item !== 'object') return []
    const f = item as Record<string, unknown>
    const codigoTransaccion = f.codigoTransaccion ?? f.codigo_transaccion
    const idProducto = f.idProducto ?? f.id_producto
    return typeof codigoTransaccion === 'string'
      ? [{ codigoTransaccion, idProducto: typeof idProducto === 'number' ? idProducto : null, permitida: f.permitida === true }]
      : []
  })
}
