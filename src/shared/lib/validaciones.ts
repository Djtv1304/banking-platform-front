/*
 * Forma de los nombres y correos que se ingresan o cambian: las mismas reglas que el backend
 * (app/core/api/validaciones.py). Los datos ya guardados no se validan con esto.
 */
export const MENSAJE_CORREO = 'Escribe un correo válido, por ejemplo nombre@example.com.'
export const MENSAJE_NOMBRE = 'Escribe al menos 2 letras; solo letras, espacios, apóstrofo, guion y punto.'
export const MENSAJE_RAZON_SOCIAL = 'Escribe al menos 2 letras o números.'

const LOCAL = String.raw`[^\s@.()<>\[\]\\,;:"*]+`
const CORREO = new RegExp(
  String.raw`^(?=[^@]{2})${LOCAL}(?:\.${LOCAL})*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,}$`,
)
const NOMBRE = /^[A-Za-zÀ-ÖØ-öø-ɏ '’.-]+$/
const LETRAS = /[A-Za-zÀ-ÖØ-öø-ɏ]/g

export const esCorreo = (valor: string) => CORREO.test(valor)

export function esNombre(valor: string) {
  const texto = valor.normalize('NFC')
  return NOMBRE.test(texto) && (texto.match(LETRAS)?.length ?? 0) >= 2
}

export const esRazonSocial = (valor: string) => (valor.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 2
