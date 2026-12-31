/* Tipos de transacción del backend (`Transacciones.TipoTransaccion`) y su nombre para mostrar */

/** Valores de `Transacciones.TipoTransaccion` que hoy registra el backend */
export const TIPOS_TRANSACCION = [
  'Deposito',
  'Retiro',
  'Transferencia_Enviada',
  'Transferencia_Recibida',
  'Desembolso_Credito',
  'Pago_Credito',
  'Pago_Tarjeta',
  'Aporte_Certificado',
  'Aporte_Debito_Ahorro',
  'Redencion_Certificado',
  'Ejecucion_Retencion',
  'Pago_Interes',
  'Cobro_Comision',
  'Consulta',
  'Reverso',
] as const

const TIPOS: Record<string, string> = {
  Deposito: 'Depósito',
  Transferencia_Enviada: 'Transferencia enviada',
  Transferencia_Recibida: 'Transferencia recibida',
  Desembolso_Credito: 'Desembolso de crédito',
  Pago_Credito: 'Pago de crédito',
  Pago_Tarjeta: 'Pago de tarjeta',
  Aporte_Certificado: 'Aporte a certificados',
  Aporte_Debito_Ahorro: 'Aporte desde ahorros',
  Ejecucion_Retencion: 'Pago judicial',
  Redencion_Certificado: 'Pago de redención de certificados',
  Pago_Interes: 'Pago de intereses',
  Cobro_Comision: 'Cobro de comisión',
}

export const etiquetaTipo = (tipo: string | null | undefined) => (tipo ? TIPOS[tipo] ?? tipo.replaceAll('_', ' ') : '—')

export function etiquetaMovimiento(tipo: string, movimiento: string) {
  if (tipo === 'Transferencia_Enviada' || tipo === 'Transferencia_Recibida') {
    if (movimiento === 'C') return etiquetaTipo('Transferencia_Recibida')
    if (movimiento === 'D') return etiquetaTipo('Transferencia_Enviada')
  }
  return etiquetaTipo(tipo)
}
