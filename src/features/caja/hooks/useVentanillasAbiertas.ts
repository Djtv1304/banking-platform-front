import { translate } from '@/shared/i18n/catalog'
import type { Language } from '@/shared/i18n/language-store'
import { useDenominaciones } from '@/features/catalogos'
import { useContextoAgencias } from '@/features/caja/hooks/useAgenciasCaja'
import { useBovedasAgencia, useCajasFisicas, useJornadasAbiertas } from '@/features/caja/hooks/useCaja'
import { nombreVentanilla } from '@/features/caja/lib/formato'

/**
 * Las jornadas abiertas de la agencia operativa, con los nombres de sus ventanillas y bóvedas. Las bandejas
 * del supervisor solo pueden resolver jornadas de esa agencia, así que no se piden las de otras aunque el rol
 * permita listarlas. Hasta conocer la agencia operativa no se consulta ninguna jornada.
 */
export function useVentanillasAbiertas() {
  const contexto = useContextoAgencias()
  const idAgencia = contexto.data?.idAgencia ?? null
  const consulta = useJornadasAbiertas(idAgencia)
  const jornadas = consulta.data?.items ?? []
  const cajas = useCajasFisicas(idAgencia !== null)
  const bovedas = useBovedasAgencia(idAgencia ?? '', idAgencia !== null)
  const catalogo = useDenominaciones()

  return {
    contexto,
    idAgencia,
    consulta,
    jornadas,
    valores: new Map(catalogo.data.map((item) => [item.idDenominacion, item.valor])),
    nombreBoveda: (idBoveda: number, language: Language = 'es') => bovedas.data?.find((item) => item.idBoveda === idBoveda)?.codigoBoveda ?? translate(language, "Bóveda {id}", { id: idBoveda }),
    ventanilla: (idJornada: number, language: Language = 'es') => {
      const jornada = jornadas.find((item) => item.idJornadaCaja === idJornada)
      if (!jornada) return translate(language, "Jornada {id}", { id: idJornada })
      return nombreVentanilla(cajas.data?.find((item) => item.idCajaFisica === jornada.idCajaFisica) ?? { idCajaFisica: jornada.idCajaFisica, codigoCaja: null }, language)
    },
  }
}

export type VentanillasAbiertas = ReturnType<typeof useVentanillasAbiertas>
