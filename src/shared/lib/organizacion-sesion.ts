import { create } from 'zustand'

/** Cooperativa de la sesión abierta, para lo que `shared` muestra de ella; null sin sesión */
export const useOrganizacionSesion = create<{ id: string | null }>(() => ({ id: null }))
