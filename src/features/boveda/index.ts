// Archivo Barril (Barrel file): Centraliza y controla la API pública de este módulo.

export { BOVEDA_ROLES } from '@/features/boveda/lib/acceso'

// Lo comparte caja para pedir dotaciones (E7-02): la misma cuadrícula y las mismas reglas de piezas
export { CuadriculaDenominaciones } from '@/features/boveda/components/operaciones/CuadriculaDenominaciones'
export { etiquetaValor, formatearCantidad } from '@/features/boveda/lib/formato'
// E10-03: el cajero automático se abastece desde una bóveda de su agencia
export { useBovedas } from '@/features/boveda/hooks/useBovedas'
export {
  armarDesglose,
  claveDenominacion,
  erroresPorDenominacion,
  leerCantidad,
  nuevaClaveIdempotencia,
  totalDesglose,
  type Cantidades,
} from '@/features/boveda/lib/operaciones'
