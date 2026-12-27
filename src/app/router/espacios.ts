import { RUTA_ELEGIR_ESPACIO } from '@/features/auth'

export { RUTA_ELEGIR_ESPACIO }
export const RUTA_CONSOLA = '/plataforma/entidades'

export function esRutaConsola(pathname: string) {
  return /^\/plataforma(\/|$)/i.test(pathname)
}
