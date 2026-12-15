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
