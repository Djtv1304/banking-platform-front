import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useId, type ReactNode } from 'react'

import { Button, InsigniaEstado } from '@/shared/ui'
import { etiquetaCodigoContable } from '@/features/contabilidad/lib/etiquetas'
import type { TransaccionDetalle } from '@/features/transacciones/api/transacciones.contract'
import {
  describirImpuesto,
  etiquetaCodigo,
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
  const t = useTranslate()
  const idioma = useLanguage()
  const siNo = (valor: boolean) => (valor ? t('Sí') : t('No'))
  const irA = (idTransaccion: number) => (
    <Button variant="link" className="h-auto p-0 text-base" onClick={() => onAbrir(idTransaccion)}>
      {t('Transacción')} {idTransaccion}
    </Button>
  )

  return (
    <>
      {trx.persona && (
        <Seccion titulo={t('Persona en ventanilla')}>
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Dato etiqueta={t('Rol')}>{etiquetaCodigo(trx.persona.rol, idioma)}</Dato>
            <Dato etiqueta={t('Nombre')}>{trx.persona.nombre ?? '—'}</Dato>
            <Dato etiqueta={t('Documento')}>{documentoPersona(trx.persona, idioma)}</Dato>
            <Dato etiqueta={t('Documento verificado')}>{siNo(trx.persona.documentoVerificado)}</Dato>
            <Dato etiqueta={t('Declaró el origen de los fondos')}>{siNo(trx.persona.declaraOrigenFondos)}</Dato>
          </dl>
        </Seccion>
      )}

      {trx.reverso && (
        <Seccion titulo={t('Reverso')}>
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Dato etiqueta={t('Reversada por')}>{irA(trx.reverso.idTransaccion)}</Dato>
            <Dato etiqueta={t('Estado')}>
              <InsigniaEstado tono={tonoEstado(trx.reverso.estado)}>{etiquetaCodigo(trx.reverso.estado, idioma)}</InsigniaEstado>
            </Dato>
            <Dato etiqueta={t('Fecha y hora')}>{formatearFechaHora(trx.reverso.fechaHoraSistema, idioma)}</Dato>
            <Dato etiqueta={t('Comprobante')}>{trx.reverso.numeroComprobante ?? '—'}</Dato>
            {trx.reverso.fechaValor && <Dato etiqueta={t('Fecha valor')}>{formatearFecha(trx.reverso.fechaValor, idioma)}</Dato>}
            {trx.reverso.motivo && <Dato etiqueta={t('Motivo')}>{trx.reverso.motivo}</Dato>}
          </dl>
        </Seccion>
      )}

      {trx.aprobacion && (
        <Seccion titulo={t('Aprobación')}>
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Dato etiqueta={t('Solicitud')}>{verAprobacion(trx.aprobacion.idSolicitud)}</Dato>
            <Dato etiqueta={t('Estado')}>{etiquetaCodigo(trx.aprobacion.estado, idioma)}</Dato>
            <Dato etiqueta={t('Solicitó')}>{trx.aprobacion.solicitante ?? '—'}</Dato>
            <Dato etiqueta={t('Resolvió')}>{trx.aprobacion.aprobador ?? '—'}</Dato>
          </dl>
        </Seccion>
      )}

      {trx.movimientosCuenta.length > 0 && (
        <Seccion titulo={t('Movimientos de cuenta')}>
          <Tabla
            etiqueta={t('Movimientos de cuenta')}
            columnas={[{ texto: t('Cuenta') }, { texto: t('Rol') }, { texto: t('Tipo') }, { texto: t('Monto'), derecha: true }]}
            filas={trx.movimientosCuenta.map((m) => ({
              clave: m.idMovimiento,
              celdas: [verCuenta(m.idCuenta), etiquetaCodigo(m.rolCuenta, idioma), etiquetaMovimientoCuenta(m.tipoMovimiento, idioma), formatearDinero(m.monto, idioma)],
            }))}
          />
        </Seccion>
      )}

      {trx.movimientosCaja.length > 0 && (
        <Seccion titulo={t('Movimientos de caja')}>
          <Tabla
            etiqueta={t('Movimientos de caja')}
            columnas={[{ texto: t('Jornada') }, { texto: t('Movimiento') }, { texto: t('Naturaleza') }, { texto: t('Monto'), derecha: true }]}
            filas={trx.movimientosCaja.map((m) => ({
              clave: m.idMovimientoCaja,
              celdas: [m.idJornadaCaja, etiquetaMovimientoCaja(m.codigoTipoMovimiento, idioma), etiquetaNaturaleza(m.naturaleza, idioma), formatearDinero(m.monto, idioma)],
            }))}
          />
        </Seccion>
      )}

      {trx.comisiones.length > 0 && (
        <Seccion titulo={t('Comisiones')}>
          <Tabla
            etiqueta={t('Comisiones')}
            columnas={[{ texto: t('Cobrado'), derecha: true }, { texto: t('Impuesto') }, { texto: t('Cobro') }]}
            filas={trx.comisiones.map((c) => ({
              clave: c.idComision,
              celdas: [
                formatearDinero(c.montoAplicado, idioma),
                describirImpuesto(c.impuesto, idioma),
                c.exonerada ? `${t('Exonerada')}${c.motivoExoneracion ? `: ${c.motivoExoneracion}` : ''}` : c.idTransaccionCobro != null ? irA(c.idTransaccionCobro) : '—',
              ],
            }))}
          />
        </Seccion>
      )}

      {trx.asientos.length > 0 && (
        <Seccion titulo={t('Asientos contables')}>
          <Tabla
            etiqueta={t('Asientos contables')}
            columnas={[{ texto: t('Número') }, { texto: t('Fecha') }, { texto: t('Estado') }, { texto: t('Total'), derecha: true }]}
            filas={trx.asientos.map((a) => ({
              clave: a.idAsientoContable,
              celdas: [verAsiento(a.idAsientoContable, a.numeroAsiento), formatearFecha(a.fechaAsiento, idioma), a.estado.trim() ? etiquetaCodigoContable(a.estado, idioma) : '—', formatearDinero(a.total, idioma)],
            }))}
          />
        </Seccion>
      )}
    </>
  )
}
