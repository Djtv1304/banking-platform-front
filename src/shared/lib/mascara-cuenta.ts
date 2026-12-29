export function mascaraCuenta(numero: string) {
  if (/^[*•]+\d{0,4}$/.test(numero)) return numero
  return numero.length > 4 && /\d{4}$/.test(numero) ? '****' + numero.slice(-4) : '****'
}
