import { useId, type ReactNode } from 'react'

import { Button, InsigniaEstado } from '@/shared/ui'
import { etiquetaEstadoAsiento } from '@/features/contabilidad'
import type { TransaccionDetalle } from '@/features/transacciones/api/transacciones.contract'
import {
  describirImpuesto,
  documentoPersona,
  etiquetaMovimientoCaja,
  etiquetaMovimientoCuenta,
  etiquetaNaturaleza,
  formatearDinero,
  formatearFecha,
  formatearFechaHora,
  tonoEstado,
} from '@/features/transacciones/lib/transacciones'

export function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-muted-foreground">{etiqueta}</dt>
      <dd className="text-base font-medium text-heading">{children}</dd>
    </div>
  )
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 border-t border-border pt-4">
      <h3 id={id} className="text-sm font-semibold text-heading">
        {titulo}
      </h3>
      {children}
    </section>
  )
}

interface Columna {
  texto: string
  derecha?: boolean
}

function Tabla({ etiqueta, columnas, filas }: { etiqueta: string; columnas: Columna[]; filas: { clave: number; celdas: ReactNode[] }[] }) {
  return (
    <div className="overflow-x-auto">
      <table aria-label={etiqueta} className="w-full min-w-[480px] text-left text-sm">
        <thead className="border-b border-border text-muted-foreground">
          <tr>
            {columnas.map((columna) => (
              <th key={columna.texto} scope="col" className={`px-3 py-2 font-medium ${columna.derecha ? 'text-right' : ''}`}>
                {columna.texto}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila) => (
            <tr key={fila.clave} className="border-b border-border last:border-0">
              {fila.celdas.map((celda, i) => (
                <td key={columnas[i].texto} className={`px-3 py-2 text-heading ${columnas[i].derecha ? 'text-right tabular-nums' : ''}`}>
                  {celda}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const siNo = (valor: boolean) => (valor ? 'Sí' : 'No')

export interface SeccionesDetalleProps {
  trx: TransaccionDetalle
  verCuenta: (idCuenta: number) => ReactNode
  /** Solo quien consulta asientos desde la matriz tiene a dónde ir */
  verAsiento: (idAsiento: number, numero: string) => ReactNode
  verAprobacion: (idSolicitud: number) => ReactNode
  onAbrir: (idTransaccion: number) => void
}

/** E7-12 · Lo que el back agrega al detalle: quién estuvo en ventanilla, cómo se movió el dinero y qué quedó registrado */
export function SeccionesDetalle({ trx, verCuenta, verAsiento, verAprobacion, onAbrir }: SeccionesDetalleProps) {
  const irA = (idTransaccion: number) => (
    <Button variant="link" className="h-auto p-0 text-base" onClick={() => onAbrir(idTransaccion)}>
      Transacción {idTransaccion}
    </Button>
  )

  return (
    <>
      {trx.persona && (
        <Seccion titulo="Persona en ventanilla">
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Dato etiqueta="Rol">{trx.persona.rol}</Dato>
            <Dato etiqueta="Nombre">{trx.persona.nombre ?? '—'}</Dato>
            <Dato etiqueta="Documento">{documentoPersona(trx.persona)}</Dato>
            <Dato etiqueta="Documento verificado">{siNo(trx.persona.documentoVerificado)}</Dato>
            <Dato etiqueta="Declaró el origen de los fondos">{siNo(trx.persona.declaraOrigenFondos)}</Dato>
          </dl>
        </Seccion>
      )}

      {trx.reverso && (
        <Seccion titulo="Reverso">
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Dato etiqueta="Reversada por">{irA(trx.reverso.idTransaccion)}</Dato>
            <Dato etiqueta="Estado">
              <InsigniaEstado tono={tonoEstado(trx.reverso.estado)}>{trx.reverso.estado}</InsigniaEstado>
            </Dato>
            <Dato etiqueta="Fecha y hora">{formatearFechaHora(trx.reverso.fechaHoraSistema)}</Dato>
            <Dato etiqueta="Comprobante">{trx.reverso.numeroComprobante ?? '—'}</Dato>
            {trx.reverso.motivo && <Dato etiqueta="Motivo">{trx.reverso.motivo}</Dato>}
          </dl>
        </Seccion>
      )}

      {trx.aprobacion && (
        <Seccion titulo="Aprobación">
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Dato etiqueta="Solicitud">{verAprobacion(trx.aprobacion.idSolicitud)}</Dato>
            <Dato etiqueta="Estado">{trx.aprobacion.estado ?? '—'}</Dato>
            <Dato etiqueta="Solicitó">{trx.aprobacion.solicitante ?? '—'}</Dato>
            <Dato etiqueta="Resolvió">{trx.aprobacion.aprobador ?? '—'}</Dato>
          </dl>
        </Seccion>
      )}

      {trx.movimientosCuenta.length > 0 && (
        <Seccion titulo="Movimientos de cuenta">
          <Tabla
            etiqueta="Movimientos de cuenta"
            columnas={[{ texto: 'Cuenta' }, { texto: 'Rol' }, { texto: 'Tipo' }, { texto: 'Monto', derecha: true }]}
            filas={trx.movimientosCuenta.map((m) => ({
              clave: m.idMovimiento,
              celdas: [verCuenta(m.idCuenta), m.rolCuenta ?? '—', etiquetaMovimientoCuenta(m.tipoMovimiento), formatearDinero(m.monto)],
            }))}
          />
        </Seccion>
      )}

      {trx.movimientosCaja.length > 0 && (
        <Seccion titulo="Movimientos de caja">
          <Tabla
            etiqueta="Movimientos de caja"
            columnas={[{ texto: 'Jornada' }, { texto: 'Movimiento' }, { texto: 'Naturaleza' }, { texto: 'Monto', derecha: true }]}
            filas={trx.movimientosCaja.map((m) => ({
              clave: m.idMovimientoCaja,
              celdas: [m.idJornadaCaja, etiquetaMovimientoCaja(m.codigoTipoMovimiento), etiquetaNaturaleza(m.naturaleza), formatearDinero(m.monto)],
            }))}
          />
        </Seccion>
      )}

      {trx.comisiones.length > 0 && (
        <Seccion titulo="Comisiones">
          <Tabla
            etiqueta="Comisiones"
            columnas={[{ texto: 'Cobrado', derecha: true }, { texto: 'Impuesto' }, { texto: 'Cobro' }]}
            filas={trx.comisiones.map((c) => ({
              clave: c.idComision,
              celdas: [
                formatearDinero(c.montoAplicado),
                describirImpuesto(c.impuesto),
                c.exonerada ? `Exonerada${c.motivoExoneracion ? `: ${c.motivoExoneracion}` : ''}` : c.idTransaccionCobro != null ? irA(c.idTransaccionCobro) : '—',
              ],
            }))}
          />
        </Seccion>
      )}

      {trx.asientos.length > 0 && (
        <Seccion titulo="Asientos contables">
          <Tabla
            etiqueta="Asientos contables"
            columnas={[{ texto: 'Número' }, { texto: 'Fecha' }, { texto: 'Estado' }, { texto: 'Total', derecha: true }]}
            filas={trx.asientos.map((a) => ({
              clave: a.idAsientoContable,
              celdas: [verAsiento(a.idAsientoContable, a.numeroAsiento), formatearFecha(a.fechaAsiento), etiquetaEstadoAsiento(a.estado), formatearDinero(a.total)],
            }))}
          />
        </Seccion>
      )}
    </>
  )
}
