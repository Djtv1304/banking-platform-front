import type { Message, MessageValues } from '@/shared/i18n/catalog'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/features/auth'
import { OrganosYMotivos } from '@/features/credito/NivelesAprobacion'
import { RECHAZOS_DE_PERSONA } from '@/features/credito/presentacion'
import { apiClient, toApiError } from '@/shared/api'
import { Button, Input } from '@/shared/ui'

type Revision = {
  idCredito: number
  idRevision: number
  numeroCredito: string
  tipo: 'Refinanciacion' | 'Reestructuracion'
  estado: 'PENDIENTE' | 'PENDIENTE_APLICACION'
  capital: string
  plazoMeses: number
  cuotaPropuesta: string
  interesCapitalizado: string
  motivo: string
  /** PAR-I06 · Solo cubre la decisión, no la aplicación; ausente en un backend anterior */
  puedeDecidir?: boolean
}
type Decision = {
  estado: Revision['estado'] | 'RECHAZADA'
  aprobaciones: number
  aprobacionesRequeridas: number
  /** BPM-I01 · Ausentes en un backend anterior */
  ponderacion?: number
  ponderacionRequerida?: number
  organosRequeridos?: string[]
  motivos?: string[]
}
type Mensaje = { key: Message; values?: MessageValues; exigencia?: Decision }
type Accion = 'APROBAR' | 'RECHAZAR' | 'APLICAR'
const clave = ['creditos', 'revision-condiciones'] as const
const estado = (revision: Revision) => revision.estado === 'PENDIENTE_APLICACION'
  ? 'Aprobada, pendiente de aplicación' : 'Pendiente de decisión'

export function DecisionesRefinanciacion({ agencia }: { agencia: string }) {
  const locale = LOCALES[useLanguage()]
  const usd = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' })
  const t = useTranslate()
  const cache = useQueryClient()
  // Aplicar el plan no se delega: un reemplazo solo decide (PAR-I06)
  const puedeAplicar = useAuthStore(s => Boolean(s.user?.permisos.includes('cre-solicitar:aprobar')))
  const [seleccion, seleccionar] = useState<number>()
  const [mensaje, informar] = useState<Mensaje | null>(null)
  const enCurso = useRef(false)
  const bandeja = useQuery({
    queryKey: [...clave, agencia],
    queryFn: async ({ signal }) => (await apiClient.get<Revision[]>('/api/v1/creditos/refinanciaciones/pendientes', { signal })).data,
    retry: false,
  })
  const accion = useMutation({
    mutationFn: async ({ revision, decision, observacion }: { revision: Revision; decision: Accion; observacion: string }): Promise<Mensaje> => {
      const base = `/api/v1/creditos/${revision.idCredito}/refinanciaciones/${revision.idRevision}`
      if (decision === 'APLICAR') {
        const { data } = await apiClient.post<{ versionPlan: number; idAsiento: number }>(`${base}/aplicacion`)
        return { key: "Plan versión {version} aplicado. Asiento {asiento}. El PDF queda disponible en el expediente del crédito." as const, values: { version: data.versionPlan, asiento: data.idAsiento } }
      }
      const { data } = await apiClient.post<Decision>(`${base}/decision`, { decision, observacion })
      if (data.estado === 'RECHAZADA') return { key: 'La revisión fue rechazada. Tu decisión quedó registrada.' as const }
      if (data.estado === 'PENDIENTE_APLICACION') {
        return { key: 'Tu decisión quedó registrada. La revisión está aprobada y pendiente de aplicación.' as const }
      }
      return { key: "Tu decisión quedó registrada. Aprobaciones reunidas: {votos} de {requeridas}." as const, values: { votos: data.aprobaciones, requeridas: data.aprobacionesRequeridas }, exigencia: data }
    },
    onSuccess: async resultado => {
      informar(resultado)
      seleccionar(undefined)
      await cache.invalidateQueries({ queryKey: clave })
    },
    onSettled: () => { enCurso.current = false },
  })
  const revision = bandeja.data?.find(fila => fila.idRevision === seleccion)
  const sinDecision = revision?.estado === 'PENDIENTE' && revision.puedeDecidir === false
  const errorAccion = accion.isError ? toApiError(accion.error) : null
  return <section className="grid gap-3 rounded-lg border bg-card p-4" aria-labelledby="revision-condiciones">
    <h2 className="text-xl font-semibold" id="revision-condiciones">{t("Refinanciamientos y reestructuraciones")}</h2>
    {bandeja.isPending && <p role="status">{t("Cargando revisiones…")}</p>}
    {bandeja.isError && <div className="grid gap-2">
      <p role="alert">{toApiError(bandeja.error).message}</p>
      <Button className="w-fit" variant="outline" disabled={bandeja.isFetching} onClick={() => { void bandeja.refetch() }}>{t("Recargar revisiones")}</Button>
    </div>}
    {bandeja.data?.length === 0 && <p>{t("No tienes revisiones pendientes en esta agencia.")}</p>}
    {mensaje && <p role="status">{t(mensaje.key, mensaje.values)}{mensaje.exigencia?.ponderacion != null && mensaje.exigencia.ponderacionRequerida != null
      && " " + t("· Ponderación {suma} de {requerida}", { suma: mensaje.exigencia.ponderacion, requerida: mensaje.exigencia.ponderacionRequerida })}</p>}
    {mensaje?.exigencia && <dl className="grid gap-2 sm:grid-cols-2"><OrganosYMotivos organos={mensaje.exigencia.organosRequeridos} motivos={mensaje.exigencia.motivos} /></dl>}
    <ul className="grid gap-2">{bandeja.data?.map(fila => <li key={fila.idRevision}>
      <Button variant="outline" className="h-auto w-full justify-start whitespace-normal text-left"
        aria-pressed={fila.idRevision === seleccion} disabled={accion.isPending} onClick={() => {
          accion.reset(); informar(null); seleccionar(fila.idRevision)
        }}>
        <span className="grid gap-1">
          <span>{fila.numeroCredito} {t("· solicitud")} {fila.idRevision} · {fila.plazoMeses} {t("meses")}</span>
          <span className="text-xs text-muted-foreground">{t(estado(fila))}</span>
        </span>
      </Button>
    </li>)}</ul>
    {revision && <form key={revision.idRevision} className="grid gap-3" onSubmit={evento => {
      evento.preventDefault()
      if (enCurso.current) return
      const valor = (evento.nativeEvent as SubmitEvent).submitter?.getAttribute('value')
      if (valor !== 'APROBAR' && valor !== 'RECHAZAR' && valor !== 'APLICAR') return
      const observacion = String(new FormData(evento.currentTarget).get('observacion') ?? '').trim()
      if (valor !== 'APLICAR' && !observacion) return
      enCurso.current = true
      accion.mutate({ revision, decision: valor, observacion })
    }}>
      <p className="font-medium">{revision.tipo === 'Refinanciacion' ? t("Refinanciamiento") : t("Reestructuración")} · {t(estado(revision))}</p>
      <dl className="grid gap-3 rounded-lg border p-3 sm:grid-cols-3">
        <div><dt>{t("Capital pendiente")}</dt><dd>{usd.format(Number(revision.capital))}</dd></div>
        <div><dt>{t("Primera cuota propuesta")}</dt><dd>{usd.format(Number(revision.cuotaPropuesta))}</dd></div>
        {Number(revision.interesCapitalizado) > 0 && <div><dt>{t("Interés incorporado al capital")}</dt><dd>{usd.format(Number(revision.interesCapitalizado))}</dd></div>}
        <div><dt>{t("Motivo de la solicitud")}</dt><dd className="break-words">{revision.motivo}</dd></div>
      </dl>
      {sinDecision && <p role="note">{t("No puedes decidir esto: participas como creador, deudor o garante, involucra a quien reemplazas o a quien encargó, ya consta un voto o tu nivel no alcanza.")}</p>}
      {!sinDecision && !RECHAZOS_DE_PERSONA.has(errorAccion?.code ?? '') && <fieldset className="grid gap-3" disabled={accion.isPending}>
        {revision.estado === 'PENDIENTE' && <label>{t("Observación")}<Input name="observacion" required maxLength={300} /></label>}
        {revision.estado === 'PENDIENTE_APLICACION' && puedeAplicar && <>
          <p className="text-sm text-muted-foreground">{t("La aplicación actualiza el crédito y genera el PDF y el asiento contable.")}</p>
          <label className="flex items-center gap-2"><input type="checkbox" required /> {t("Confirmo la aplicación del nuevo plan.")}</label>
        </>}
        <div className="flex flex-wrap gap-2">
          {revision.estado === 'PENDIENTE_APLICACION'
            ? puedeAplicar && <Button type="submit" value="APLICAR">{t("Aplicar plan")}</Button>
            : <>
              <Button type="submit" value="APROBAR">{t("Aprobar revisión")}</Button>
              <Button type="submit" value="RECHAZAR" variant="outline">{t("Rechazar revisión")}</Button>
            </>}
        </div>
      </fieldset>}
      {accion.isPending && <p role="status">{t("Registrando la operación…")}</p>}
      {errorAccion && <div className="grid gap-2">
        <p role="alert">{errorAccion.message}</p>
        <Button className="w-fit" type="button" variant="outline" disabled={bandeja.isFetching} onClick={() => {
          accion.reset(); seleccionar(undefined); void bandeja.refetch()
        }}>{t("Consultar estado actual")}</Button>
      </div>}
    </form>}
  </section>
}
