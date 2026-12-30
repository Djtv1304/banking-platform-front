import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { CODIGO_CORTE } from '@/features/contabilidad/api/corte.contract'
import { toApiError } from '@/shared/api'
import { obtenerContextoAgencias, useActividadReciente, useAuthStore } from '@/features/auth'
import {
  buscarHistorialAprobaciones,
  obtenerAccesos,
  obtenerBandeja,
  obtenerIndicadoresAprobaciones,
  obtenerSolicitud,
  resolverSolicitud,
} from '@/features/aprobaciones/api/aprobaciones.api'
import type {
  Accion,
  BandejaNombre,
  EstadoResuelto,
  SolicitudIndicadoresAprobacion,
} from '@/features/aprobaciones/api/aprobaciones.contract'
import type { FiltrosHistorial } from '@/features/aprobaciones/lib/historial'
import { invalidarComisiones, OPERACION_TARIFA_COMISION } from '@/features/catalogos/api/comisiones.api'

export function useClaveAprobaciones() {
  const user = useAuthStore((s) => s.user)
  return ['aprobaciones', user?.idUsuario ?? '', user?.idAgencia ?? 'global'] as const
}

export function useContextoCorte(habilitado: boolean) {
  const agencia = useAuthStore(s => s.user?.idAgencia)
  const contexto = useQuery({
    queryKey: ['auth', 'agencias'],
    queryFn: ({ signal }) => obtenerContextoAgencias(signal),
    enabled: habilitado,
    retry: false,
  })
  return {
    pendiente: contexto.isPending,
    esMatriz: Boolean(agencia && contexto.data?.idAgencia === agencia && contexto.data.agenciaEsMatriz && !contexto.isError),
  }
}

/** Sin acceso también se vuelve a consultar (más despacio): un encargo puede empezar con la sesión abierta (PAR-I06). */
export const intervaloAccesos = (puedeVer: boolean | undefined, activo: boolean, error?: unknown) =>
  error && toApiError(error).status === 403 ? false : puedeVer ? 30_000 : activo ? 60_000 : false

export function useAccesosAprobaciones() {
  const key = useClaveAprobaciones()
  const authenticated = useAuthStore((s) => s.status === 'authenticated')
  const activo = useActividadReciente()
  return useQuery({ queryKey: [...key, 'accesos'], queryFn: obtenerAccesos, enabled: authenticated, retry: false, staleTime: 30_000, refetchInterval: (query) => intervaloAccesos(query.state.data?.puedeVer, activo, query.state.error) })
}

export function useBandejaAprobaciones(bandeja: BandejaNombre, page: number, autorizado: boolean, estado?: EstadoResuelto) {
  const key = useClaveAprobaciones()
  return useQuery({ queryKey: [...key, 'bandeja', bandeja, page, estado], queryFn: () => obtenerBandeja(bandeja, page, estado), enabled: autorizado, retry: false, refetchInterval: 30_000 })
}

export function useHistorialAprobaciones(filtros: FiltrosHistorial | null, page: number, pageSize: number, autorizado: boolean) {
  const key = useClaveAprobaciones()
  return useQuery({
    queryKey: [...key, 'historial', filtros, page, pageSize],
    queryFn: () => buscarHistorialAprobaciones({ ...filtros!, page, pageSize }),
    enabled: autorizado && filtros !== null,
    gcTime: 0,
    retry: false,
  })
}

export function useIndicadoresAprobaciones(datos: SolicitudIndicadoresAprobacion | null, autorizado: boolean) {
  const key = useClaveAprobaciones()
  return useQuery({
    queryKey: [...key, 'indicadores', datos],
    queryFn: () => obtenerIndicadoresAprobaciones(datos!),
    enabled: autorizado && datos !== null,
    gcTime: 0,
    retry: false,
  })
}

export function useDetalleAprobacion(id: number) {
  const key = useClaveAprobaciones()
  return useQuery({ queryKey: [...key, 'detalle', id], queryFn: () => obtenerSolicitud(id), enabled: Number.isSafeInteger(id) && id > 0, retry: false, refetchOnWindowFocus: false })
}

export function useResolverAprobacion(id: number, operacion?: string) {
  const client = useQueryClient()
  return useMutation({ retry: false, mutationFn: (datos: { accion: Accion; comentario: string; hashPlan?: string }) => {
    if (operacion === CODIGO_CORTE && datos.accion === 'aprobar' && !datos.hashPlan) {
      throw new Error('Consulta el manifiesto antes de aprobar el corte.')
    }
    return resolverSolicitud(id, datos.accion, datos.comentario, datos.hashPlan)
  }, onSettled: async (resultado, error, { accion }) => {
    // Tambien un 409 o una caida despues del commit exige releer el estado real.
    await client.invalidateQueries({ queryKey: ['aprobaciones'] })
    if (operacion && ['CTA-RETENCION', 'CTA-LIBERACION', 'RET-EJECUTAR'].includes(operacion)) {
      await client.invalidateQueries({ queryKey: ['cuentas'] })
    }
    if (operacion === OPERACION_TARIFA_COMISION && accion === 'aprobar') {
      await invalidarComisiones(client)
    }
    if (operacion === 'PAR-EDITAR') {
      await Promise.all(['parametros', 'usuarios'].map(key => client.invalidateQueries({ queryKey: [key] })))
    }
    if (operacion === 'SEG-DIRECTORIO' || (['SEG-USUARIO-ROLES', 'SEG-ADMIN-ROL', 'SEG-ADMIN-ALTA'].includes(operacion ?? '') && resultado?.estado === 'Ejecutada')) {
      await client.invalidateQueries({ queryKey: ['usuarios'] })
    }
    if (operacion === 'ORG-ENCARGO') {
      await client.invalidateQueries({ queryKey: ['organizacion', 'encargos'] })
    }
    if (operacion === 'TAR-SOLICITAR') {
      await client.invalidateQueries({ queryKey: ['tarjetas'] })
    }
    if (resultado?.estado === 'Ejecutada' || (error && accion === 'aprobar')) {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['organizacion', 'agencias'] }),
        client.invalidateQueries({ queryKey: ['organizacion', 'directorios'] }),
        client.invalidateQueries({ queryKey: ['catalogos', 'agencias'] }),
      ])
    }
  } })
}
