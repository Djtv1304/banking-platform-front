import type { EstadoAgencia, TipoAgencia } from '@/features/organizacion/api/agencias.contract'

/* Reglas de pantalla de la administración de agencias, sin UI para probarlas aparte */

export const ETIQUETA_ESTADO: Record<EstadoAgencia, string> = { A: 'Activa', I: 'Inactiva', C: 'Cerrada', E: 'Eliminada' }

export const TIPOS_AGENCIA = ['Matriz', 'Sucursal', 'Agencia', 'Ventanilla', 'Movil', 'CNB'] as const
export const ETIQUETA_TIPO: Record<TipoAgencia, string> = {
  Matriz: 'Matriz', Sucursal: 'Sucursal', Agencia: 'Agencia', Ventanilla: 'Ventanilla', Movil: 'Móvil', CNB: 'Corresponsal no bancario',
}

export type AccionEstado = 'desactivar' | 'activar' | 'eliminar' | 'restaurar'

export function accionEstado(estado: EstadoAgencia): 'desactivar' | 'activar' | null {
  if (estado === 'A') return 'desactivar'
  if (estado === 'I') return 'activar'
  return null
}

/** Atributos de accesibilidad del control según tenga error o ayuda */
export const a11yCampo = (id: string, error?: string, ayuda?: string) => ({
  'aria-invalid': !!error,
  'aria-describedby': error ? `${id}-error` : ayuda ? `${id}-ayuda` : undefined,
})
