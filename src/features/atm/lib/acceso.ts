import type { CuentaContable } from '@/features/contabilidad/api/contabilidad.contract'
import { hasPermission, PERMISOS } from '@/shared/lib/permisos'

/* Acceso a la administración de ATM según los permisos atm-* de WorkOS. El servidor vuelve a validar cada operación. */
export function accesoAtm(acciones: readonly string[]) {
  const puede = (permiso: keyof typeof PERMISOS) => hasPermission(acciones, permiso)
  return {
    /** Ver terminales, solicitudes y cuadres */
    consultar: puede('atmConsultar'),
    /** Cambiar estado, pedir efectivo, confirmar o rechazar solicitudes, abrir cuadre y arqueo */
    operar: puede('atmOperar'),
    /** Alta y edición de ATM y configuración de gavetas */
    administrar: puede('atmAdministrar'),
  }
}

export const formatearMonto = (valor: number | null | undefined) =>
  valor === null || valor === undefined ? '—' : `${valor < 0 ? '-' : ''}${new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(Math.abs(valor))}`

export const EXTENSION_CSV = /\.csv$/i

/** Validación local del archivo de liquidación; el servidor vuelve a validarlo */
export function validarArchivoLiquidacion(archivo: { name: string; size: number }, maxBytes: number) {
  if (!EXTENSION_CSV.test(archivo.name)) return 'El archivo debe ser un CSV (.csv).'
  if (archivo.size === 0) return 'El archivo está vacío.'
  if (archivo.size > maxBytes) return 'El archivo supera el máximo de 1 MiB.'
  return null
}

/** El simulador usa un HSM simulado: solo existe (botón y ruta) en desarrollo, nunca en el build desplegado. */
export const simuladorHabilitado = (dev: boolean = import.meta.env.DEV) => dev

export const formatearTexto = (monto: string) => `$ ${monto}`

const MAX_CUENTAS_VISIBLES = 40
/** Fondos disponibles (11: caja y 1103 bancos y otras instituciones) y la cuenta por cobrar a redes (16909005) que usan las plantillas RED_*. */
const PREFIJO_FONDOS_DISPONIBLES = '11'
const CODIGO_POR_COBRAR_REDES = '16909005'

/**
 * El contrato del plan no marca cuáles son cuentas bancarias: se ofrecen solo las de fondos disponibles (código 11…) y la cuenta por cobrar a redes, de movimiento (imputables y activas),
 * de naturaleza deudora y tipo ACTIVO (una cuenta en el banco es un activo), ordenadas por código y acotadas por la
 * búsqueda; la cuenta ya elegida se conserva siempre para no perder la selección.
 */
export function cuentasBanco(plan: CuentaContable[], busqueda: string, elegida: string) {
  const q = busqueda.trim().toLowerCase()
  const lista = plan
    .filter((c) => c.esImputable && c.estado === 'Activo' && c.naturaleza.toUpperCase() === 'DEUDORA' && (c.tipoCuenta ?? 'ACTIVO').toUpperCase() === 'ACTIVO')
    .filter((c) => c.codigoCuenta.startsWith(PREFIJO_FONDOS_DISPONIBLES) || c.codigoCuenta === CODIGO_POR_COBRAR_REDES)
    .filter((c) => !q || c.codigoCuenta.toLowerCase().includes(q) || c.nombreCuenta.toLowerCase().includes(q))
    .sort((a, b) => a.codigoCuenta.localeCompare(b.codigoCuenta, 'es', { numeric: true }))
  const visibles = lista.slice(0, MAX_CUENTAS_VISIBLES)
  const actual = plan.find((c) => String(c.idCuentaContable) === elegida)
  return actual && !visibles.includes(actual) ? [actual, ...visibles] : visibles
}
