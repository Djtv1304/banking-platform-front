/*
 * Liga el aviso de bloqueo temporal al ingreso iniciado en esta pestaña. Cualquiera puede escribir
 * los parámetros de /login en un enlace; solo el callback de este ingreso devuelve el mismo valor.
 * Es aleatorio, de un solo uso y no concede acceso. Si falta, se muestra el aviso genérico.
 */

const CLAVE = 'enquocoop-intento-ingreso'

/** Se llama al pulsar «Iniciar sesión». Sin almacenamiento devuelve undefined y el ingreso continúa. */
export function crearIntentoIngreso(): string | undefined {
  try {
    const intento = crypto.randomUUID()
    sessionStorage.setItem(CLAVE, intento)
    return intento
  } catch {
    return undefined
  }
}

export function esIntentoPropio(recibido: string | null): boolean {
  try {
    return !!recibido && sessionStorage.getItem(CLAVE) === recibido
  } catch {
    return false
  }
}

export function borrarIntentoIngreso() {
  try {
    sessionStorage.removeItem(CLAVE)
  } catch {
    // Nada que borrar
  }
}
