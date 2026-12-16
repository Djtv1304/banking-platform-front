import type { CupoCanal } from '@/features/organizacion/api/productos.contract'
import type { EntradaCupoVigencia } from '@/features/organizacion/api/programacion.contract'

/** Canales sin cupo cuando el subproducto sí tiene cupo en otro canal (si no tiene ninguno no hay hueco que señalar) */
export const canalesSinCupo = (canales: readonly CupoCanal[]): CupoCanal[] =>
  canales.some((c) => c.habilitado) ? canales.filter((c) => !c.habilitado) : []

export const mensajeSinCupo = (c: Pick<CupoCanal, 'codigoCanal' | 'nombreCanal'>) =>
  `Sin cupo para ${c.nombreCanal}: las operaciones ${c.codigoCanal === 'ATM' ? 'en ATM' : `por ${c.nombreCanal.toLowerCase()}`} serán rechazadas.`

export const rutaCuposCanal = (idSubProducto: number) => `/productos/subproductos/${idSubProducto}/condiciones?tab=cupos`

const IMPORTES = ['cupoDiarioMaximo', 'cupoMensualMaximo', 'montoMaxTransaccion', 'maxTransaccionesDia'] as const

/** Qué cambia el conjunto que se enviará respecto al vigente (el backend recibe siempre el conjunto completo) */
export function resumenCupos(vigente: readonly EntradaCupoVigencia[], nuevo: readonly EntradaCupoVigencia[]) {
  const antes = new Map(vigente.map((f) => [f.idCanal, f]))
  const r = { agregan: [] as string[], quitan: [] as string[], modifican: [] as string[], sinCambios: [] as string[] }
  for (const f of nuevo) {
    const a = antes.get(f.idCanal)
    if (f.habilitado && !a?.habilitado) r.agregan.push(f.nombreCanal)
    else if (!f.habilitado && a?.habilitado) r.quitan.push(f.nombreCanal)
    else if (f.habilitado && IMPORTES.some((k) => f[k] !== a?.[k])) r.modifican.push(f.nombreCanal)
    else if (f.habilitado) r.sinCambios.push(f.nombreCanal)
  }
  return r
}
