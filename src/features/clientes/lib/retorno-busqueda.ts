import { createContext, useContext } from 'react'
import type { FiltrosClientes } from '@/features/clientes/lib/consulta'

export type EstadoBusquedaClientes = { filtros: FiltrosClientes; busqueda: { filtros: FiltrosClientes; page: number } }

export function crearRetorno() {
  let estado: EstadoBusquedaClientes | undefined
  let volver = false
  return {
    leer: () => volver ? estado : undefined,
    guardar: (valor: EstadoBusquedaClientes) => { estado = valor; volver = false },
    activar: () => { volver = true },
    limpiar: () => { estado = undefined; volver = false },
  }
}
export const ContextoRetorno = createContext<ReturnType<typeof crearRetorno> | null>(null)
export function useRetornoBusquedaClientes() { return useContext(ContextoRetorno) }
