/*
 * Forma de los nombres y correos que se ingresan o cambian: las mismas reglas que el backend
 * (app/core/api/validaciones.py). Los datos ya guardados no se validan con esto.
 */
export const MENSAJE_CORREO = 'Escribe un correo válido, por ejemplo nombre@example.com.'
export const MENSAJE_NOMBRE = 'Escribe al menos 2 letras; solo letras, espacios, apóstrofo, guion y punto.'
export const MENSAJE_RAZON_SOCIAL = 'Escribe al menos 2 letras o números.'

// Lo que puede separar o acompañar a las letras de un nombre
const PUNTUACION = /[ '’‘ʼ´.\u00a0-]/g
const NOMBRE = /^[\p{L}\p{M}]+$/u
/** Caracteres de control o de formato: no se ven y no van en un nombre ni en un correo. */
const INVISIBLE = /[\p{Cc}\p{Cf}]/u

const LOCAL = String.raw`[^\s@.()<>\[\]\\,;:"*]+`
const CORREO = new RegExp(
  String.raw`^(?=[^@]{2})${LOCAL}(?:\.${LOCAL})*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,}$`,
  'u',
)

export const esCorreo = (valor: string) => !INVISIBLE.test(valor) && CORREO.test(valor)

/** Letras de cualquier alfabeto (con sus marcas), espacios, apóstrofos, guion y punto. */
export function esNombre(valor: string) {
  const letras = valor.normalize('NFC').replace(PUNTUACION, '')
  return NOMBRE.test(letras) && (letras.match(/\p{L}/gu)?.length ?? 0) >= 2
}

/** Como un nombre, pero admite la coma de «apellidos, nombres» o de un título. */
export const esRepresentante = (valor: string) => esNombre(valor.replaceAll(',', ' '))

export const esRazonSocial = (valor: string) => !INVISIBLE.test(valor) && (valor.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 2

/** La forma mínima que acepta el backend en datos ya guardados: para buscarlos o conservarlos, no para registrarlos. */
export const pareceCorreo = (valor: string) => /^[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+$/.test(valor)
