export type FormatoNumerico = 'entero' | 'moneda' | 'tarifa' | 'porcentaje' | 'tarifaPorcentual' | 'cupo'

/** Admite borradores parciales sin convertir textos inválidos en otro importe. */
export function admiteEdicionNumerica(texto: string, formato: FormatoNumerico) {
  if (formato === 'entero') return /^\d*$/.test(texto)
  if (formato === 'cupo') return /^\d{0,5}$/.test(texto) && Number(texto) <= 32767
  if (formato === 'tarifa') return /^(?:\d{1,8}(?:[.,]\d{0,4})?)?$/.test(texto)
  if (formato === 'porcentaje' || formato === 'tarifaPorcentual') {
    const patron = formato === 'porcentaje' ? /^(?:\d{1,3}(?:[.,]\d{0,2})?)?$/ : /^(?:\d{1,3}(?:[.,]\d{0,4})?)?$/
    return patron.test(texto) && Number(texto.replace(',', '.')) <= 100
  }
  const [entero, fraccion, extra] = texto.split(',')
  if (extra !== undefined || !/^\d*(?:\.\d{0,3})*$/.test(entero)) return false
  if (fraccion !== undefined) {
    return /^\d{0,2}$/.test(fraccion) && (!entero.includes('.') || /^\d{1,3}(?:\.\d{3})+$/.test(entero))
  }
  const grupos = entero.split('.')
  if (grupos.length === 1) return true
  if (grupos.length === 2 && grupos[1].length <= 2) return true
  return /^[0-9]{1,3}$/.test(grupos[0]) && grupos.slice(1, -1).every(grupo => grupo.length === 3)
}

/** Normaliza un monto de Ecuador sin pasar por Number y conserva los decimales proporcionados. */
export function normalizarMontoEcuador(valor: string, maxEnteros: number): string | null {
  const texto = valor.trim()
  let entero = texto
  let fraccion: string | undefined
  if (texto.includes(',')) {
    const partes = texto.split(',')
    if (partes.length !== 2) return null
    ;[entero, fraccion] = partes
  } else if (!/^\d{1,3}(?:\.\d{3})+$/.test(texto) && texto.includes('.')) {
    const partes = texto.split('.')
    if (partes.length !== 2) return null
    ;[entero, fraccion] = partes
  }
  if (!/^\d+$/.test(entero) && !/^\d{1,3}(?:\.\d{3})+$/.test(entero)) return null
  entero = entero.replaceAll('.', '')
  if (entero.length > maxEnteros || (fraccion !== undefined && (!/^\d+$/.test(fraccion) || fraccion.length > 2))) return null
  return fraccion === undefined ? entero : entero + '.' + fraccion
}
