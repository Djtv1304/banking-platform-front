import type { TasaInteres, TipoTasa } from '@/features/catalogos'
import type { ProductoAdmin, TipoProductoAdmin, Vinculos } from '@/features/organizacion/api/productos.contract'

/* Reglas del checklist de vínculos: las mismas que valida el backend (productos/vinculos.py). */

const TASAS_POR_TIPO: Record<TipoProductoAdmin, readonly TipoTasa[]> = {
  Credito: ['CREDITO'],
  Cuenta: ['AHORRO'],
  Inversion: ['INVERSION'],
  Tarjeta: ['TARJETA_COMPRA', 'TARJETA_AVANCE', 'TARJETA_DIFERIDO', 'TARJETA_EXTERIOR', 'TARJETA_MORA'],
}

/** Tasas que puede vincular el producto: las de su tipo (y de su tipo de crédito, si es crédito) */
export function tasasPermitidas(producto: ProductoAdmin, tasas: readonly TasaInteres[]) {
  return tasas.filter(
    (t) =>
      TASAS_POR_TIPO[producto.tipoProducto].includes(t.tipoTasa) &&
      (producto.tipoProducto !== 'Credito' || t.idTipoCredito === producto.idTipoCredito),
  )
}

/** Un catálogo sin grupo (anterior a los grupos) sirve a todos los productos */
const delGrupo = (idGrupo: number | null | undefined, producto: ProductoAdmin) =>
  idGrupo == null || idGrupo === producto.idGrupoProducto

/** Comisiones y recargos del producto; en crédito, solo recargos (Res. 165-2015-F art. 12) */
export function comisionesPermitidas<T extends { idGrupoProducto?: number | null; naturaleza: 'COMISION' | 'RECARGO' }>(
  producto: ProductoAdmin,
  comisiones: readonly T[],
) {
  return comisiones.filter(
    (c) => delGrupo(c.idGrupoProducto, producto) && (producto.tipoProducto !== 'Credito' || c.naturaleza === 'RECARGO'),
  )
}

export function segurosPermitidos<T extends { idGrupoProducto?: number | null }>(producto: ProductoAdmin, seguros: readonly T[]) {
  return seguros.filter((s) => delGrupo(s.idGrupoProducto, producto))
}

export const VINCULOS_VACIOS: Vinculos = { tasasInteres: [], comisiones: [], seguros: [], sistemasAmortizacion: [] }

/** Copia sin la herencia: es lo que se envía en el PUT */
export const soloPropios = (v: Vinculos): Vinculos => ({
  tasasInteres: [...v.tasasInteres],
  comisiones: v.comisiones.map((c) => ({ ...c })),
  seguros: v.seguros.map((s) => ({ ...s })),
  sistemasAmortizacion: [...v.sistemasAmortizacion],
})

/** Marca o desmarca un id sin repetirlo */
export function alternar<T>(lista: readonly T[], valor: T, marcado: boolean): T[] {
  const sin = lista.filter((v) => v !== valor)
  return marcado ? [...sin, valor] : sin
}

/**
 * Comisión en el checklist del subproducto:
 * - heredada del producto: se puede exonerar (vínculo propio con exonerado = true);
 * - propia: se marca o desmarca.
 */
export function marcarComision(v: Vinculos, idComision: number, marcado: boolean, exonerado = false): Vinculos {
  const resto = v.comisiones.filter((c) => c.idComision !== idComision)
  return { ...v, comisiones: marcado ? [...resto, { idComision, exonerado }] : resto }
}

export function marcarSeguro(v: Vinculos, idSeguro: number, marcado: boolean, esObligatorio = false): Vinculos {
  const resto = v.seguros.filter((s) => s.idSeguro !== idSeguro)
  return { ...v, seguros: marcado ? [...resto, { idSeguro, esObligatorio }] : resto }
}

/** #770 · Detalle de la comisión: categoría del servicio y grupo de producto; sin grupo sirve a todos */
export function detalleComision(c: { descripcion: string; nombreCanal: string; categoria?: string | null; grupo?: string | null }) {
  return [
    c.descripcion,
    c.nombreCanal,
    c.categoria && `Categoría ${c.categoria}`,
    c.grupo ? `Grupo ${c.grupo}` : 'Todos los grupos de producto',
  ].filter(Boolean).join(' · ')
}
