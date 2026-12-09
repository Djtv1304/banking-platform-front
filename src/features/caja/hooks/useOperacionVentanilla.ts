import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'

import { consultarSolicitudMonetaria, operacionSinConfirmar } from '@/features/caja/api/caja.api'
import type { SolicitudMonetaria } from '@/features/caja/api/deposito.contract'
import { useDenominaciones } from '@/features/catalogos'

type Resultado<C> = { tipo: 'comprobante'; comprobante: C } | { tipo: 'solicitud'; solicitud: SolicitudMonetaria }

/**
 * Envío de una operación de ventanilla con su registro único: si queda en solicitud (202) se consulta
 * hasta que se ejecuta; si la respuesta se pierde, el reintento reenvía el mismo cuerpo sin duplicarla.
 */
export function useEnvioVentanilla<C>(registrar: () => Promise<Resultado<C>>, alCompletar: (comprobante: C) => void) {
  const [solicitud, setSolicitud] = useState<SolicitudMonetaria>()
  const [envioIncierto, setEnvioIncierto] = useState(false)
  const envio = useMutation({
    mutationFn: async (): Promise<Resultado<C>> => {
      if (solicitud) {
        const actual = await consultarSolicitudMonetaria(solicitud.idSolicitud)
        if (actual.estado !== 'Ejecutada') return { tipo: 'solicitud', solicitud: actual }
      }
      return registrar()
    },
    onSuccess: (resultado) => {
      if (resultado.tipo === 'comprobante') alCompletar(resultado.comprobante)
      else setSolicitud(resultado.solicitud)
    },
    onError: (error) => {
      if (!solicitud && operacionSinConfirmar(error)) setEnvioIncierto(true)
    },
  })
  return { envio, solicitud, envioIncierto }
}

/** Catálogo de denominaciones como mapa id → valor, para validar y sumar el desglose */
export function useValoresDenominaciones() {
  const catalogo = useDenominaciones()
  const valores = new Map(catalogo.data?.map(({ idDenominacion, valor }) => [idDenominacion, valor]))
  return { catalogo, valores }
}
