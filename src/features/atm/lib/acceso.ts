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

export const formatearTexto = (monto: string) => `$ ${monto}`
