import type { Asociacion, CambioExoneracion, Comision, EntradaExoneracion, Exoneracion } from '@/features/catalogos/api/comisiones.api'

/* E7-05 / E1-12 · Reglas de asociaciones y exoneraciones, sin UI. Repiten las de parametros/service.py para avisar
 * antes de enviar; la decisión es del backend. */

const esFecha = (valor: string) => /^\d{4}-\d{2}-\d{2}$/.test(valor) && !Number.isNaN(Date.parse(`${valor}T00:00:00Z`))

/** La vigencia del backend es [desde, hasta): `hasta` debe ser posterior al inicio */
function errorVigencia(desde: string, hasta: string | null, hoy: string) {
  if (!esFecha(desde)) return 'Elige desde cuándo rige.'
  if (desde < hoy) return 'La vigencia no puede empezar antes de hoy.'
  if (hasta !== null && (!esFecha(hasta) || hasta <= desde)) return 'La fecha final debe ser posterior a la inicial.'
  return null
}

export function errorAsociacion(entrada: Asociacion, comision: Pick<Comision, 'vigenciaDesde' | 'vigenciaHasta'>, hoy: string, codigoCanal: string) {
  if (!entrada.codigoTipoTransaccion) return 'Elige el tipo de transacción.'
  // E1-12 conserva la tarifa WEB en el catálogo sin asociarla a transferencias internas.
  if (codigoCanal === 'WEB' && entrada.codigoTipoTransaccion === 'Transferencia_Enviada') {
    return 'Las transferencias internas por WEB no tienen comisión. Elige otro tipo de transacción.'
  }
  const vigencia = errorVigencia(entrada.vigenciaDesde, entrada.vigenciaHasta, hoy)
  if (vigencia) return vigencia
  const fuera = entrada.vigenciaDesde < comision.vigenciaDesde
    || (comision.vigenciaHasta !== null && (entrada.vigenciaHasta === null || entrada.vigenciaHasta > comision.vigenciaHasta))
  return fuera ? `La asociación debe quedar dentro de la vigencia de la comisión (${comision.vigenciaDesde} – ${comision.vigenciaHasta ?? 'sin fin'}).` : null
}

export interface FormularioExoneracion {
  codigo: string
  prioridad: string
  idProducto: string
  idSubProducto: string
  tipoCliente: string
  operacionesGratisMes: string
  porcentajeExonerado: string
  vigenciaDesde: string
  vigenciaHasta: string
}

/** Sin prioridad propia el backend usa 100 */
export const PRIORIDAD_EXONERACION = 100

export const exoneracionAFormulario = (regla?: Exoneracion): FormularioExoneracion => ({
  codigo: regla?.codigo ?? '',
  prioridad: String(regla?.prioridad ?? PRIORIDAD_EXONERACION),
  idProducto: regla?.idProducto == null ? '' : String(regla.idProducto),
  idSubProducto: regla?.idSubProducto == null ? '' : String(regla.idSubProducto),
  tipoCliente: regla?.tipoCliente ?? '',
  operacionesGratisMes: regla?.operacionesGratisMes == null ? '' : String(regla.operacionesGratisMes),
  porcentajeExonerado: regla ? regla.porcentajeExonerado.toFixed(2) : '',
  vigenciaDesde: regla?.vigenciaDesde ?? '',
  vigenciaHasta: regla?.vigenciaHasta ?? '',
})

const entero = (texto: string) => (texto === '' ? null : Number(texto))

/** La regla que se envía, o el primer problema que impide enviarla */
export function leerExoneracion(campos: FormularioExoneracion, idComision: number, hoy: string, estado: 'A' | 'I' = 'A'):
  { regla: EntradaExoneracion } | { error: string } {
  const porcentaje = campos.porcentajeExonerado.trim().replace(',', '.')
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(porcentaje) || Number(porcentaje) > 100) {
    return { error: 'El porcentaje exonerado va de 0 a 100, con hasta dos decimales.' }
  }
  const gratis = campos.operacionesGratisMes.trim()
  if (gratis !== '' && (!/^\d{1,5}$/.test(gratis) || Number(gratis) > 32767)) {
    return { error: 'Las operaciones gratis al mes son un número entero de 0 a 32.767.' }
  }
  const codigo = campos.codigo.trim().toUpperCase()
  if (codigo !== '' && !/^[A-Z0-9_-]{1,20}$/.test(codigo)) {
    return { error: 'El código lleva de 1 a 20 letras, números, guiones o guiones bajos, sin espacios.' }
  }
  const prioridad = campos.prioridad.trim()
  if (!/^\d{1,5}$/.test(prioridad) || Number(prioridad) < 1 || Number(prioridad) > 32767) {
    return { error: 'La prioridad es un número entero de 1 a 32.767; la de menor número se evalúa primero.' }
  }
  if (campos.tipoCliente !== '' && campos.tipoCliente !== 'Natural' && campos.tipoCliente !== 'Juridico') {
    return { error: 'Elige el tipo de cliente.' }
  }
  const vigencia = errorVigencia(campos.vigenciaDesde, campos.vigenciaHasta || null, hoy)
  if (vigencia) return { error: vigencia }
  return {
    regla: {
      idComision,
      idProducto: entero(campos.idProducto),
      idSubProducto: entero(campos.idSubProducto),
      tipoCliente: campos.tipoCliente === '' ? null : campos.tipoCliente,
      operacionesGratisMes: gratis === '' ? null : Number(gratis),
      porcentajeExonerado: Number(porcentaje).toFixed(2),
      vigenciaDesde: campos.vigenciaDesde,
      vigenciaHasta: campos.vigenciaHasta || null,
      estado,
      codigo: codigo || null,
      prioridad: Number(prioridad),
    },
  }
}

/** Solo lo que cambió; el backend rechaza un PATCH vacío */
export function cambiosExoneracion(actual: Exoneracion, nueva: EntradaExoneracion) {
  // El código no cambia después del alta (ExoneracionUpdate no lo admite)
  const claves = ['idProducto', 'idSubProducto', 'tipoCliente', 'operacionesGratisMes', 'vigenciaDesde', 'vigenciaHasta', 'estado', 'prioridad'] as const
  const cambios: CambioExoneracion = {}
  for (const clave of claves) if (actual[clave] !== nueva[clave]) Object.assign(cambios, { [clave]: nueva[clave] })
  if (actual.porcentajeExonerado.toFixed(2) !== nueva.porcentajeExonerado) cambios.porcentajeExonerado = nueva.porcentajeExonerado
  return cambios
}

/** «Subproducto X · Natural» o «Todos los clientes» */
export function alcanceExoneracion(
  regla: Pick<Exoneracion, 'idProducto' | 'idSubProducto' | 'tipoCliente'>,
  nombres: { producto: (id: number) => string; subproducto: (id: number) => string },
  traducir: (texto: string) => string = (texto) => texto,
) {
  const partes = [
    regla.idSubProducto != null ? nombres.subproducto(regla.idSubProducto) : regla.idProducto != null ? nombres.producto(regla.idProducto) : null,
    regla.tipoCliente === 'Juridico' ? traducir('Persona jurídica') : regla.tipoCliente === 'Natural' ? traducir('Persona natural') : null,
  ].filter(Boolean)
  return partes.length ? partes.join(' · ') : traducir('Todos los clientes')
}

/** El backend vuelve a validar todo menos el estado contra la fecha: una regla que ya empezó solo se desactiva */
export const reglaYaEmpezo = (regla: Pick<Exoneracion, 'vigenciaDesde'>, hoy: string) => regla.vigenciaDesde < hoy
