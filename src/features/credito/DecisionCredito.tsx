import { errorCredito, estadoCredito, RECHAZOS_DE_PERSONA } from '@/features/credito/presentacion'
import { useFechaCorta } from '@/features/credito/fechas'
import { useTranslate } from '@/shared/i18n/use-translate'
import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, CircleX } from 'lucide-react'

import { useAuthStore } from '@/features/auth'
import { ENTRADA, ETIQUETA } from '@/features/credito/configuracion.campos'
import { FirmasCredito } from '@/features/credito/FirmasCredito'
import { InstrumentosDemo } from '@/features/credito/InstrumentosDemo'
import { apiClient, toApiError } from '@/shared/api'
import { centavosDeTexto } from '@/shared/lib/monto'
import { Aviso, Button, Input, MontoInput, Textarea } from '@/shared/ui'

const base = '/api/v1/creditos/solicitudes'

export type Resultado = {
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

const OPCIONES = [
  { valor: 'APROBAR', texto: 'Aprobar', Icono: CircleCheck },
  { valor: 'RECHAZAR', texto: 'Rechazar', Icono: CircleX },
] as const

export function DecisionCredito({ id, puedeDecidir, resultado, alDecidir }: {
  id: number
  puedeDecidir?: boolean
  resultado?: Resultado
  alDecidir: (resultado: Resultado) => void
}) {
  const t = useTranslate()
  const fecha = useFechaCorta()
  const cache = useQueryClient()
  const [decision, elegir] = useState<'APROBAR' | 'RECHAZAR'>('APROBAR')
  const [monto, setMonto] = useState('')
  const centavos = centavosDeTexto(monto)
  const montoInvalido = decision === 'APROBAR' && monto !== '' && !centavos
  const resolver = useMutation({
    mutationFn: async (datos: FormData) => {
      const plazo = String(datos.get('plazo') ?? '').trim()
      return (await apiClient.post<Resultado>(base + '/' + id + '/resolucion', {
        decision,
        observacion: datos.get('observacion'),
        ...(decision === 'APROBAR' && centavos ? { monto: (centavos / 100).toFixed(2) } : {}),
        ...(decision === 'APROBAR' && plazo ? { plazoMeses: Number(plazo) } : {}),
      })).data
    },
    onSuccess: datos => {
      alDecidir(datos)
      return cache.invalidateQueries({ queryKey: ['creditos', 'revision'] })
    },
  })
  // PAR-I06: lo del delegante solo se sabe cuando el servidor lo rechaza
  const vetada = resolver.isError && RECHAZOS_DE_PERSONA.has(toApiError(resolver.error).code)
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (montoInvalido || resolver.isPending) return
    resolver.mutate(new FormData(evento.currentTarget))
  }
  return (
    <section className="grid gap-4 border-t border-border pt-5" aria-labelledby="decision-credito">
      <h3 id="decision-credito" className="text-lg font-semibold text-heading">{t("Decisión de crédito")}</h3>
      {!resultado && puedeDecidir === false && <Aviso>{t("No puedes decidir esto: participas como creador, deudor o garante, involucra a quien reemplazas o a quien encargó, ya consta un voto, tu nivel no alcanza o no integras el órgano que aprueba.")}</Aviso>}
      {!resultado && puedeDecidir !== false && !vetada && <form onSubmit={enviar}>
        <fieldset className="grid min-w-0 gap-4" disabled={resolver.isPending}>
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className={`mb-2 ${ETIQUETA}`}>{t("Decisión")}</legend>
            {OPCIONES.map(({ valor, texto, Icono }) => <label key={valor}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-border bg-field px-4 py-2 font-medium has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
              <input type="radio" name="decision" value={valor} checked={decision === valor} onChange={() => elegir(valor)} className="size-4 accent-primary outline-none" />
              <Icono aria-hidden className="size-4 text-muted-foreground" />{t(texto)}
            </label>)}
          </fieldset>
          <label className={`grid gap-2 ${ETIQUETA}`}>{t("Observación")}
            <Textarea name="observacion" maxLength={300} required className="rounded-xl border-border bg-field text-base font-normal md:text-base dark:bg-field" /></label>
          {decision === 'APROBAR' && <div className="grid gap-4 sm:grid-cols-2">
            <label className={`grid min-w-0 content-start gap-2 ${ETIQUETA}`}>{t("Monto reducido, si corresponde")}
              <MontoInput className={`${ENTRADA} pl-7`} value={monto} onChange={setMonto} /></label>
            <label className={`grid min-w-0 content-start gap-2 ${ETIQUETA}`}>{t("Plazo reducido en meses")}
              <Input name="plazo" type="number" min="1" max="600" className={ENTRADA} /></label>
          </div>}
          {montoInvalido && <Aviso tono="error">{t("Ingresa un monto mayor que cero.")}</Aviso>}
          <Button type="submit" size="lg" className="w-fit px-4">{resolver.isPending ? t("Registrando la operación…") : t("Registrar decisión")}</Button>
        </fieldset>
      </form>}
      {resolver.isError && <Aviso tono="error" error={resolver.error}>{errorCredito(t, resolver.error)}</Aviso>}
      {resultado && <p role="status" className="rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 font-medium">
        {estadoCredito(t, resultado.estado)} {t("· Votos")} {resultado.votos} {t("de")} {resultado.requeridos}
        {resultado.ponderacion != null && resultado.ponderacionRequerida != null && " " + t("· Ponderación {suma} de {requerida}", { suma: resultado.ponderacion, requerida: resultado.ponderacionRequerida })}
        {resultado.confirmacionPendiente && " " + t("· Pendiente de aceptación del cliente")}
        {resultado.inicioVigencia && " " + t("· Vigente desde") + " " + fecha(resultado.inicioVigencia.slice(0, 10))}
      </p>}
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
