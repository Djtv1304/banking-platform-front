/*
 * Celular ecuatoriano. El prefijo +593 ya va fijo en el campo, así que solo se escriben los
 * 9 dígitos nacionales (9XXXXXXXX), sin el 0 local. Al enviar se transforman a E.164
 * (+5939XXXXXXXX).
 */

export const CELULAR_PREFIJO = '+593'

export const CELULAR_DIGITOS = 9

/** Quita formato y el prefijo 593 pegado; nunca devuelve más de 9 dígitos. */
export function normalizarCelular(valor: string) {
  let digitos = valor.replace(/\D/g, '')
  if (digitos.startsWith('593')) digitos = digitos.slice(3)
  return digitos.slice(0, CELULAR_DIGITOS)
}

/** 987654321 → "98 765 4321" */
export function formatearCelular(digitos: string) {
  return [digitos.slice(0, 2), digitos.slice(2, 5), digitos.slice(5)].filter(Boolean).join(' ')
}
