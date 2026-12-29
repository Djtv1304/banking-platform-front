import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { actualizarAgencia, cambiarEstadoAgencia, consultarCierre, crearAgencia, guardarActividades, listarActividades, listarTransaccionesInterbancarias, listarAutorizaciones, registrarAutorizacion, listarAgencias, listarAgenciasCerradas, obtenerAgencia, reasignarCuentas, restaurarAgencia, solicitarCierreAgencia } from '@/features/organizacion/api/agencias.api'
import type { AutorizacionOperacion, AgenciaEstadoUpdate, AgenciaUpdate, CierreAgencia, MatrizOficina, TipoAgencia } from '@/features/organizacion/api/agencias.contract'

const CLAVE_ADMIN = ['organizacion', 'agencias'] as const
const CLAVE_CATALOGO = ['catalogos', 'agencias'] as const

export function useAgenciasAdmin() {
  return useQuery({
    queryKey: [...CLAVE_ADMIN, 'lista'],
    queryFn: ({ signal }) => listarAgencias(signal),
    refetchInterval: 30_000,
    staleTime: 0,
    retry: false,
  })
}

export function useAgenciaDetalle(idAgencia: string | null) {
  return useQuery({
    queryKey: [...CLAVE_ADMIN, 'detalle', idAgencia],
    queryFn: ({ signal }) => obtenerAgencia(idAgencia ?? '', signal),
    enabled: idAgencia !== null,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })
}

function useInvalidarAgencias() {
  const client = useQueryClient()
  return () => Promise.all([
    client.invalidateQueries({ queryKey: CLAVE_ADMIN }),
    client.invalidateQueries({ queryKey: CLAVE_CATALOGO }),
    client.invalidateQueries({ queryKey: ['organizacion', 'directorios'] }),
  ])
}

export function useCrearAgencia() {
  const invalidar = useInvalidarAgencias()
  return useMutation({ mutationFn: crearAgencia, retry: false, onSuccess: invalidar })
}

export function useActualizarAgencia() {
  const client = useQueryClient()
  const invalidar = useInvalidarAgencias()
  return useMutation({
    mutationFn: ({ idAgencia, body }: { idAgencia: string; body: AgenciaUpdate }) => actualizarAgencia(idAgencia, body),
    retry: false,
    onSuccess: (resultado) => 'idSolicitud' in resultado
      ? client.invalidateQueries({ queryKey: ['aprobaciones'] })
      : invalidar(),
  })
}

export function useCambiarEstadoAgencia() {
  const client = useQueryClient()
  const invalidar = useInvalidarAgencias()
  return useMutation({
    mutationFn: ({ idAgencia, body }: { idAgencia: string; body: AgenciaEstadoUpdate | { restaurar: true; motivo: string } }) =>
      'restaurar' in body ? restaurarAgencia(idAgencia, body.motivo) : cambiarEstadoAgencia(idAgencia, body),
    retry: false,
    onSuccess: (resultado) => 'idSolicitud' in resultado
      ? client.invalidateQueries({ queryKey: ['aprobaciones'] })
      : invalidar(),
  })
}

export function useAgenciasCerradas(activo: boolean) {
  return useQuery({
    queryKey: [...CLAVE_ADMIN, 'cerradas'],
    queryFn: ({ signal }) => listarAgenciasCerradas(signal),
    enabled: activo,
    retry: false,
  })
}

/** Siempre fresca: otra persona aprueba entre un paso y otro del cierre */
export function useSituacionCierre(idAgencia: string | null) {
  return useQuery({
    queryKey: [...CLAVE_ADMIN, 'cierre', idAgencia],
    queryFn: ({ signal }) => consultarCierre(idAgencia ?? '', signal),
    enabled: idAgencia !== null,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })
}

export function useSolicitarCierre() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ idAgencia, body }: { idAgencia: string; body: CierreAgencia | { idAgenciaDestino: string; motivo: string } }) =>
      'idAgenciaDestino' in body ? reasignarCuentas(idAgencia, body) : solicitarCierreAgencia(idAgencia, body),
    retry: false,
    onSuccess: () => client.invalidateQueries({ queryKey: ['aprobaciones'] }),
  })
}

export function useActividadesOficina() {
  return useQuery({ queryKey: ['organizacion', 'actividades-oficina'], queryFn: ({ signal }) => listarActividades(signal), staleTime: 0, retry: false })
}

export function useTransaccionesInterbancarias() {
  return useQuery({ queryKey: ['organizacion', 'transacciones-interbancarias'], queryFn: ({ signal }) => listarTransaccionesInterbancarias(signal), staleTime: 0, retry: false })
}

export function useAutorizacionesOperacion() {
  return useQuery({ queryKey: ['organizacion', 'autorizaciones-operacion'], queryFn: ({ signal }) => listarAutorizaciones(signal), staleTime: 0, retry: false })
}

export function useRegistrarAutorizacion() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: AutorizacionOperacion) => registrarAutorizacion(body),
    retry: false,
    onSuccess: () => client.invalidateQueries({ queryKey: ['aprobaciones'] }),
  })
}

export function useGuardarActividades() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ tipo, body }: { tipo: TipoAgencia; body: MatrizOficina }) => guardarActividades(tipo, body),
    retry: false,
    onSuccess: () => client.invalidateQueries({ queryKey: ['aprobaciones'] }),
  })
}
