import { useDenominaciones } from '@/features/catalogos'
import { useBovedasAgencia, useCajasFisicas, useJornadasAbiertas } from '@/features/caja/hooks/useCaja'
import { nombreVentanilla } from '@/features/caja/lib/formato'

/** Las jornadas abiertas de la agencia del supervisor, con los nombres de sus ventanillas y bóvedas */
export function useVentanillasAbiertas() {
  const consulta = useJornadasAbiertas()
  const jornadas = consulta.data?.items ?? []
  const cajas = useCajasFisicas(true)
  // El alcance es la agencia del supervisor: todas las jornadas abiertas son de la misma
  const idAgencia = jornadas[0]?.idAgencia ?? ''
  const bovedas = useBovedasAgencia(idAgencia, idAgencia !== '')
  const catalogo = useDenominaciones()

  return {
    consulta,
    jornadas,
    valores: new Map(catalogo.data.map((item) => [item.idDenominacion, item.valor])),
    nombreBoveda: (idBoveda: number) => bovedas.data?.find((item) => item.idBoveda === idBoveda)?.codigoBoveda ?? `Bóveda ${idBoveda}`,
    ventanilla: (idJornada: number) => {
      const jornada = jornadas.find((item) => item.idJornadaCaja === idJornada)
      if (!jornada) return `Jornada ${idJornada}`
      return nombreVentanilla(cajas.data?.find((item) => item.idCajaFisica === jornada.idCajaFisica) ?? { idCajaFisica: jornada.idCajaFisica, codigoCaja: null })
    },
  }
}
