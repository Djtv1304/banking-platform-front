import { formatCurrency } from '@/shared/i18n/formats'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'

import { centavosDeTexto } from '@/shared/lib/monto'
import { Button, ErrorApi, Input, Label, MontoInput } from '@/shared/ui'
import { toApiError } from '@/shared/api'
import {
  consultarRetenciones, consultarTiposRetencion, RETENCIONES_TIPO, solicitarLiberacion, solicitarRetencion, type TipoRetencion,
} from '@/features/cuenta/api/retenciones.api'
import { Aviso, Cargando } from '@/features/cuenta/components/Aviso'
import { PagoJudicialRetencion } from '@/features/cuenta/components/PagoJudicialRetencion'
import { EvidenciaJudicial } from '@/features/cuenta/components/EvidenciaJudicial'
import { admitePagoJudicial, centavosJudiciales, huellaEvidenciaJudicial, solicitudJudicialPorRevisar } from '@/features/cuenta/lib/pago-judicial'
import type { Cuenta } from '@/features/cuenta/api/cuentas.contract'
import type { ArchivoCliente } from '@/features/clientes/api/archivos'

type Modo = { tipo: 'alta' } | { tipo: 'liberar'; id: number; judicial: boolean } | { tipo: 'pagar'; id: number; remanente: string }

interface Props {
  idCuenta: number
  idCliente: number
  estadoCuenta: Cuenta['estado']
  puedeGestionarRetencion: boolean
  cumplimiento: boolean
  permisos?: readonly string[]
}

export function RetencionesCuenta({ idCuenta, idCliente, estadoCuenta, puedeGestionarRetencion, cumplimiento, permisos }: Props) {
  const t = useTranslate()
  const language = useLanguage()
  const dinero = (importe: string) => formatCurrency(language, Number(importe), "USD")
  const cache = useQueryClient()
  const puedeLeerEvidencia = permisos?.includes('cli-archivo-ver') ?? false
  const [montoAlta, setMontoAlta] = useState('')
  const [errorMonto, setErrorMonto] = useState(false)
  const [tipoAlta, setTipoAlta] = useState<TipoRetencion | ''>('')
  const [modo, setModo] = useState<Modo | null>(null)
  const [aceptada, setAceptada] = useState<number | null>(null)
  const [evidencia, setEvidencia] = useState<ArchivoCliente | null>(null)
  const lista = useQuery({
    queryKey: ['cuentas', 'retenciones', idCuenta],
    queryFn: () => consultarRetenciones(idCuenta),
  })
  const tipos = useQuery({
    queryKey: ['catalogos', 'tipos-retencion'],
    queryFn: consultarTiposRetencion,
    enabled: modo?.tipo === 'alta',
  })
  const tipoElegido = tipos.data?.find(({ codigo }) => codigo === tipoAlta)?.codigo
  const hayTipos = Boolean(tipos.data?.length)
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
    setTipoAlta('')
    setMontoAlta('')
    setErrorMonto(false)
    setModo(siguiente)
  }

  function solicitar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviar.isPending || porRevisar || (modo?.tipo === 'liberar' && modo.judicial && !evidencia)) return
    const formulario = new FormData(evento.currentTarget)
    if (modo?.tipo === 'alta') {
      if (!tipoElegido || tipos.isFetching || tipos.isError) return
      const centavos = centavosDeTexto(montoAlta)
      if (centavos === null || centavos < 1) {
        setErrorMonto(true)
        return
      }
      formulario.set('monto', (centavos / 100).toFixed(2))
      formulario.set('tipo', tipoElegido)
    }
    enviar.mutate(formulario)
  }

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-heading">{t("Retenciones")}</h2>
        {estadoCuenta === 'ACTIVA' && puedeGestionarRetencion && !modo && <Button onClick={() => abrir({ tipo: 'alta' })}>{t("Solicitar retención")}</Button>}
      </div>
      {aceptada !== null && <p role="status"><Link className="underline" to={`/aprobaciones/${aceptada}`}>{t("Solicitud #")}{aceptada}</Link> {t("enviada a aprobación.")}</p>}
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
          <h3 className="font-semibold">{modo.tipo === 'alta' ? t("Nueva retención") : t("Liberar retención")}</h3>
          {modo.tipo === 'alta' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="ret-tipo">{t("Tipo")}</Label>
                <select id="ret-tipo" name="tipo" value={tipoElegido ?? ''} required disabled={!hayTipos || tipos.isFetching || tipos.isError} onChange={e => setTipoAlta(e.target.value as TipoRetencion)} className="w-full rounded-md border border-border bg-background p-2">
                  <option value="">{t("Selecciona un tipo de retención")}</option>
                  {tipos.data?.map(({ codigo }) => <option key={codigo} value={codigo}>{t(RETENCIONES_TIPO[codigo])}</option>)}
                </select>
                {tipos.isFetching && <Cargando texto={t("Consultando tipos de retención…")} />}
                {tipos.isError && <ErrorApi error={tipos.error} />}
                {tipos.isSuccess && !hayTipos && <Aviso>{t("No hay tipos de retención vigentes.")}</Aviso>}
              </div>
              <div><Label htmlFor="ret-monto">{t("Monto (USD)")}</Label><MontoInput id="ret-monto" value={montoAlta} required aria-invalid={errorMonto}
                onChange={monto => { setMontoAlta(monto); setErrorMonto(false) }} />
                {errorMonto && <p role="alert" className="text-sm text-destructive">{t("Ingresa un monto mayor que cero con hasta dos decimales.")}</p>}</div>
              <div><Label htmlFor="ret-documento">{t("Documento de referencia")}</Label><Input id="ret-documento" name="documento" maxLength={60} required /></div>
              <div><Label htmlFor="ret-fecha">{t("Fecha fin (opcional)")}</Label><Input id="ret-fecha" name="fecha" type="date" />{tipoElegido === 'OrdenJudicial' && <p className="text-sm text-muted-foreground">{t("Último día contable admisible para pagar. El levantamiento requiere su propia orden.")}</p>}</div>
            </div>
          )}
          {modo.tipo === 'liberar' && modo.judicial && <EvidenciaJudicial
            idCliente={idCliente} clase="LEVANTAMIENTO_JUDICIAL" seleccion={evidencia} elegir={setEvidencia} />}
          <div><Label htmlFor="ret-motivo">{t("Motivo")}</Label><Input id="ret-motivo" name="motivo" maxLength={250} required /></div>
          {enviar.isError && <ErrorApi error={enviar.error} />}
          {porRevisar && <Link className="underline" to="/aprobaciones">{t("Consultar solicitudes antes de reintentar")}</Link>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={enviar.isPending || porRevisar || (modo.tipo === 'alta' && (!tipoElegido || tipos.isFetching || tipos.isError)) || (modo.tipo === 'liberar' && modo.judicial && !evidencia)}>{t("Enviar a aprobación")}</Button>
            <Button type="button" variant="outline" disabled={enviar.isPending} onClick={() => abrir(null)}>{t("Cancelar")}</Button>
          </div>
        </form>
      )}
      {lista.isPending && <Cargando texto={t("Consultando retenciones…")} />}
      {lista.isError && <Aviso tono="error">{toApiError(lista.error).message}</Aviso>}
      {lista.data?.length === 0 && <Aviso>{t("Esta cuenta no tiene retenciones registradas.")}</Aviso>}
      {lista.data?.map(ret => {
        const judicial = ret.tipoRetencion === 'OrdenJudicial'
        const gestionable = !modo && ret.estado === 'Activa' && ret.origen === 'Manual'
        const cuentaAdmitePago = estadoCuenta === 'ACTIVA'
          || (estadoCuenta === 'BLOQUEADA' && centavosJudiciales(ret.montoSolicitado) > centavosJudiciales(ret.monto))
        const puedePagar = cuentaAdmitePago && admitePagoJudicial(ret, permisos, cumplimiento)
        return (
          <article key={ret.idRetencion} className="space-y-2 rounded-lg border border-border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{t(RETENCIONES_TIPO[ret.tipoRetencion])} · {dinero(ret.monto)}</strong>
              <span>{t(ret.estado)}</span>
            </div>
            <p>{ret.motivo} · {ret.documentoReferencia}</p>
            {ret.tipoRetencion === 'OrdenJudicial' && <p className="text-sm text-muted-foreground">
              {t("Orden original:")} {dinero(ret.montoSolicitado)} {t("· Pagado:")} {dinero(ret.montoPagado)} {t("· Remanente retenido:")} {dinero(ret.remanente)} {t("· Pendiente de la orden:")} {dinero(ret.pendienteOrden)}
            </p>}
            <p className="text-sm text-muted-foreground">{ret.fechaInicio}{ret.fechaFin ? ` ${t("a")} ${ret.fechaFin}` : ''}{ret.origen === 'Modulo' ? t(" · Gestionada por el módulo de origen") : ''}</p>
            {ret.idSolicitud !== null && <Link className="inline-block py-1 text-sm underline" to={'/aprobaciones/' + ret.idSolicitud}>{t("Solicitud de retención #")}{ret.idSolicitud}</Link>}
            {gestionable && judicial && !puedeLeerEvidencia && (puedeGestionarRetencion || puedePagar) &&
              <p className="text-sm text-muted-foreground">{t("Necesitas acceso a los archivos del titular para solicitar un pago o levantamiento judicial.")}</p>}
            {ret.motivoLiberacion && <p>{ret.motivoLiberacion}</p>}
            {gestionable && (!judicial || puedeLeerEvidencia) && (puedeGestionarRetencion || puedePagar) && (
              <div className="flex flex-wrap gap-2">
                {puedeGestionarRetencion && <Button variant="outline" onClick={() => abrir({ tipo: 'liberar', id: ret.idRetencion, judicial })}>{t("Solicitar liberación")}</Button>}
                {puedePagar && (
                  <Button variant="outline" onClick={() => abrir({ tipo: 'pagar', id: ret.idRetencion, remanente: ret.remanente })}>{t("Solicitar pago judicial")}</Button>
                )}
              </div>
            )}
          </article>
        )
      })}
    </section>
  )
}
