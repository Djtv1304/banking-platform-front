import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'

import { consultarSolicitudMonetaria, operacionSinConfirmar } from '@/features/caja/api/caja.api'
import type { SolicitudMonetaria } from '@/features/caja/api/deposito.contract'
import type { OperacionPendiente } from '@/features/caja/api/transferencia.contract'
import { useDenominaciones } from '@/features/catalogos'

type Resultado<C> =
  | { tipo: 'comprobante'; comprobante: C }
  | { tipo: 'solicitud'; solicitud: SolicitudMonetaria }
  | { tipo: 'espera'; operacion: OperacionPendiente }

/**
 * Envío de una operación de ventanilla con su registro único: si queda en solicitud (202) se consulta
 * hasta que se ejecuta; si la respuesta se pierde, el reintento reenvía el mismo cuerpo sin duplicarla.
 * Si espera al cliente (`espera`, solo transferencias), repetir ese mismo envío es la consulta de su respuesta.
 */
export function useEnvioVentanilla<C>(registrar: () => Promise<Resultado<C>>, alCompletar: (comprobante: C) => void) {
  const [solicitud, setSolicitud] = useState<SolicitudMonetaria>()
  const [espera, setEspera] = useState<OperacionPendiente>()
  const [envioIncierto, setEnvioIncierto] = useState(false)
  const envio = useMutation({
    mutationFn: async (): Promise<Resultado<C>> => {
      if (solicitud && !espera) {
        const actual = await consultarSolicitudMonetaria(solicitud.idSolicitud)
        if (actual.estado !== 'Ejecutada') return { tipo: 'solicitud', solicitud: actual }
      }
      return registrar()
    },
    onSuccess: (resultado) => {
      if (resultado.tipo === 'comprobante') alCompletar(resultado.comprobante)
      else if (resultado.tipo === 'espera') setEspera(resultado.operacion)
      else setSolicitud(resultado.solicitud)
    },
    onError: (error) => {
      if (!solicitud && !espera && operacionSinConfirmar(error)) setEnvioIncierto(true)
    },
  })
  return { envio, solicitud, espera, envioIncierto }
}

/** Catálogo de denominaciones como mapa id → valor, para validar y sumar el desglose */
export function useValoresDenominaciones() {
  const catalogo = useDenominaciones()
  const valores = new Map(catalogo.data?.map(({ idDenominacion, valor }) => [idDenominacion, valor]))
  return { catalogo, valores }
}
