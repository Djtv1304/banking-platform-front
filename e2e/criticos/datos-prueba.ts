import { randomInt } from 'node:crypto'

/**
 * Cédula con dígito verificador correcto y casi sin riesgo de pertenecer a alguien:
 * código 30 (registros en el exterior) y numeración desde 5 000 000.
 */
export function cedulaDePrueba() {
  const base = `305${String(randomInt(1_000_000)).padStart(6, '0')}`
  const suma = [...base].reduce((total, digito, indice) => {
    const producto = Number(digito) * (indice % 2 === 0 ? 2 : 1)
    return total + (producto > 9 ? producto - 9 : producto)
  }, 0)
  return `${base}${(10 - (suma % 10)) % 10}`
}
