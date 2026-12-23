import { useState } from 'react'

import { Aviso, Cargando, InsigniaEstado, Paginacion } from '@/shared/ui'
import { useAuthStore } from '@/features/auth'
import { useTiposMovimientoCaja } from '@/features/catalogos'
import type { CajaFisica, Jornada, MovimientoCaja } from '@/features/caja/api/caja.contract'
import { Bloque, Dato, ErrorBloque } from '@/features/caja/components/Bloques'
import { BotonComprobante } from '@/features/caja/components/BotonComprobante'
import { CuadreJornada } from '@/features/caja/components/CuadreJornada'
import { SolicitudesDotacion } from '@/features/caja/components/SolicitudesDotacion'
import { SolicitudReverso } from '@/features/caja/components/SolicitudReverso'
import { ULTIMAS_OPERACIONES, useDotaciones, useUltimosMovimientos } from '@/features/caja/hooks/useCaja'
import {
  codigoMovimiento,
  ESTADO_JORNADA,
  etiquetaTipoDotacion,
  etiquetaTipoMovimiento,
  formatearFechaHora,
  formatearMonto,
  jornadaSuperoCorte,
  montoConSigno,
  nombreVentanilla,
  tieneComprobante,
  totalDotado,
} from '@/features/caja/lib/formato'
import { efectivoReversible, puedeSolicitarReverso } from '@/features/caja/lib/reverso'

/**
 * Inicio de ventanilla con la jornada abierta: estado, ventanilla, solicitudes de dotación, efectivo
 * recibido, cuadre y cierre, y últimas operaciones con su comprobante y su reverso (CAJ-04, E7-02, E7-09, CAJ-08, CAJ-12 y E7-08). `caja` es null si CAJ-01 no la trae (otra agencia o inactiva).
 */
export function PanelJornada({ jornada, caja }: { jornada: Jornada; caja: CajaFisica | null }) {
  const dotaciones = useDotaciones(jornada.idJornadaCaja)
  const [pagina, setPagina] = useState(1)
  const movimientos = useUltimosMovimientos(jornada.idJornadaCaja, pagina)
  const tipos = useTiposMovimientoCaja()
  const estado = ESTADO_JORNADA[jornada.estado]
  const usuario = useAuthStore((s) => s.user)
  const reversa = puedeSolicitarReverso(usuario?.roles, usuario?.permisos)

  return (
    <div className="flex flex-col gap-5">
      {jornadaSuperoCorte(jornada) && <Aviso tono="error">La jornada superó su corte contable. Debes cerrarla.</Aviso>}

      <Bloque id="jornada-resumen" titulo="Mi jornada">
        <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Dato etiqueta="Estado">
            <InsigniaEstado tono={estado.tono}>{estado.texto}</InsigniaEstado>
          </Dato>
          <Dato etiqueta="Ventanilla">
            {nombreVentanilla(caja ?? { idCajaFisica: jornada.idCajaFisica, codigoCaja: null })}
            <span className="block text-sm font-normal text-muted-foreground">Agencia {jornada.idAgencia}</span>
          </Dato>
          <Dato etiqueta="Apertura">{formatearFechaHora(jornada.fechaHoraApertura)}</Dato>
          <Dato etiqueta="Dinero inicial">{formatearMonto(jornada.dineroInicial)}</Dato>
        </dl>
        {caja?.limiteEfectivoCaja != null && (
          <p className="text-sm text-muted-foreground">Límite de efectivo de la ventanilla: {formatearMonto(caja.limiteEfectivoCaja)}</p>
        )}
        {jornada.observacion && <p className="text-sm text-muted-foreground">Observación: {jornada.observacion}</p>}
      </Bloque>

      <CuadreJornada jornada={jornada} />

      <SolicitudesDotacion jornada={jornada} dotacionesRecibidas={dotaciones.isSuccess ? dotaciones.data.length : null} />

      <Bloque id="jornada-dotaciones" titulo="Efectivo recibido de la bóveda">
        {dotaciones.isPending ? (
          <Cargando texto="Cargando las dotaciones…" />
        ) : dotaciones.isError ? (
          <ErrorBloque error={dotaciones.error} que="consultar las dotaciones" cargando={dotaciones.isFetching} reintentar={() => void dotaciones.refetch()} />
        ) : dotaciones.data.length === 0 ? (
          <Aviso>Todavía no recibes efectivo de la bóveda. Entra cuando el supervisor confirma tu solicitud de dotación.</Aviso>
        ) : (
          <>
            <p className="text-base">
              Total recibido: <strong className="text-heading">{formatearMonto(totalDotado(dotaciones.data))}</strong>
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Dotaciones de la jornada</caption>
                <thead className="text-muted-foreground">
                  <tr>
                    <th scope="col" className="py-2 pr-4 font-medium">Tipo</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Monto</th>
                    <th scope="col" className="py-2 font-medium">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {dotaciones.data.map((dotacion) => (
                    <tr key={dotacion.idDotacionCaja} className="border-t border-border">
                      <td className="py-2 pr-4">{etiquetaTipoDotacion(dotacion.tipoDotacion)}</td>
                      <td className="py-2 pr-4 text-right tabular-nums">{dotacion.monto != null ? formatearMonto(dotacion.monto) : '—'}</td>
                      <td className="py-2">{dotacion.estado ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Bloque>

      <Bloque id="jornada-operaciones" titulo="Operaciones de la jornada">
        {movimientos.isPending ? (
          <Cargando texto="Cargando las operaciones…" />
        ) : movimientos.isError ? (
          <ErrorBloque error={movimientos.error} que="consultar las operaciones" cargando={movimientos.isFetching} reintentar={() => void movimientos.refetch()} />
        ) : movimientos.data.items.length === 0 ? (
          <Aviso>Aún no hay operaciones en esta jornada.</Aviso>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Últimas operaciones de la jornada</caption>
                <thead className="text-muted-foreground">
                  <tr>
                    <th scope="col" className="py-2 pr-4 font-medium">Fecha y hora</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Operación</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Monto</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Observación</th>
                    <th scope="col" className="py-2 font-medium"><span className="sr-only">Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  {movimientos.data.items.map((movimiento) => (
                    <tr key={movimiento.idMovimientoCaja} className="border-t border-border">
                      <td className="py-2 pr-4 whitespace-nowrap">{movimiento.fechaHora ? formatearFechaHora(movimiento.fechaHora) : '—'}</td>
                      <td className="py-2 pr-4">{etiquetaTipoMovimiento(movimiento, tipos.data)}
                        {movimiento.estadoTransaccion === 'Reversada' && <span className="block text-xs text-muted-foreground">Reversada</span>}
                        {movimiento.tipoOperacion === 'Reverso' && movimiento.idTransaccionRelacionada != null &&
                          <span className="block text-xs text-muted-foreground">Operación original #{movimiento.idTransaccionRelacionada}</span>}
                      </td>
                      <td className="py-2 pr-4 text-right whitespace-nowrap tabular-nums">{montoConSigno(movimiento)}</td>
                      <td className="py-2 pr-4 text-muted-foreground">{movimiento.observacion ?? '—'}</td>
                      <td className="py-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {movimiento.idTransaccion != null && tieneComprobante(movimiento, tipos.data) && (
                            <BotonComprobante
                              idTransaccion={movimiento.idTransaccion}
                              texto="Comprobante"
                              etiqueta={`Comprobante de ${etiquetaTipoMovimiento(movimiento, tipos.data).toLowerCase()} por ${montoConSigno(movimiento)}`}
                              compacto
                            />
                          )}
                          {reversa && (
                            <AccionReverso
                              movimiento={movimiento}
                              codigo={codigoMovimiento(movimiento, tipos.data)}
                              operacion={etiquetaTipoMovimiento(movimiento, tipos.data)}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {movimientos.data.total > ULTIMAS_OPERACIONES && (
              <Paginacion
                resumen={`Operaciones ${(pagina - 1) * ULTIMAS_OPERACIONES + 1} a ${Math.min(pagina * ULTIMAS_OPERACIONES, movimientos.data.total)} de ${movimientos.data.total}, de la más reciente a la más antigua.`}
                page={pagina}
                totalPaginas={Math.ceil(movimientos.data.total / ULTIMAS_OPERACIONES)}
                ocupado={movimientos.isFetching}
                onCambiar={setPagina}
              />
            )}
          </>
        )}
      </Bloque>
    </div>
  )
}

/** E7-08 · Solo el depósito (o aporte) y el retiro con su transacción; el monto es el de la operación */
function AccionReverso({ movimiento, codigo, operacion }: { movimiento: MovimientoCaja; codigo: string | null; operacion: string }) {
  const efectivo = efectivoReversible(movimiento, codigo)
  if (!efectivo || movimiento.idTransaccion == null || movimiento.monto == null) return null
  return <SolicitudReverso idTransaccion={movimiento.idTransaccion} operacion={operacion} monto={movimiento.monto} efectivo={efectivo} compacto />
}
