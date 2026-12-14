import type { CuentaContable } from '@/features/contabilidad/api/contabilidad.contract'
import { ASIENTOS_RANGO_MAX_DIAS } from '@/features/contabilidad/api/asientos.contract'
import { filtrosAsientosIniciales, type FiltrosAsientos } from '@/features/contabilidad/lib/asientos'
import { cuentaDeTexto, type IndiceCuentas } from '@/features/contabilidad/lib/grilla-asiento'
import { validarRango, type ErroresRango } from '@/features/contabilidad/lib/libros'
import { centavosDeTexto, dolaresDeCentavos } from '@/shared/lib/monto'

/* E4-02 · De lo escrito en los filtros de asientos a lo que se consulta en CON-04 (sin UI) */

/** Lo escrito en el formulario: la cuenta y los montos todavía son texto */
export interface BorradorAsientos {
  fechaDesde: string
  fechaHasta: string
  origen: string
  idAgencia: string
  estado: string
  /** «110105» o la opción elegida «110105 · Caja» */
  cuenta: string
  numeroAsiento: string
  montoMin: string
  montoMax: string
}

export interface ErroresFiltrosAsientos extends ErroresRango {
  cuenta?: string
  montoMin?: string
  montoMax?: string
}

export const borradorAsientosInicial = (hoy = new Date()): BorradorAsientos => ({
  ...filtrosAsientosIniciales(hoy),
  cuenta: '',
  numeroAsiento: '',
  montoMin: '',
  montoMax: '',
})

const MONTO_INVALIDO = 'Escribe un monto válido, por ejemplo 1.234,50.'

export interface LecturaFiltros {
  filtros: FiltrosAsientos
  errores: ErroresFiltrosAsientos
  /** La cuenta reconocida, para avisar si es de grupo */
  cuenta?: CuentaContable
}

/** Un campo vacío no filtra; uno que no se entiende deja su error y no entra en los filtros */
export function leerFiltrosAsientos(borrador: BorradorAsientos, indice: IndiceCuentas): LecturaFiltros {
  const { cuenta: textoCuenta, montoMin, montoMax, numeroAsiento, ...base } = borrador
  const errores: ErroresFiltrosAsientos = validarRango(base.fechaDesde, base.fechaHasta, ASIENTOS_RANGO_MAX_DIAS)
  const filtros: FiltrosAsientos = { ...base }

  const cuenta = cuentaDeTexto(textoCuenta, indice)
  if (cuenta) filtros.idCuentaContable = cuenta.idCuentaContable
  else if (textoCuenta.trim()) errores.cuenta = 'Esa cuenta no está en el plan. Escribe su código o elígela de la lista.'

  if (numeroAsiento.trim()) filtros.numeroAsiento = numeroAsiento.trim()

  const minimo = centavosDeTexto(montoMin)
  const maximo = centavosDeTexto(montoMax)
  if (minimo !== null) filtros.montoMin = dolaresDeCentavos(minimo)
  else if (montoMin.trim()) errores.montoMin = MONTO_INVALIDO
  if (maximo !== null) filtros.montoMax = dolaresDeCentavos(maximo)
  else if (montoMax.trim()) errores.montoMax = MONTO_INVALIDO
  if (minimo !== null && maximo !== null && minimo > maximo) errores.montoMax = 'El monto máximo no puede ser menor que el mínimo.'

  return { filtros, errores, cuenta }
}
