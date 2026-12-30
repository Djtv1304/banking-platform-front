import { useRef } from 'react'
import { useIsMutating, useMutation, useQuery, useQueryClient, type QueryClient, type QueryKey } from '@tanstack/react-query'

import { useAccessProfile, useActividadReciente, useAuthStore } from '@/features/auth'
import {
  buscarResponsables,
  cambiarAlerta,
  contarPendientes,
  listarAlertasGestion,
  listarReglasGestion,
  obtenerAlertaGestion,
  solicitarCambioRegla,
} from '@/features/alertas-gestion/api/alertas-gestion.api'
import type { AccionAlerta, DetalleAlertaGestion, EntradaRegla } from '@/features/alertas-gestion/api/alertas-gestion.contract'
import type { ParametrosAlertas } from '@/features/alertas-gestion/lib/filtros'
import { toApiError } from '@/shared/api'

export const MIN_BUSQUEDA = 2

export const claveAlertas = (idUsuario = '', idOrganizacion: string | null = null) => ['alertas-gestion', idUsuario, idOrganizacion] as const

function useClave() {
  const user = useAuthStore((s) => s.user)
  return claveAlertas(user?.idUsuario, user?.idOrganizacion)
}

/** Sin actividad reciente no se consulta: cada consulta renovaría la sesión. Un 403 no cambia por insistir. */
export const intervaloPendientes = (activo: boolean, error: unknown) =>
  activo && !(error && toApiError(error).status === 403) ? 60_000 : false

/** Alertas que esperan a quien consulta; `undefined` si no se sabe, para no mostrar un cero falso. */
export function useAlertasPendientes(): number | undefined {
  const clave = useClave()
  const perfil = useAccessProfile()
  const activo = useActividadReciente()
  const consulta = useQuery({
    queryKey: [...clave, 'pendientes'],
    queryFn: ({ signal }) => contarPendientes(signal),
    enabled: perfil === 'admin' || perfil === 'staff',
    retry: false,
    refetchInterval: (query) => intervaloPendientes(activo, query.state.error),
    refetchIntervalInBackground: false,
  })
  return consulta.isError ? undefined : consulta.data
}

export function useAlertasGestion(parametros: ParametrosAlertas) {
  const clave = useClave()
  return useQuery({
    queryKey: [...clave, 'lista', parametros],
    queryFn: ({ signal }) => listarAlertasGestion(parametros, signal),
    gcTime: 0,
  })
}

export function useDetalleAlerta(idAlerta: number) {
  const clave = useClave()
  return useQuery({
    queryKey: [...clave, 'detalle', idAlerta],
    queryFn: ({ signal }) => obtenerAlertaGestion(idAlerta, signal),
    gcTime: 0,
  })
}

/** Lista y contador se vuelven a pedir. El detalle, solo si el servidor no devolvió el resultado. */
export async function actualizarAlertas(client: QueryClient, clave: QueryKey, idAlerta: number, resultado?: DetalleAlertaGestion) {
  const detalle = [...clave, 'detalle', idAlerta]
  if (resultado) {
    // Una lectura anterior que llegue tarde no debe tapar lo recién guardado
    await client.cancelQueries({ queryKey: detalle })
    client.setQueryData(detalle, resultado)
  }
  await Promise.all([
    client.invalidateQueries({ queryKey: [...clave, 'lista'] }),
    client.invalidateQueries({ queryKey: [...clave, 'pendientes'] }),
    resultado ? undefined : client.invalidateQueries({ queryKey: detalle }),
  ])
}

export function useCambiarAlerta(idAlerta: number) {
  const client = useQueryClient()
  const clave = useClave()
  const enviando = useRef(false)
  const mutacion = useMutation({
    mutationKey: [...clave, 'cambiar'],
    mutationFn: (cambio: AccionAlerta) => cambiarAlerta(idAlerta, cambio),
    onSuccess: (detalle) => {
      void actualizarAlertas(client, clave, idAlerta, detalle)
    },
    // Tras un fallo se espera la versión actual: el siguiente intento la necesita, y el cambio pudo guardarse
    onError: () => actualizarAlertas(client, clave, idAlerta),
    onSettled: () => {
      enviando.current = false
    },
  })
  return {
    procesando: mutacion.isPending,
    error: mutacion.error,
    /** La última acción enviada */
    accion: mutacion.variables?.accion,
    limpiar: mutacion.reset,
    /** Un segundo clic no repite el envío, aunque llegue antes de que se deshabilite el botón. */
    enviar: (cambio: AccionAlerta, alTerminar: () => void) => {
      if (enviando.current) return
      enviando.current = true
      mutacion.mutate(cambio, { onSuccess: alTerminar })
    },
  }
}

/** Mientras se envía no se cierra el detalle: se perdería el resultado. */
export function useCambiandoAlerta(): boolean {
  const clave = useClave()
  return useIsMutating({ mutationKey: [...clave, 'cambiar'] }) > 0
}

export function useBuscarResponsables(q: string, habilitado: boolean) {
  const clave = useClave()
  return useQuery({
    queryKey: [...clave, 'responsables', q],
    queryFn: ({ signal }) => buscarResponsables(q, signal),
    enabled: habilitado && q.length >= MIN_BUSQUEDA,
    gcTime: 0,
    retry: false,
  })
}

export function useReglasGestion() {
  const clave = useClave()
  return useQuery({ queryKey: [...clave, 'reglas'], queryFn: ({ signal }) => listarReglasGestion(signal), gcTime: 0 })
}

export function useSolicitarCambioRegla() {
  const enviando = useRef(false)
  const mutacion = useMutation({
    mutationFn: ({ codigo, entrada }: { codigo: string; entrada: EntradaRegla }) => solicitarCambioRegla(codigo, entrada),
    onSettled: () => {
      enviando.current = false
    },
  })
  return {
    procesando: mutacion.isPending,
    error: mutacion.error,
    limpiar: mutacion.reset,
    enviar: (codigo: string, entrada: EntradaRegla, alTerminar: (idSolicitud: number) => void) => {
      if (enviando.current) return
      enviando.current = true
      mutacion.mutate({ codigo, entrada }, { onSuccess: ({ idSolicitud }) => alTerminar(idSolicitud) })
    },
  }
}
