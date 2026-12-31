import type { Message, MessageValues } from '@/shared/i18n/catalog'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/features/auth'
import { ETIQUETA, SECCION } from '@/features/credito/configuracion.campos'
import { ExigenciasAprobacion } from '@/features/credito/ExigenciasAprobacion'
import { DatoCredito, DetalleRevision, FilaRevision } from '@/features/credito/FilaRevision'
import { errorCredito, RECHAZOS_DE_PERSONA } from '@/features/credito/presentacion'
import { apiClient, toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, Checkbox, EstadoPantalla, Textarea } from '@/shared/ui'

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
  const exigencia = mensaje?.exigencia
  const tipo = (fila: Revision) => fila.tipo === 'Refinanciacion' ? t("Refinanciamiento") : t("Reestructuración")
  return <section className={SECCION} aria-labelledby="revision-condiciones">
    <h2 className="text-xl font-semibold text-heading" id="revision-condiciones">{t("Refinanciamientos y reestructuraciones")}</h2>
    {bandeja.isPending && <Cargando texto={t("Cargando revisiones…")} />}
    {bandeja.isError && <Aviso tono="error" error={bandeja.error}>{errorCredito(t, bandeja.error)}
      <Button className="w-fit" variant="outline" disabled={bandeja.isFetching} onClick={() => { void bandeja.refetch() }}>{t("Recargar revisiones")}</Button>
    </Aviso>}
    {mensaje && <p role="status" className="rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 font-medium">{t(mensaje.key, mensaje.values)}{exigencia?.ponderacion != null && exigencia.ponderacionRequerida != null
      && " " + t("· Ponderación {suma} de {requerida}", { suma: exigencia.ponderacion, requerida: exigencia.ponderacionRequerida })}</p>}
    {exigencia && <ExigenciasAprobacion etiqueta={t("Aprobación requerida")} firmas={exigencia.aprobacionesRequeridas} ponderacion={exigencia.ponderacionRequerida}
      organos={exigencia.organosRequeridos} motivos={exigencia.motivos} reunido={{ firmas: exigencia.aprobaciones, ponderacion: exigencia.ponderacion }} />}
    {bandeja.data?.length === 0 && <EstadoPantalla estado="vacio" titulo={t("No tienes revisiones pendientes en esta agencia.")} descripcion={t("Aquí aparecen los refinanciamientos y reestructuraciones que esperan una decisión o su aplicación.")} />}
    {!!bandeja.data?.length && <div className="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <ul className="grid gap-2">{bandeja.data.map(fila => <FilaRevision key={fila.idRevision} titulo={fila.numeroCredito}
        detalle={`${tipo(fila)} ${t("· solicitud")} ${fila.idRevision} · ${fila.plazoMeses} ${t("meses")}`} estado={t(estado(fila))}
        elegida={fila.idRevision === seleccion} disabled={accion.isPending} abrir={() => {
          accion.reset(); informar(null); seleccionar(fila.idRevision)
        }} />)}</ul>
      {!revision && <p className="hidden rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground lg:block">{t("Elige una revisión para ver sus condiciones.")}</p>}
      {revision && <DetalleRevision key={revision.idRevision} etiqueta={`${tipo(revision)} ${revision.numeroCredito}`}>
        <div>
          <h3 className="text-xl font-bold break-words text-heading">{tipo(revision)} · {revision.numeroCredito}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{t(estado(revision))}</p>
        </div>
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <DatoCredito titulo={t("Capital pendiente")}>{usd.format(Number(revision.capital))}</DatoCredito>
          <DatoCredito titulo={t("Nuevo plazo")}>{revision.plazoMeses} {t("meses")}</DatoCredito>
          <DatoCredito titulo={t("Primera cuota propuesta")}>{usd.format(Number(revision.cuotaPropuesta))}</DatoCredito>
          {Number(revision.interesCapitalizado) > 0 && <DatoCredito titulo={t("Interés incorporado al capital")}>{usd.format(Number(revision.interesCapitalizado))}</DatoCredito>}
        </dl>
        <dl><DatoCredito titulo={t("Motivo de la solicitud")}>{revision.motivo}</DatoCredito></dl>
        {revision.estado === 'PENDIENTE' && <p className="text-sm text-muted-foreground">{t("Al registrar tu decisión verás el órgano que aprueba, las firmas, la ponderación reunida y los motivos.")}</p>}
        <form className="grid gap-4 border-t border-border pt-5" onSubmit={evento => {
          evento.preventDefault()
          if (enCurso.current) return
          const valor = (evento.nativeEvent as SubmitEvent).submitter?.getAttribute('value')
          if (valor !== 'APROBAR' && valor !== 'RECHAZAR' && valor !== 'APLICAR') return
          const observacion = String(new FormData(evento.currentTarget).get('observacion') ?? '').trim()
          if (valor !== 'APLICAR' && !observacion) return
          enCurso.current = true
          accion.mutate({ revision, decision: valor, observacion })
        }}>
          {sinDecision && <p role="note" className="rounded-xl border border-border bg-field px-4 py-3 text-sm text-muted-foreground">{t("No puedes decidir esto: participas como creador, deudor o garante, involucra a quien reemplazas o a quien encargó, ya consta un voto o tu nivel no alcanza.")}</p>}
          {!sinDecision && !RECHAZOS_DE_PERSONA.has(errorAccion?.code ?? '') && <fieldset className="grid min-w-0 gap-4" disabled={accion.isPending}>
            {revision.estado === 'PENDIENTE' && <label className={`grid gap-2 ${ETIQUETA}`}>{t("Observación")}
              <Textarea name="observacion" required maxLength={300} className="rounded-xl border-border bg-field text-base font-normal md:text-base dark:bg-field" /></label>}
            {revision.estado === 'PENDIENTE_APLICACION' && puedeAplicar && <>
              <p className="text-sm text-muted-foreground">{t("La aplicación actualiza el crédito y genera el PDF y el asiento contable.")}</p>
              <label className="flex min-h-11 items-center gap-3"><Checkbox required /> {t("Confirmo la aplicación del nuevo plan.")}</label>
            </>}
            <div className="flex flex-wrap gap-2">
              {revision.estado === 'PENDIENTE_APLICACION'
                ? puedeAplicar && <Button size="lg" className="px-4" type="submit" value="APLICAR">{t("Aplicar plan")}</Button>
                : <>
                  <Button size="lg" className="px-4" type="submit" value="APROBAR">{t("Aprobar revisión")}</Button>
                  <Button size="lg" className="px-4" type="submit" value="RECHAZAR" variant="outline">{t("Rechazar revisión")}</Button>
                </>}
            </div>
          </fieldset>}
          {accion.isPending && <Cargando texto={t("Registrando la operación…")} />}
          {errorAccion && <Aviso tono="error" error={errorAccion}>{errorCredito(t, errorAccion)}
            <Button className="w-fit" type="button" variant="outline" disabled={bandeja.isFetching} onClick={() => {
              accion.reset(); seleccionar(undefined); void bandeja.refetch()
            }}>{t("Consultar estado actual")}</Button>
          </Aviso>}
        </form>
      </DetalleRevision>}
    </div>}
  </section>
}
