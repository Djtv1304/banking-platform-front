import type { ReactNode } from 'react'
import type { RouteObject } from 'react-router'

/** La pantalla no se pudo bajar: se cortó la red o un despliegue nuevo ya no tiene el archivo que pide esta pestaña. */
export class PaginaSinDescargar extends Error {}

/**
 * Pantalla que se baja con su módulo la primera vez que se entra. Mientras tanto sigue a la vista la anterior, y si
 * falla sale `ErrorDePantalla`.
 */
export function pagina<M>(modulo: () => Promise<M>, dibujar: (modulo: M) => ReactNode): Pick<RouteObject, 'lazy'> {
  return {
    lazy: {
      element: async () =>
        dibujar(
          await modulo().catch((cause: unknown) => {
            throw new PaginaSinDescargar('No se pudo bajar la pantalla', { cause })
          }),
        ),
    },
  }
}
