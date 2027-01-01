import { obtenerSolicitud } from '@/features/aprobaciones/api/aprobaciones.api'
import { leerAcceso } from '@/features/usuarios/api/accesoPersonal'
import type { SeguimientoDirectorio } from '@/features/usuarios/hooks/useSeguimientoDirectorio'
import { enCurso, objetivoAlta } from '@/features/usuarios/api/seguimientoDirectorio'
import { solicitarMovimiento } from '@/features/usuarios/api/directorio'
import { keepPreviousData, skipToken, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'

import { ApiError, toApiError } from '@/shared/api'
import { refreshSession, useAuthStore } from '@/features/auth'
import {
  cambiarRolUsuario,
  cambioSinConfirmar,
  crearUsuario,
  editarUsuario,
  listarUsuarios,
  obtenerUsuario,
  mensajeErrorCambio,
  trasladarUsuario,
} from '@/features/usuarios/api/usuarios.api'
import type { EdicionUsuario, RolUsuario, UsuarioDetalle } from '@/features/usuarios/api/usuarios.contract'

export const USUARIOS_KEY = ['usuarios'] as const
const LISTA_KEY = [...USUARIOS_KEY, 'lista'] as const
const detalleKey = (idUsuario: number | null) => [...USUARIOS_KEY, 'detalle', idUsuario] as const

/** Un 4xx (filtro inválido, sin permiso, inexistente, límite de solicitudes) no se arregla reintentando */
const reintentar = (fallos: number, error: Error) =>
  fallos < 1 && !(error instanceof ApiError && error.status !== null && error.status < 500)

/** AUT-05 · Mientras llega otra página u otro orden se sigue viendo la tabla anterior */
export const useUsuarios = (params: Record<string, string>, habilitado: boolean) =>
  useQuery({
    queryKey: [...LISTA_KEY, params],
    queryFn: ({ signal }) => listarUsuarios(params, signal),
    enabled: habilitado,
    placeholderData: keepPreviousData,
    retry: reintentar,
  })

/** AUT-06 · Al crear, el listado se vuelve a pedir para que aparezca el nuevo usuario */
export function useCrearUsuario(directorio?: SeguimientoDirectorio) {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async (alta: Parameters<typeof crearUsuario>[0]): ReturnType<typeof crearUsuario> => {
      if (!directorio) return crearUsuario(alta)
      const objetivo = await objetivoAlta(alta.email)
      if (directorio.solicitudes.some(s => s.idObjetivo === objetivo && enCurso(s))) {
        throw new ApiError('', 409, 'ALTA_EN_CURSO')
      }
      const resultado = await solicitarMovimiento({ accion: 'Alta', alta })
      directorio.registrar(resultado.solicitud.idSolicitud, objetivo)
      return resultado
    },
    onError: error => {
      if (directorio && toApiError(error).status === 409) {
        directorio.actualizar()
        if (toApiError(error).code !== 'ALTA_EN_CURSO') return cache.invalidateQueries({ queryKey: USUARIOS_KEY })
      }
    },
    retry: false,
    onSuccess: (resultado) => {
      if (resultado.tipo !== 'creado') return cache.invalidateQueries({ queryKey: ['aprobaciones'] })
      const { usuario } = resultado
      cache.setQueryData(detalleKey(usuario.idUsuario), usuario)
      return cache.invalidateQueries({ queryKey: LISTA_KEY })
    },
  })
}

export function useCuentaPropia(email?: string) {
  const correo = useAuthStore(s => s.user?.email?.trim().toLowerCase())
  return !correo || correo === email?.trim().toLowerCase()
}

export function useAccesoPersonal(id: number, habilitado: boolean) {
  const actor = useAuthStore(s => s.user)
  return useQuery({
    queryKey: ['usuarios', 'acceso', actor?.idOrganizacion, actor?.idUsuario, actor?.idAgencia, id],
    queryFn: ({ signal }) => leerAcceso(id, signal),
    enabled: habilitado, retry: false, refetchInterval: 30000, gcTime: 0,
  })
}

/** AUT-07 · `null` cuando el id de la URL no es válido: no se llama a la API */
export const useUsuario = (idUsuario: number | null, habilitado: boolean) =>
  useQuery({
    queryKey: detalleKey(idUsuario),
    queryFn: ({ signal }) => obtenerUsuario(idUsuario as number, signal),
    enabled: habilitado && idUsuario !== null,
    retry: reintentar,
  })

/**
 * Tras AUT-08/09 la respuesta ya es el detalle actualizado: se guarda tal cual (sin esperar otro GET)
 * y el listado se marca para volver a pedirse. Si el resultado es incierto se relee la ficha.
 */
async function confirmar(cache: QueryClient, usuario: UsuarioDetalle) {
  await cache.cancelQueries({ queryKey: detalleKey(usuario.idUsuario) })
  cache.setQueryData(detalleKey(usuario.idUsuario), usuario)
  return cache.invalidateQueries({ queryKey: LISTA_KEY })
}

type ResultadoCambio = Awaited<ReturnType<typeof cambiarRolUsuario>>
type SolicitudRoles = Extract<ResultadoCambio, { tipo: 'solicitud' }>['solicitud']
type Recuperacion = {
  mensaje: string
  recargarAgencias: boolean
  confirmar: (usuario: UsuarioDetalle) => boolean
}

const recuperacionKey = (idUsuario: number) => [...USUARIOS_KEY, 'recuperacion', idUsuario] as const
const solicitudKey = (idUsuario: number) => [...USUARIOS_KEY, 'solicitud-roles', idUsuario] as const

export function useRecuperacionUsuario(idUsuario: number) {
  return useQuery<Recuperacion | null>({
    queryKey: recuperacionKey(idUsuario),
    queryFn: skipToken,
    initialData: null,
    gcTime: Infinity,
  }).data
}

export function useSolicitudRoles(idUsuario: number) {
  return useQuery<SolicitudRoles | null>({
    queryKey: solicitudKey(idUsuario),
    queryFn: skipToken,
    initialData: null,
    gcTime: Infinity,
  }).data
}

async function actualizarAgencias(cache: QueryClient, idUsuario: number) {
  await Promise.all([
    cache.invalidateQueries({ queryKey: ['usuarios', 'agencias', idUsuario] }, { throwOnError: true }),
    cache.invalidateQueries({ queryKey: ['usuarios', 'agencias-historial', idUsuario] }),
  ])
}

export function useConsultarCambio(idUsuario: number) {
  const cache = useQueryClient()
  return useMutation({
    retry: false,
    mutationFn: async () => {
      const pendiente = cache.getQueryData<Recuperacion>(recuperacionKey(idUsuario))
      const usuario = await obtenerUsuario(idUsuario)
      const confirmado = pendiente?.confirmar(usuario) ?? true
      await confirmar(cache, usuario)
      if (pendiente?.recargarAgencias) await actualizarAgencias(cache, idUsuario)
      if (confirmado) cache.setQueryData(recuperacionKey(idUsuario), null)
      return confirmado
    },
  })
}

/**
 * El cambio de roles enviado bloquea otro hasta que se resuelve. Su estado se consulta en Aprobaciones;
 * aquí solo se comprueba para liberar el botón y, si se ejecutó, traer los roles confirmados.
 */
export function useLiberarSolicitudRoles(idUsuario: number) {
  const cache = useQueryClient()
  const id = useSolicitudRoles(idUsuario)?.idSolicitud
  const consulta = useQuery({
    queryKey: [...solicitudKey(idUsuario), 'estado', id],
    queryFn: id === undefined ? skipToken : async ({ signal }) => {
      const solicitud = await obtenerSolicitud(id, signal)
      if (enCurso(solicitud)) return solicitud.estado
      if (solicitud.estado === 'Ejecutada') {
        await confirmar(cache, await obtenerUsuario(idUsuario, signal))
        await actualizarAgencias(cache, idUsuario).catch(() => undefined)
      }
      cache.setQueryData(solicitudKey(idUsuario), null)
      return solicitud.estado
    },
    retry: false, staleTime: 0, gcTime: 0, refetchInterval: 30_000,
  })
  return { id, error: consulta.error, reintentar: () => void consulta.refetch() }
}

function useCambioUsuario<T>(
  idUsuario: number,
  enviar: (valor: T) => Promise<UsuarioDetalle>,
  verificar: (valor: T, usuario: UsuarioDetalle) => boolean,
  agencias = false,
) {
  const cache = useQueryClient()
  const recuperacion = useRecuperacionUsuario(idUsuario)
  const mutacion = useMutation({
    scope: { id: 'usuarios-cambio-' + idUsuario },
    mutationFn: async (valor: T) => {
      if (cache.getQueryData(recuperacionKey(idUsuario))) {
        throw new ApiError('Consulta el cambio pendiente antes de guardar.', 409, 'cambio_pendiente')
      }
      return enviar(valor)
    },
    retry: false,
    onSuccess: async (usuario) => {
      await confirmar(cache, usuario)
      if (agencias) await actualizarAgencias(cache, idUsuario).catch(() => undefined)
      await refreshSession()
    },
    onError: (error, valor) => {
      if (!cambioSinConfirmar(error)) return
      const { code } = toApiError(error)
      cache.setQueryData<Recuperacion>(recuperacionKey(idUsuario), {
        mensaje: mensajeErrorCambio(error),
        recargarAgencias: code === 'ASIGNACIONES_CAJA_OCUPADAS' || agencias,
        confirmar: (usuario) => code === 'ASIGNACIONES_CAJA_OCUPADAS' || verificar(valor, usuario),
      })
    },
  })
  return { ...mutacion, bloqueado: !!recuperacion }
}

/** AUT-08 */
export const useEditarUsuario = (idUsuario: number) =>
  useCambioUsuario(idUsuario, (cambios: EdicionUsuario) => editarUsuario(idUsuario, cambios), (cambios, usuario) => {
    if ('email' in cambios && cambios.email !== undefined) return usuario.email.toLowerCase() === cambios.email.toLowerCase()
    if ('estado' in cambios) return usuario.estado === cambios.estado
    return Object.entries(cambios).every(([campo, valor]) => usuario[campo as keyof UsuarioDetalle] === valor)
  })

export const useTrasladarUsuario = (idUsuario: number) =>
  useCambioUsuario(idUsuario, (idAgencia: string) => trasladarUsuario(idUsuario, idAgencia), (idAgencia, usuario) => usuario.idAgencia === idAgencia, true)

/** AUT-09 */
export function useCambiarRol(idUsuario: number) {
  const cache = useQueryClient()
  const recuperacion = useRecuperacionUsuario(idUsuario)
  const solicitud = useSolicitudRoles(idUsuario)
  const mutacion = useMutation({
    scope: { id: 'usuarios-cambio-' + idUsuario },
    mutationFn: async (roles: RolUsuario[]) => {
      if (cache.getQueryData(recuperacionKey(idUsuario)) || cache.getQueryData(solicitudKey(idUsuario))) {
        throw new ApiError('Consulta el cambio pendiente antes de guardar.', 409, 'cambio_pendiente')
      }
      return cambiarRolUsuario(idUsuario, roles)
    },
    retry: false,
    onSuccess: async (resultado) => {
      if (resultado.tipo === 'aplicado') return confirmar(cache, resultado.usuario)
      cache.setQueryData(solicitudKey(idUsuario), resultado.solicitud)
      await cache.invalidateQueries({ queryKey: ['aprobaciones'] })
    },
    onError: async (error) => {
      // La ficha o la bandeja pueden estar desactualizadas; el borrador se conserva en el diálogo
      if (toApiError(error).status !== 409 && !cambioSinConfirmar(error)) return
      await Promise.all([detalleKey(idUsuario), ['aprobaciones']].map(queryKey => cache.invalidateQueries({ queryKey })))
    },
  })
  return { ...mutacion, bloqueado: !!recuperacion || !!solicitud }
}
