import type { ApiError } from '@/shared/api/errors'

/** E0-13: la última escritura que falló, para enseñar su código de soporte en cualquier pantalla */
let actual: ApiError | null = null
const oyentes = new Set<() => void>()

export function fijarUltimoError(error: ApiError | null) {
  if (error === actual) return
  actual = error
  oyentes.forEach((avisar) => avisar())
}

export const ultimoError = () => actual

export function suscribirUltimoError(oyente: () => void) {
  oyentes.add(oyente)
  return () => { oyentes.delete(oyente) }
}
