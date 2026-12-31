import { estadoCredito, RECHAZOS_DE_PERSONA } from '@/features/credito/presentacion'
import { useTranslate } from '@/shared/i18n/use-translate'
import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useAuthStore } from '@/features/auth'
import { OrganosYMotivos } from '@/features/credito/NivelesAprobacion'
import { FirmasCredito } from '@/features/credito/FirmasCredito'
import { InstrumentosDemo } from '@/features/credito/InstrumentosDemo'
import { apiClient, toApiError } from '@/shared/api'
import { Aviso, Button, Input } from '@/shared/ui'

const base = '/api/v1/creditos/solicitudes'

type Resultado = {
  estado: string
  votos: number
  requeridos: number
  confirmacionPendiente: boolean
  inicioVigencia: string | null
  /** BPM-I01 · Ausentes en un backend anterior */
  ponderacion?: number
  ponderacionRequerida?: number
  organosRequeridos?: string[]
  motivos?: string[]
}
type VersionPlan = {
  versionPlan: number
  fechaPlan: string
  modoDescarga?: 'ARCHIVADO' | 'GENERADO' | 'NO_DISPONIBLE'
}

export function DecisionCredito({ id, puedeDecidir }: { id: number; puedeDecidir?: boolean }) {
  const t = useTranslate()
  const cache = useQueryClient()
  const [decision, elegir] = useState<'APROBAR' | 'RECHAZAR'>('APROBAR')
  const resolver = useMutation({
    mutationFn: async (datos: FormData) => {
      const monto = String(datos.get('monto') ?? '').trim()
      const plazo = String(datos.get('plazo') ?? '').trim()
      return (await apiClient.post<Resultado>(base + '/' + id + '/resolucion', {
        decision,
        observacion: datos.get('observacion'),
        ...(decision === 'APROBAR' && monto ? { monto } : {}),
        ...(decision === 'APROBAR' && plazo ? { plazoMeses: Number(plazo) } : {}),
      })).data
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: ['creditos', 'revision'] }),
  })
  // PAR-I06: lo del delegante solo se sabe cuando el servidor lo rechaza
  const vetada = resolver.isError && RECHAZOS_DE_PERSONA.has(toApiError(resolver.error).code)
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    resolver.mutate(new FormData(evento.currentTarget))
  }
  return (
    <section className="grid gap-3">
      <h3 className="font-semibold">{t("Decisión de crédito")}</h3>
      {!resolver.data && puedeDecidir === false && <Aviso>{t("No puedes decidir esto: participas como creador, deudor o garante, involucra a quien reemplazas o a quien encargó, ya consta un voto o tu nivel no alcanza.")}</Aviso>}
      {!resolver.data && puedeDecidir !== false && !vetada && <form className="grid gap-3" onSubmit={enviar}>
        <label>{t("Decisión")}
          <select className="block rounded border p-2" value={decision}
            onChange={e => elegir(e.target.value === 'RECHAZAR' ? 'RECHAZAR' : 'APROBAR')}>
            <option value="APROBAR">{t("Aprobar")}</option><option value="RECHAZAR">{t("Rechazar")}</option>
          </select>
        </label>
        <label>{t("Observación")} <Input name="observacion" maxLength={300} required /></label>
        {decision === 'APROBAR' && <>
          <label>{t("Monto reducido, si corresponde")} <Input name="monto" type="number" min="0.01" step="0.01" /></label>
          <label>{t("Plazo reducido en meses")} <Input name="plazo" type="number" min="1" max="600" /></label>
        </>}
        <Button type="submit" disabled={resolver.isPending}>{t("Registrar decisión")}</Button>
      </form>}
      {resolver.isError && <p role="alert">{resolver.error.message}</p>}
      {resolver.data && <p role="status">
        {estadoCredito(t, resolver.data.estado)} {t("· Votos")} {resolver.data.votos} {t("de")} {resolver.data.requeridos}
        {resolver.data.ponderacion != null && resolver.data.ponderacionRequerida != null && " " + t("· Ponderación {suma} de {requerida}", { suma: resolver.data.ponderacion, requerida: resolver.data.ponderacionRequerida })}
        {resolver.data.confirmacionPendiente && " " + t("· Pendiente de aceptación del cliente")}
        {resolver.data.inicioVigencia && " " + t("· Vigente desde") + " " + resolver.data.inicioVigencia}
      </p>}
      {resolver.data && <dl className="grid gap-2 sm:grid-cols-2"><OrganosYMotivos organos={resolver.data.organosRequeridos} motivos={resolver.data.motivos} /></dl>}
    </section>
  )
}

export function ConfirmacionCredito({ id, alConfirmar }: { id: number; alConfirmar: () => void }) {
  const t = useTranslate()
  const cache = useQueryClient()
  const seguimiento = useQuery({
    queryKey: ['creditos', 'resolucion', id],
    queryFn: async ({ signal }) => (await apiClient.get<{
      confirmacionPendiente: boolean; montoPropuesto: string; plazoPropuesto: number
      condicionesSeguro?: { huella: string; rubros: { id: number; nombre: string; tipoCalculo: string; valor: number }[] }
      votos: { decision: string; fechaUtc: string; observacion: string }[]
    }>(base + '/' + id + '/resolucion', { signal })).data,
    gcTime: 0,
  })
  const confirmar = useMutation({
    mutationFn: async (formulario: FormData) =>
      (await apiClient.post<Resultado>(base + '/' + id + '/confirmacion-condiciones', {
        referenciaAceptacion: formulario.get('referencia'),
        ...(seguimiento.data?.condicionesSeguro && formulario.has('aceptacionSeguro')
          ? { consentimientoSeguro: seguimiento.data.condicionesSeguro.huella }
          : {}),
      })).data,
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ['creditos', 'resolucion', id] })
      alConfirmar()
    },
  })
  if (seguimiento.isError) return <p role="alert">{t("No se pudo consultar el resultado.")}</p>
  return <section className="grid gap-2">
    {seguimiento.data?.votos.map((voto, i) => <p key={voto.fechaUtc + '-' + i}>
      {estadoCredito(t, voto.decision)} ? {voto.observacion}
    </p>)}
    {seguimiento.data?.confirmacionPendiente && <form className="grid gap-2" onSubmit={e => {
    e.preventDefault()
    confirmar.mutate(new FormData(e.currentTarget))
  }}>
    <p>{t("Propuesta: USD")} {seguimiento.data.montoPropuesto} ? {seguimiento.data.plazoPropuesto} {t("meses")}</p>
    <label>{t("Referencia UUID de la aceptación del cliente")}
      <Input name="referencia" required pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}" />
    </label>
    <label><input type="checkbox" required /> {t("Confirmo que el cliente aceptó las condiciones de esta propuesta.")}</label>
    {seguimiento.data.condicionesSeguro && <fieldset key={seguimiento.data.condicionesSeguro.huella}>
      <legend>{t("Seguro de las condiciones definitivas")}</legend>
      <ul>{seguimiento.data.condicionesSeguro.rubros.map(rubro => <li key={rubro.id}>
        {rubro.nombre} · {rubro.tipoCalculo === 'Porcentaje' ? rubro.valor + ' %' : 'USD ' + rubro.valor}
      </li>)}</ul>
      <label><input type="checkbox" name="aceptacionSeguro" required /> {t("El titular acepta el seguro de esta propuesta.")}</label>
    </fieldset>}
    <Button type="submit" disabled={confirmar.isPending || confirmar.isSuccess}>{t("Registrar aceptación")}</Button>
    {confirmar.isError && <p role="alert">{confirmar.error.message}</p>}
    {confirmar.data && <p role="status">{estadoCredito(t, confirmar.data.estado)}</p>}
  </form>}
  </section>
}

export function PlanesCredito({ id }: { id: number }) {
  const t = useTranslate()
  const puedeRegistrar = useAuthStore(s => s.user?.roles.includes('ASESOR') && s.user.permisos.includes('cre-documento'))
  const planes = useQuery({
    queryKey: ['creditos', 'planes', id],
    queryFn: async ({ signal }) => (await apiClient.get<VersionPlan[]>(base + '/' + id + '/planes', { signal })).data,
    gcTime: 0,
  })
  return <section className="grid gap-2">
    <h4 className="font-semibold">{t("Plan de amortización")}</h4>
    {planes.isError && <p role="alert">{t("No se pudieron consultar las versiones del plan.")}</p>}
    {planes.data?.length === 0 && <p>{t("Sin versiones de plan disponibles.")}</p>}
    {planes.data?.some(plan => plan.modoDescarga === 'GENERADO') && (
      <Aviso>{t("Descarga y guarda una copia del PDF. Las versiones generadas al descargar no se almacenan.")}</Aviso>
    )}
    <ul className="list-disc pl-5">{planes.data?.map(plan =>
      <li key={plan.versionPlan}>
        {plan.modoDescarga === 'NO_DISPONIBLE'
          ? <span>{t("Versión")} {plan.versionPlan} {t("(PDF no disponible)")}</span>
          : <a className="underline" href={base + '/' + id + '/planes/' + plan.versionPlan}>
              {plan.modoDescarga === 'GENERADO' ? t("Generar y descargar") : t("Descargar")} {t("versión")} {plan.versionPlan}
            </a>}
        {' · '}{plan.fechaPlan}
        {puedeRegistrar && import.meta.env.VITE_E907_INSTRUMENTOS_DEMO === '1' &&
          <InstrumentosDemo key={id + '-' + plan.versionPlan} raiz={base + '/' + id + '/planes/' + plan.versionPlan} />}
      </li>,
    )}</ul>
    {puedeRegistrar && planes.data?.[0] && <FirmasCredito id={id} version={planes.data[0].versionPlan} />}
  </section>
}
