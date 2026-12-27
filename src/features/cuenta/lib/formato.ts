import { LOCALES, type Language } from '@/shared/i18n/language-store'
import type { Agencia } from '@/features/catalogos'
import { CODIGO_TIPO_CERTIFICADO, type TipoCuenta } from '@/features/organizacion/api/productos.contract'
import { ESTADOS_CUENTA, type EstadoCuenta } from '@/features/cuenta/api/cuentas.contract'

/* Cómo se muestran los datos de una cuenta (sin UI, para poder probarlo aparte) */

/** La cooperativa opera solo en USD: «$1.234,50» */
export const formatearMonto = (valor: number, language: Language = 'es') => new Intl.NumberFormat(LOCALES[language], { style: 'currency', currency: 'USD' }).format(valor)

/** Fecha ISO (UTC) en la hora local del navegador; `null` si no es una fecha válida */
export function formatearFechaConsulta(iso: string, language: Language = "es") {
  const fecha = new Date(iso)
  return Number.isNaN(fecha.getTime()) ? null : new Intl.DateTimeFormat(LOCALES[language], { dateStyle: 'long', timeStyle: 'medium' }).format(fecha)
}

const ETIQUETAS_ESTADO: Record<EstadoCuenta, string> = {
  ACTIVA: 'Activa',
  INACTIVA: 'Inactiva',
  BLOQUEADA: 'Bloqueada',
  CERRADA: 'Cerrada',
  PendienteDeposito: 'Pendiente de depósito',
  Anulada: 'Anulada',
}

export const etiquetaEstado = (estado: EstadoCuenta, certificado = false) =>
  certificado && estado === 'PendienteDeposito' ? 'Pendiente del primer aporte' : ETIQUETAS_ESTADO[estado]

export const etiquetaTipoCuenta = (tipo: TipoCuenta) =>
  tipo === CODIGO_TIPO_CERTIFICADO ? 'Certificados de aportación' : tipo

export const esDeCertificados = ({ codigoTipoProducto, tipoCuenta }: {
  codigoTipoProducto?: string | null; tipoCuenta?: string | null
}) => (codigoTipoProducto ?? tipoCuenta) === CODIGO_TIPO_CERTIFICADO

export const OPCIONES_ESTADO = ESTADOS_CUENTA.map((estado) => ({ value: estado, label: etiquetaEstado(estado) }))

/**
 * «001 · MATRIZ»: el `idAgencia` de 3 caracteres (lo que filtra CTA-02 y trae cada cuenta) y el
 * nombre del catálogo. Hoy CAT-06 usa el código de la agencia como nombre.
 */
export const etiquetaAgencia = ({ idAgencia, nombre }: Pick<Agencia, 'idAgencia' | 'nombre'>) =>
  nombre && nombre !== idAgencia ? `${idAgencia} · ${nombre}` : idAgencia
