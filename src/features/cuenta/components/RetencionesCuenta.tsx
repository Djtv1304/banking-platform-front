import { useState, type FormEvent } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import { Button, Input, Label } from '@/shared/ui'
import { toApiError } from '@/shared/api'
import {
  consultarRetenciones, RETENCIONES_TIPO, solicitarLiberacion, solicitarRetencion, type TipoRetencion,
} from '@/features/cuenta/api/retenciones.api'
import { Aviso, Cargando } from '@/features/cuenta/components/Aviso'
import { PagoJudicialRetencion } from '@/features/cuenta/components/PagoJudicialRetencion'
import { EvidenciaJudicial } from '@/features/cuenta/components/EvidenciaJudicial'
import { admitePagoJudicial, huellaEvidenciaJudicial, solicitudJudicialPorRevisar } from '@/features/cuenta/lib/pago-judicial'
import type { ArchivoCliente } from '@/features/clientes/api/archivos'

type Modo = { tipo: 'alta' } | { tipo: 'liberar'; id: number; judicial: boolean } | { tipo: 'pagar'; id: number; remanente: string }
const moneda = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })
const dinero = (importe: string) => moneda.format(Number(importe))

interface Props {
  idCuenta: number
  idCliente: number
  activa: boolean
  cumplimiento: boolean
  permisos?: readonly string[]
}

export function RetencionesCuenta({ idCuenta, idCliente, activa, cumplimiento, permisos }: Props) {
  const [modo, setModo] = useState<Modo | null>(null)
  const [aceptada, setAceptada] = useState<number | null>(null)
  const [evidencia, setEvidencia] = useState<ArchivoCliente | null>(null)
  const lista = useQuery({
    queryKey: ['cuentas', 'retenciones', idCuenta],
    queryFn: () => consultarRetenciones(idCuenta),
  })
  const enviar = useMutation({
    mutationFn: async (form: FormData) => {
      const motivo = String(form.get('motivo') ?? '').trim()
      if (modo?.tipo === 'liberar') {
        const huella = modo.judicial && evidencia ? await huellaEvidenciaJudicial(idCliente, evidencia) : undefined
        return solicitarLiberacion(idCuenta, modo.id, motivo, huella)
      }
      return solicitarRetencion(idCuenta, {
        tipoRetencion: form.get('tipo') as TipoRetencion,
        monto: String(form.get('monto') ?? ''),
        motivo,
        documentoReferencia: String(form.get('documento') ?? '').trim(),
        fechaFin: String(form.get('fecha') ?? '') || null,
      })
    },
    onSuccess: ({ idSolicitud }) => aceptar(idSolicitud),
  })
  const porRevisar = enviar.isError && solicitudJudicialPorRevisar(enviar.error)

  function aceptar(idSolicitud: number) {
    setAceptada(idSolicitud)
    setModo(null)
  }

  function abrir(siguiente: Modo | null) {
    enviar.reset()
    setAceptada(null)
    setEvidencia(null)
    setModo(siguiente)
  }

  function solicitar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviar.isPending || porRevisar || (modo?.tipo === 'liberar' && modo.judicial && !evidencia)) return
    enviar.mutate(new FormData(evento.currentTarget))
  }

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-heading">Retenciones</h2>
        {activa && !modo && <Button onClick={() => abrir({ tipo: 'alta' })}>Solicitar retención</Button>}
      </div>
      {aceptada !== null && <p role="status"><Link className="underline" to={`/aprobaciones/${aceptada}`}>Solicitud #{aceptada}</Link> enviada a aprobación.</p>}
      {modo?.tipo === 'pagar' && (
        <PagoJudicialRetencion
          key={modo.id}
          idCuenta={idCuenta}
          idCliente={idCliente}
          idRetencion={modo.id}
          monto={dinero(modo.remanente)}
          remanente={modo.remanente}
          onAceptada={aceptar}
          onCancelar={() => abrir(null)}
        />
      )}
      {modo && modo.tipo !== 'pagar' && (
        <form key={modo.tipo === 'alta' ? 'alta' : modo.id} className="space-y-4" onSubmit={solicitar}>
          <h3 className="font-semibold">{modo.tipo === 'alta' ? 'Nueva retención' : 'Liberar retención'}</h3>
          {modo.tipo === 'alta' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="ret-tipo">Tipo</Label>
                <select id="ret-tipo" name="tipo" className="w-full rounded-md border border-border bg-background p-2">
                  {Object.entries(RETENCIONES_TIPO).map(([codigo, nombre]) => <option key={codigo} value={codigo}>{nombre}</option>)}
                </select>
              </div>
              <div><Label htmlFor="ret-monto">Monto (USD)</Label><Input id="ret-monto" name="monto" type="number" step="0.01" min="0.01" required /></div>
              <div><Label htmlFor="ret-documento">Documento de referencia</Label><Input id="ret-documento" name="documento" maxLength={60} required /></div>
              <div><Label htmlFor="ret-fecha">Fecha fin (opcional)</Label><Input id="ret-fecha" name="fecha" type="date" /></div>
            </div>
          )}
          {modo.tipo === 'liberar' && modo.judicial && <EvidenciaJudicial
            idCliente={idCliente} clase="LEVANTAMIENTO_JUDICIAL" seleccion={evidencia} elegir={setEvidencia} />}
          <div><Label htmlFor="ret-motivo">Motivo</Label><Input id="ret-motivo" name="motivo" maxLength={250} required /></div>
          {enviar.isError && <Aviso tono="error">{toApiError(enviar.error).message}</Aviso>}
          {porRevisar && <Link className="underline" to="/aprobaciones">Consultar solicitudes antes de reintentar</Link>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={enviar.isPending || porRevisar || (modo.tipo === 'liberar' && modo.judicial && !evidencia)}>Enviar a aprobación</Button>
            <Button type="button" variant="outline" onClick={() => abrir(null)}>Cancelar</Button>
          </div>
        </form>
      )}
      {lista.isPending && <Cargando texto="Consultando retenciones…" />}
      {lista.isError && <Aviso tono="error">{toApiError(lista.error).message}</Aviso>}
      {lista.data?.length === 0 && <Aviso>Esta cuenta no tiene retenciones registradas.</Aviso>}
      {lista.data?.map(ret => (
        <article key={ret.idRetencion} className="space-y-2 rounded-lg border border-border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>{RETENCIONES_TIPO[ret.tipoRetencion]} · {dinero(ret.monto)}</strong>
            <span>{ret.estado}</span>
          </div>
          <p>{ret.motivo} · {ret.documentoReferencia}</p>
          {ret.tipoRetencion === 'OrdenJudicial' && <p className="text-sm text-muted-foreground">
            Orden original: {dinero(ret.montoSolicitado)} · Pagado: {dinero(ret.montoPagado)} · Remanente retenido: {dinero(ret.remanente)} · Pendiente de la orden: {dinero(ret.pendienteOrden)}
          </p>}
          <p className="text-sm text-muted-foreground">{ret.fechaInicio}{ret.fechaFin ? ` a ${ret.fechaFin}` : ''}{ret.origen === 'Modulo' ? ' · Gestionada por el módulo de origen' : ''}</p>
          {ret.motivoLiberacion && <p>{ret.motivoLiberacion}</p>}
          {!modo && ret.estado === 'Activa' && ret.origen === 'Manual' && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => abrir({ tipo: 'liberar', id: ret.idRetencion, judicial: ret.tipoRetencion === 'OrdenJudicial' })}>Solicitar liberación</Button>
              {admitePagoJudicial(ret, permisos, cumplimiento) && (
                <Button variant="outline" onClick={() => abrir({ tipo: 'pagar', id: ret.idRetencion, remanente: ret.remanente })}>Solicitar pago judicial</Button>
              )}
            </div>
          )}
        </article>
      ))}
    </section>
  )
}
