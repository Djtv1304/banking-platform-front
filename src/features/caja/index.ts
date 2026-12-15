// Archivo Barril (Barrel file): Centraliza y controla la API pública de este módulo.
// Sirve para exportar únicamente los componentes, hooks o tipos que otros módulos necesitan usar, ocultando los archivos internos.
export { TiposMovimientoCajaPage } from '@/features/caja/pages/TiposMovimientoCajaPage'
export { VentanillaPage } from '@/features/caja/pages/VentanillaPage'
export { DepositoPage } from '@/features/caja/pages/DepositoPage'
export { RetiroPage } from '@/features/caja/pages/RetiroPage'
export { DotacionesPorConfirmarPage } from '@/features/caja/pages/DotacionesPorConfirmarPage'
export { CierresPorConfirmarPage } from '@/features/caja/pages/CierresPorConfirmarPage'
export { FinDeDiaPage } from '@/features/caja/pages/FinDeDiaPage'
export { CajasFisicasPage, DetalleCajaFisicaPage } from '@/features/caja/pages/CajasFisicasPage'
export { JornadasCajaPage } from '@/features/caja/pages/JornadasCajaPage'
export { TransferenciaPage } from '@/features/caja/pages/TransferenciaPage'
export { CAJA_ROLES } from '@/features/caja/lib/acceso'
// CAJ-10 · Series de billetes y excedente de efectivo en los ingresos que reutilizan el depósito (E9-09)
export { SeccionSeries } from '@/features/caja/components/CampoSeriesBilletes'
export { AvisoExcedente } from '@/features/caja/components/AvisoExcedente'
export { revisarSeries } from '@/features/caja/lib/deposito'
export { excedenteLimiteEfectivoSchema } from '@/features/caja/api/deposito.contract'
export { mensajeErrorSeries, seriesRechazadas } from '@/features/caja/api/caja.api'
// E7-08 · Solicitud del reverso de una operación de ventanilla, también desde la consulta de transacciones
export { SolicitudReverso } from '@/features/caja/components/SolicitudReverso'
export { efectivoDeTransaccion, puedeSolicitarReverso } from '@/features/caja/lib/reverso'
