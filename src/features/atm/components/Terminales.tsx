import { useAtmText, localError } from '@/features/atm/lib/use-atm-text'
import { useState } from 'react'

import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, DialogoConfirmacion } from '@/shared/ui'
import { mensajeErrorAtm } from '@/features/atm/api/atm.api'
import { ESTADOS_TERMINAL, ETIQUETA_ESTADO_TERMINAL, MOTIVO_ESTADO_MAX, type Terminal } from '@/features/atm/api/atm.contract'
import { ConfigurarGaveta } from '@/features/atm/components/ConfigurarGaveta'
import { FormularioTerminal } from '@/features/atm/components/FormularioTerminal'
import { SolicitarEfectivo } from '@/features/atm/components/SolicitarEfectivo'
import { useCambiarEstado, useGavetas, useHistorialEstados, useSolicitudesEfectivo, useTerminales } from '@/features/atm/hooks/useAtm'
import { piezasEnDescargaPendiente } from '@/features/atm/lib/formularios'

function Historial({ idATM }: { idATM: number }) {
  const { t, label, locale } = useAtmText()
  const historial = useHistorialEstados(idATM)
  if (historial.isPending) return <Cargando texto={t('Cargando el historial…')} />
  if (historial.isError) return <Aviso tono="error">{localError(historial.error, t('consultar el historial'), mensajeErrorAtm, t)}</Aviso>
  if (historial.data.length === 0) return <Aviso>{t('Este ATM todavía no tiene cambios de estado registrados.')}</Aviso>
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">{t('Historial de estados del ATM')}</caption>
      <thead>
        <tr className="text-left text-muted-foreground">
          <th className="py-1 pr-3">{t('Fecha')}</th>
          <th className="py-1 pr-3">{t('Cambio')}</th>
          <th className="py-1 pr-3">{t('Hecho por')}</th>
          <th className="py-1">{t('Motivo')}</th>
        </tr>
      </thead>
      <tbody>
        {historial.data.map((h, i) => (
          <tr key={`${h.fechaHoraUtc ?? ''}-${i}`} className="border-t border-border">
            <td className="py-1 pr-3">{h.fechaHoraUtc ? new Date(h.fechaHoraUtc.endsWith('Z') ? h.fechaHoraUtc : `${h.fechaHoraUtc}Z`).toLocaleString(locale) : '—'}</td>
            <td className="py-1 pr-3">{h.anterior ? label(ETIQUETA_ESTADO_TERMINAL[h.anterior]) : '—'} → {label(ETIQUETA_ESTADO_TERMINAL[h.nuevo])}</td>
            <td className="py-1 pr-3">{h.nombreUsuario ?? (h.usuarioId ? `#${h.usuarioId}` : '—')}</td>
            <td className="py-1">{h.motivo ?? '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Gavetas({ terminal, puedeSolicitar, administrar }: { terminal: Terminal; puedeSolicitar: boolean; administrar: boolean }) {
  const { t, formatearMonto } = useAtmText()
  const gavetas = useGavetas(terminal.idATM)
  const pendientes = useSolicitudesEfectivo({ idATM: String(terminal.idATM), estado: 'Pendiente' }, true)
  const enDescarga = piezasEnDescargaPendiente(pendientes.data ?? [])
  if (gavetas.isPending) return <Cargando texto={t('Cargando las gavetas…')} />
  if (gavetas.isError) return <Aviso tono="error">{localError(gavetas.error, t('consultar las gavetas'), mensajeErrorAtm, t)}</Aviso>
  return (
    <div className="flex flex-col gap-4">
      {gavetas.data.length === 0 ? (
        <Aviso>{t('Este ATM todavía no tiene gavetas configuradas.')}</Aviso>
      ) : (
    <table className="w-full text-sm">
      <caption className="sr-only">{t('Gavetas del ATM')}</caption>
      <thead>
        <tr className="text-left text-muted-foreground">
          <th className="py-1 pr-3">{t('Gaveta')}</th>
          <th className="py-1 pr-3">{t('Denominación')}</th>
          <th className="py-1 pr-3">{t('Piezas')}</th>
          <th className="py-1 pr-3">{t('Capacidad')}</th>
          <th className="py-1 pr-3">{t('Monto')}</th>
          <th className="py-1">{t('Alerta')}</th>
        </tr>
      </thead>
      <tbody>
        {gavetas.data.map((g) => (
          <tr key={g.idGaveta} className="border-t border-border">
            <td className="py-1 pr-3">{g.numeroGaveta}{g.estado === 'I' ? t(' (inactiva)') : ''}</td>
            <td className="py-1 pr-3">{formatearMonto(g.valor)}</td>
            <td className="py-1 pr-3 tabular-nums">{g.cantidadActual}</td>
            <td className="py-1 pr-3 tabular-nums">{g.capacidad}</td>
            <td className="py-1 pr-3 tabular-nums">
              {formatearMonto(g.monto)}
              {enDescarga.has(g.numeroGaveta) && <span className="block text-xs font-semibold text-amber-300">{t('Descarga pendiente de confirmación:')} {formatearMonto((g.valor ?? 0) * (enDescarga.get(g.numeroGaveta) ?? 0))}</span>}
            </td>
            <td className="py-1">{g.efectivoBajo && (terminal.estado === 'A' || terminal.estado === 'M') ? <span className="font-semibold text-destructive">{t('Efectivo bajo (mínimo {cantidad} piezas)', { cantidad: g.minimoPiezas ?? '—' })}</span> : t('Sin alerta')}</td>
          </tr>
        ))}
      </tbody>
    </table>
      )}
      {administrar && <ConfigurarGaveta idATM={terminal.idATM} gavetas={gavetas.data} />}
      {puedeSolicitar && gavetas.data.some((g) => g.estado === 'A') && <SolicitarEfectivo terminal={terminal} gavetas={gavetas.data} enDescarga={enDescarga} />}
    </div>
  )
}

function Fila({ terminal, puedeCambiar, administrar }: { terminal: Terminal; puedeCambiar: boolean; administrar: boolean }) {
  const { t, label } = useAtmText()
  const [abierta, setAbierta] = useState(false)
  const [editando, setEditando] = useState(false)
  const [nuevoEstado, setNuevoEstado] = useState<string | null>(null)
  const cambio = useCambiarEstado()
  return (
    <li className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-heading">{terminal.codigoATM}</p>
          <p className="text-sm text-muted-foreground">{terminal.ubicacion ?? t('Sin ubicación')} {t('· Agencia')} {terminal.idAgencia ?? '—'}</p>
        </div>
        <div className="flex items-center gap-2">
          {puedeCambiar ? (
            <select
              aria-label={t('Estado del ATM {codigo}', { codigo: terminal.codigoATM })}
              value={terminal.estado}
              disabled={cambio.isPending || terminal.estado === 'R'}
              onChange={(e) => e.target.value !== terminal.estado && setNuevoEstado(e.target.value)}
              className="h-10 rounded-xl border border-border bg-field px-3 text-sm"
            >
              {ESTADOS_TERMINAL.map((e) => (
                <option key={e} value={e}>{label(ETIQUETA_ESTADO_TERMINAL[e])}</option>
              ))}
            </select>
          ) : (
            <span className="text-sm">{label(ETIQUETA_ESTADO_TERMINAL[terminal.estado])}</span>
          )}
          {administrar && (
            <Button variant="outline" size="sm" aria-expanded={editando} onClick={() => setEditando((v) => !v)}>
              {t('Editar')}
            </Button>
          )}
          <Button variant="outline" size="sm" aria-expanded={abierta} onClick={() => setAbierta((v) => !v)}>
            {abierta ? t('Ocultar gavetas') : t('Ver gavetas')}
          </Button>
        </div>
      </div>
      {cambio.isError && <Aviso tono="error" className="mt-3">{localError(toApiError(cambio.error), t('cambiar el estado del ATM'), mensajeErrorAtm, t)}</Aviso>}
      {editando && <div className="mt-3"><FormularioTerminal terminal={terminal} onListo={() => setEditando(false)} /></div>}
      <DialogoConfirmacion
        abierto={nuevoEstado !== null}
        onAbiertoChange={(a) => !a && setNuevoEstado(null)}
        titulo={t('Cambiar el estado de {codigo}', { codigo: terminal.codigoATM })}
        descripcion={t('El ATM pasará a «{estado}». Un ATM fuera de servicio deja de atender a los clientes.', { estado: label(ETIQUETA_ESTADO_TERMINAL[nuevoEstado as keyof typeof ETIQUETA_ESTADO_TERMINAL] ?? '') })}
        textoConfirmar={t('Cambiar estado')}
        destructiva={nuevoEstado !== 'A'}
        procesando={cambio.isPending}
        motivo={{ obligatorio: true, minimo: 5, maximo: MOTIVO_ESTADO_MAX }}
        onConfirmar={(motivo) => cambio.mutate({ id: terminal.idATM, estado: nuevoEstado as string, motivo }, { onSettled: () => setNuevoEstado(null) })}
      />
      {abierta && <div className="mt-3"><Gavetas terminal={terminal} puedeSolicitar={puedeCambiar && terminal.estado !== 'R'} administrar={administrar} /></div>}
      {abierta && (
        <div className="mt-3">
          <h3 className="mb-1 text-sm font-semibold text-heading">{t('Historial de estados')}</h3>
          <Historial idATM={terminal.idATM} />
        </div>
      )}
    </li>
  )
}

export function Terminales({ puedeCambiar, administrar }: { puedeCambiar: boolean; administrar: boolean }) {
  const { t } = useAtmText()
  const [creando, setCreando] = useState(false)
  const terminales = useTerminales({ pageSize: '50' }, true)
  if (terminales.isPending) return <Cargando texto={t('Cargando los ATM…')} />
  if (terminales.isError && !terminales.data) return <Aviso tono="error">{localError(terminales.error, t('consultar los ATM'), mensajeErrorAtm, t)}</Aviso>
  return (
    <div className="flex flex-col gap-3">
      {administrar && (
        <Button className="w-fit" aria-expanded={creando} onClick={() => setCreando((v) => !v)}>
          {t('Nuevo ATM')}
        </Button>
      )}
      {creando && <FormularioTerminal onListo={() => setCreando(false)} />}
      {terminales.data.items.length === 0 ? (
        <Aviso>{t('Todavía no hay ATM registrados.')}</Aviso>
      ) : (
        <ul className="flex flex-col gap-3">
          {terminales.data.items.map((t) => (
            <Fila key={t.idATM} terminal={t} puedeCambiar={puedeCambiar} administrar={administrar} />
          ))}
        </ul>
      )}
    </div>
  )
}
