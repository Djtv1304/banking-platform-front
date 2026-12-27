import { create } from 'zustand'

interface EstadoAccesos {
  /** La última relectura de los accesos no respondió */
  fallo: boolean
  /** La sesión ya trabaja en otra agencia: esta página sigue en la anterior hasta que se recargue */
  agenciaCambiada: boolean
}

export const useEstadoAccesos = create<EstadoAccesos>(() => ({ fallo: false, agenciaCambiada: false }))
