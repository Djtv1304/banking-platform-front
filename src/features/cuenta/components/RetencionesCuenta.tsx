import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'

import { centavosDeTexto } from '@/shared/lib/monto'
import { Button, Input, Label, MontoInput } from '@/shared/ui'
import { toApiError } from '@/shared/api'
import {
  consultarRetenciones, RETENCIONES_TIPO, solicitarLiberacion, solicitarRetencion, type TipoRetencion,
} from '@/features/cuenta/api/retenciones.api'
import { Aviso, Cargando } from '@/features/cuenta/components/Aviso'
import { PagoJudicialRetencion } from '@/features/cuenta/components/PagoJudicialRetencion'
import { EvidenciaJudicial } from '@/features/cuenta/components/EvidenciaJudicial'
import { admitePagoJudicial, centavosJudiciales, huellaEvidenciaJudicial, solicitudJudicialPorRevisar } from '@/features/cuenta/lib/pago-judicial'
import type { Cuenta } from '@/features/cuenta/api/cuentas.contract'
import type { ArchivoCliente } from '@/features/clientes/api/archivos'

type Modo = { tipo: 'alta' } | { tipo: 'liberar'; id: number; judicial: boolean } | { tipo: 'pagar'; id: number; remanente: string }
const moneda = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })
const dinero = (importe: string) => moneda.format(Number(importe))

interface Props {
  idCuenta: number
  idCliente: number
  estadoCuenta: Cuenta['estado']
  puedeGestionarRetencion: boolean
  cumplimiento: boolean
  permisos?: readonly string[]
}

export function RetencionesCuenta({ idCuenta, idCliente, estadoCuenta, puedeGestionarRetencion, cumplimiento, permisos }: Props) {
  const cache = useQueryClient()
  const puedeLeerEvidencia = permisos?.includes('cli-archivo-ver') ?? false
  const [montoAlta, setMontoAlta] = useState('')
  const [errorMonto, setErrorMonto] = useState(false)
  const [tipoAlta, setTipoAlta] = useState<TipoRetencion>('OrdenJudicial')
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
    void cache.invalidateQueries({ queryKey: ['aprobaciones'] })
    setAceptada(idSolicitud)
    setModo(null)
  }

  function abrir(siguiente: Modo | null) {
    enviar.reset()
    setAceptada(null)
    setEvidencia(null)
    setTipoAlta('OrdenJudicial')
    setMontoAlta('')
    setErrorMonto(false)
    setModo(siguiente)
  }

  function solicitar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviar.isPending || porRevisar || (modo?.tipo === 'liberar' && modo.judicial && !evidencia)) return
    const formulario = new FormData(evento.currentTarget)
    if (modo?.tipo === 'alta') {
      const centavos = centavosDeTexto(montoAlta)
      if (centavos === null || centavos < 1) {
        setErrorMonto(true)
        return
      }
      formulario.set('monto', (centavos / 100).toFixed(2))
    }
    enviar.mutate(formulario)
  }

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-heading">Retenciones</h2>
        {estadoCuenta === 'ACTIVA' && puedeGestionarRetencion && !modo && <Button onClick={() => abrir({ tipo: 'alta' })}>Solicitar retención</Button>}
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
                <select id="ret-tipo" name="tipo" value={tipoAlta} onChange={e => setTipoAlta(e.target.value as TipoRetencion)} className="w-full rounded-md border border-border bg-background p-2">
                  {Object.entries(RETENCIONES_TIPO).map(([codigo, nombre]) => <option key={codigo} value={codigo}>{nombre}</option>)}
                </select>
              </div>
              <div><Label htmlFor="ret-monto">Monto (USD)</Label><MontoInput id="ret-monto" value={montoAlta} required aria-invalid={errorMonto}
                onChange={monto => { setMontoAlta(monto); setErrorMonto(false) }} />
                {errorMonto && <p role="alert" className="text-sm text-destructive">Ingresa un monto mayor que cero con hasta dos decimales.</p>}</div>
              <div><Label htmlFor="ret-documento">Documento de referencia</Label><Input id="ret-documento" name="documento" maxLength={60} required /></div>
              <div><Label htmlFor="ret-fecha">Fecha fin (opcional)</Label><Input id="ret-fecha" name="fecha" type="date" />{tipoAlta === 'OrdenJudicial' && <p className="text-sm text-muted-foreground">Último día contable admisible para pagar. El levantamiento requiere su propia orden.</p>}</div>
            </div>
          )}
          {modo.tipo === 'liberar' && modo.judicial && <EvidenciaJudicial
            idCliente={idCliente} clase="LEVANTAMIENTO_JUDICIAL" seleccion={evidencia} elegir={setEvidencia} />}
          <div><Label htmlFor="ret-motivo">Motivo</Label><Input id="ret-motivo" name="motivo" maxLength={250} required /></div>
          {enviar.isError && <Aviso tono="error">{toApiError(enviar.error).message}</Aviso>}
          {porRevisar && <Link className="underline" to="/aprobaciones">Consultar solicitudes antes de reintentar</Link>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={enviar.isPending || porRevisar || (modo.tipo === 'liberar' && modo.judicial && !evidencia)}>Enviar a aprobación</Button>
            <Button type="button" variant="outline" disabled={enviar.isPending} onClick={() => abrir(null)}>Cancelar</Button>
          </div>
        </form>
      )}
      {lista.isPending && <Cargando texto="Consultando retenciones…" />}
      {lista.isError && <Aviso tono="error">{toApiError(lista.error).message}</Aviso>}
      {lista.data?.length === 0 && <Aviso>Esta cuenta no tiene retenciones registradas.</Aviso>}
      {lista.data?.map(ret => {
        const judicial = ret.tipoRetencion === 'OrdenJudicial'
        const gestionable = !modo && ret.estado === 'Activa' && ret.origen === 'Manual'
        const cuentaAdmitePago = estadoCuenta === 'ACTIVA'
          || (estadoCuenta === 'BLOQUEADA' && centavosJudiciales(ret.montoSolicitado) > centavosJudiciales(ret.monto))
        const puedePagar = cuentaAdmitePago && admitePagoJudicial(ret, permisos, cumplimiento)
        return (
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
            {ret.idSolicitud !== null && <Link className="inline-block py-1 text-sm underline" to={'/aprobaciones/' + ret.idSolicitud}>Solicitud de retención #{ret.idSolicitud}</Link>}
            {gestionable && judicial && !puedeLeerEvidencia && (puedeGestionarRetencion || puedePagar) &&
              <p className="text-sm text-muted-foreground">Necesitas acceso a los archivos del titular para solicitar un pago o levantamiento judicial.</p>}
            {ret.motivoLiberacion && <p>{ret.motivoLiberacion}</p>}
            {gestionable && (!judicial || puedeLeerEvidencia) && (puedeGestionarRetencion || puedePagar) && (
              <div className="flex flex-wrap gap-2">
                {puedeGestionarRetencion && <Button variant="outline" onClick={() => abrir({ tipo: 'liberar', id: ret.idRetencion, judicial })}>Solicitar liberación</Button>}
                {puedePagar && (
                  <Button variant="outline" onClick={() => abrir({ tipo: 'pagar', id: ret.idRetencion, remanente: ret.remanente })}>Solicitar pago judicial</Button>
                )}
              </div>
            )}
          </article>
        )
      })}
    </section>
  )
}
