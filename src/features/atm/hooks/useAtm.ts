import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError } from '@/shared/api'
import {
  abrirCuadre,
  aplicarLiquidacion,
  importarLiquidacion,
  listarPartidasRed,
  cerrarCuadre,
  iniciarRevisionCuadre,
  cambiarEstadoTerminal,
  configurarGaveta,
  crearTerminal,
  editarTerminal,
  solicitarEfectivo,
  confirmarSolicitudEfectivo,
  listarCuadres,
  listarGavetas,
  listarHistorialEstados,
  listarMovimientosTerminal,
  listarSolicitudesEfectivo,
  listarTerminales,
  obtenerAlertaIntegridadCuadre,
  rechazarSolicitudEfectivo,
  registrarArqueo,
  solicitarReingresoCuadre,
} from '@/features/atm/api/atm.api'
import type { AbrirCuadre, Arqueo, GavetaConfig, NuevaSolicitudEfectivo, TerminalAlta, TerminalEdicion } from '@/features/atm/api/atm.contract'

export const ATM_KEY = ['atm'] as const

const reintentar = (fallos: number, error: Error) =>
  fallos < 1 && !(error instanceof ApiError && error.status !== null && error.status < 500)
const FRESCO = { staleTime: 0, retry: reintentar } as const

export const useTerminales = (params: Record<string, string>, habilitado: boolean) =>
  useQuery({ ...FRESCO, queryKey: [...ATM_KEY, 'terminales', params], queryFn: ({ signal }) => listarTerminales(params, signal), enabled: habilitado, placeholderData: keepPreviousData })

export const useGavetas = (id: number | null) =>
  useQuery({ ...FRESCO, queryKey: [...ATM_KEY, 'gavetas', id], queryFn: ({ signal }) => listarGavetas(id as number, signal), enabled: id !== null })

export const useHistorialEstados = (id: number | null) =>
  useQuery({ ...FRESCO, queryKey: [...ATM_KEY, 'historial-estados', id], queryFn: ({ signal }) => listarHistorialEstados(id as number, signal), enabled: id !== null })

export const useMovimientosTerminal = (id: number | null, params: Record<string, string>) =>
  useQuery({ ...FRESCO, queryKey: [...ATM_KEY, 'movimientos', id, params], queryFn: ({ signal }) => listarMovimientosTerminal(id as number, params, signal), enabled: id !== null, placeholderData: keepPreviousData })

export const useSolicitudesEfectivo = (params: Record<string, string>, habilitado: boolean) =>
  useQuery({ ...FRESCO, queryKey: [...ATM_KEY, 'solicitudes', params], queryFn: ({ signal }) => listarSolicitudesEfectivo(params, signal), enabled: habilitado })

export const useCuadres = (params: Record<string, string>, habilitado: boolean) =>
  useQuery({ ...FRESCO, queryKey: [...ATM_KEY, 'cuadres', params], queryFn: ({ signal }) => listarCuadres(params, signal), enabled: habilitado, placeholderData: keepPreviousData })

export const useAlertaIntegridadCuadre = (idCuadreATM: number, habilitado: boolean) =>
  useQuery({
    ...FRESCO,
    queryKey: [...ATM_KEY, 'cuadres', idCuadreATM, 'alerta-integridad'],
    queryFn: ({ signal }) => obtenerAlertaIntegridadCuadre(idCuadreATM, signal),
    enabled: habilitado,
  })

function useMutacion<A, R>(fn: (args: A) => Promise<R>) {
  const cliente = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: () => cliente.invalidateQueries({ queryKey: ATM_KEY }) })
}

export const useCambiarEstado = () => useMutacion(({ id, estado, motivo }: { id: number; estado: string; motivo?: string }) => cambiarEstadoTerminal(id, estado, motivo))
export const useConfirmarSolicitud = () => useMutacion((id: number) => confirmarSolicitudEfectivo(id))
export const useRechazarSolicitud = () => useMutacion(({ id, motivo }: { id: number; motivo: string }) => rechazarSolicitudEfectivo(id, motivo))
export const useAbrirCuadre = () => useMutacion(({ idATM, cuerpo }: { idATM: number; cuerpo: AbrirCuadre }) => abrirCuadre(idATM, cuerpo))
export const useRegistrarArqueo = () => useMutacion(({ id, cuerpo }: { id: number; cuerpo: Arqueo }) => registrarArqueo(id, cuerpo))
export const useIniciarRevision = () => useMutacion((id: number) => iniciarRevisionCuadre(id))
export const useCerrarCuadre = () => useMutacion(({ id, resolucion }: { id: number; resolucion: string }) => cerrarCuadre(id, resolucion))
export const useSolicitarReingreso = () => useMutacion(({ id, motivo }: { id: number; motivo?: string }) => solicitarReingresoCuadre(id, motivo))
export const useCrearTerminal = () => useMutacion((cuerpo: TerminalAlta) => crearTerminal(cuerpo))
export const useEditarTerminal = () => useMutacion(({ id, cuerpo }: { id: number; cuerpo: TerminalEdicion }) => editarTerminal(id, cuerpo))
export const useConfigurarGaveta = () => useMutacion(({ id, numero, cuerpo }: { id: number; numero: number; cuerpo: GavetaConfig }) => configurarGaveta(id, numero, cuerpo))
export const useSolicitarEfectivo = () =>
  useMutacion(({ id, tipo, cuerpo }: { id: number; tipo: 'Abastecimiento' | 'Descarga'; cuerpo: NuevaSolicitudEfectivo }) => solicitarEfectivo(id, tipo, cuerpo))

/** Código del ATM por id, para no mostrar números internos en solicitudes y cuadres */
export function useCodigosAtm() {
  const terminales = useTerminales({ pageSize: '100' }, true)
  const codigos = new Map((terminales.data?.items ?? []).map((t) => [t.idATM, t.codigoATM] as const))
  return (id: number) => codigos.get(id) ?? `#${id}`
}

export const usePartidasRed = (params: Record<string, string>, habilitado: boolean) =>
  useQuery({ ...FRESCO, queryKey: [...ATM_KEY, 'redes-partidas', params], queryFn: ({ signal }) => listarPartidasRed(params, signal), enabled: habilitado })
export const useImportarLiquidacion = () =>
  useMutacion(({ idRed, idCuenta, archivo }: { idRed: number; idCuenta: number; archivo: File }) => importarLiquidacion(idRed, idCuenta, archivo))
export const useAplicarLiquidacion = () => useMutacion(({ idRed, id }: { idRed: number; id: number }) => aplicarLiquidacion(idRed, id))
