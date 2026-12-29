import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { useActividadReciente } from '@/features/auth/inactividad'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { apiClient } from '@/shared/api'

/** PAR-I06 · Lo que el usuario puede decidir hoy como reemplazo (GET /organizacion/encargos/mios-vigentes). */
export const miEncargoSchema = z.object({
  idEncargo: z.number().int(), idDelegante: z.number().int(), delegante: z.string(), hasta: z.iso.date(), acciones: z.array(z.string()),
})
export type MiEncargo = z.infer<typeof miEncargoSchema>

/** Acción delegada → pantallas a las que da entrada. El servidor valida cada petición. */
const PANTALLAS: Readonly<Record<string, string>> = {
  'boveda.arqueo.aprobar': '/bovedas',
  'boveda.novedad.resolver': '/bovedas',
  'boveda.movimiento.aprobar': '/bovedas',
  'boveda.movimiento.rechazar': '/bovedas',
  'caja.cuadre.autorizar': '/caja/cierres',
  'caja.dotacion.confirmar': '/caja/dotaciones',
  'caja.dotacion.rechazar': '/caja/dotaciones',
  'creditos.solicitud.resolver': '/creditos/aprobaciones',
  'creditos.refinanciacion.decidir': '/creditos/aprobaciones',
}
/** El efectivo que devuelve un cajero se confirma desde las dos bandejas */
const DEVOLUCION = ['/caja/cierres', '/caja/dotaciones']

export function rutaDelegada(ruta: string, acciones: ReadonlySet<string>): boolean {
  const normalizada = ruta.split(/[?#]/)[0].toLowerCase().replace(/\/+$/, '')
  return [...acciones].some((accion) => (accion === 'caja.devolucion.confirmar' ? DEVOLUCION : [PANTALLAS[accion]])
    .some((base) => base !== undefined && (normalizada === base || normalizada.startsWith(base + '/'))))
}

/** Solo estas pantallas esperan la respuesta antes de rechazar el ingreso */
export const puedeDelegarse = (ruta: string) => rutaDelegada(ruta, new Set([...Object.keys(PANTALLAS), 'caja.devolucion.confirmar']))

export const ENCARGOS_KEY = ['auth', 'encargos-vigentes'] as const
export const ENCARGOS_URL = '/api/v1/organizacion/encargos/mios-vigentes'

/** Si la primera consulta falla no hay nada delegado; un refresco fallido conserva lo último recibido. */
export function useEncargosVigentes() {
  const idUsuario = useAuthStore((s) => s.user?.idUsuario)
  const idAgencia = useAuthStore((s) => s.user?.idAgencia)
  const activo = useActividadReciente()
  const consulta = useQuery({
    queryKey: [...ENCARGOS_KEY, idUsuario, idAgencia],
    queryFn: async ({ signal }) => z.array(miEncargoSchema).parse((await apiClient.get<unknown>(ENCARGOS_URL, { signal })).data),
    enabled: Boolean(idUsuario),
    retry: false,
    staleTime: 60_000,
    // Un encargo vence o se revoca sin que el navegador se entere. Sin actividad no se consulta (DSO-001).
    refetchInterval: activo ? 60_000 : false,
  })
  const encargos = consulta.data ?? []
  return { encargos, acciones: new Set(encargos.flatMap((e) => e.acciones)), cargando: consulta.isLoading }
}
