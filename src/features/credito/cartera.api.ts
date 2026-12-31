import { useQuery } from '@tanstack/react-query'

import { useAuthStore } from '@/features/auth'
import { apiClient } from '@/shared/api'

export type CreditoCliente = {
  idCredito: number
  numeroCredito: string
  estado: string
  capitalPendiente: string
  titular: boolean
  garante: boolean
}
export type ResumenCredito = {
  numeroCredito: string
  montoOriginal: string
  capitalPendiente: string
  tasaNominalAnual: string
  estado: string
  condicion: string
  fechaDesembolso: string
  cuotas: { vencimiento: string; estado: string }[]
}

/** El backend la admite para AUDITOR, CONTADOR y ADMIN */
export const useCarteraCliente = (idCliente: number | undefined) => useQuery({
  queryKey: ['creditos', 'cartera-cliente', idCliente],
  queryFn: async ({ signal }) => (await apiClient.get<CreditoCliente[]>(`/api/v1/creditos/clientes/${idCliente}/cartera`, { signal })).data,
  enabled: idCliente !== undefined,
})

export function useResumenCredito(idCredito: string) {
  const usuario = useAuthStore(s => s.user)
  return useQuery({
    queryKey: ['creditos', 'resumen', idCredito, usuario?.idUsuario, usuario?.idAgencia],
    queryFn: async ({ signal }) => (await apiClient.get<ResumenCredito>(`/api/v1/creditos/${encodeURIComponent(idCredito)}/seguimiento`, { signal })).data,
    enabled: idCredito !== '',
  })
}
