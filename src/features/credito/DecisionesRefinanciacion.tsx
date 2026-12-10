import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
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
}
type Decision = {
  estado: Revision['estado'] | 'RECHAZADA'
  aprobaciones: number
  aprobacionesRequeridas: number
}
type Accion = 'APROBAR' | 'RECHAZAR' | 'APLICAR'
const clave = ['creditos', 'revision-condiciones'] as const
const usd = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })
const estado = (revision: Revision) => revision.estado === 'PENDIENTE_APLICACION'
  ? 'Aprobada, pendiente de aplicación' : 'Pendiente de decisión'

export function DecisionesRefinanciacion({ agencia }: { agencia: string }) {
  const cache = useQueryClient()
  const [seleccion, seleccionar] = useState<number>()
  const [mensaje, informar] = useState('')
  const enCurso = useRef(false)
  const bandeja = useQuery({
    queryKey: [...clave, agencia],
    queryFn: async ({ signal }) => (await apiClient.get<Revision[]>('/api/v1/creditos/refinanciaciones/pendientes', { signal })).data,
    retry: false,
  })
  const accion = useMutation({
    mutationFn: async ({ revision, decision, observacion }: { revision: Revision; decision: Accion; observacion: string }) => {
      const base = `/api/v1/creditos/${revision.idCredito}/refinanciaciones/${revision.idRevision}`
      if (decision === 'APLICAR') {
        const { data } = await apiClient.post<{ versionPlan: number; idAsiento: number }>(`${base}/aplicacion`)
        return `Plan versión ${data.versionPlan} aplicado. Asiento ${data.idAsiento}. El PDF queda disponible en el expediente del crédito.`
      }
      const { data } = await apiClient.post<Decision>(`${base}/decision`, { decision, observacion })
      if (data.estado === 'RECHAZADA') return 'La revisión fue rechazada. Tu decisión quedó registrada.'
      if (data.estado === 'PENDIENTE_APLICACION') {
        return 'Tu decisión quedó registrada. La revisión está aprobada y pendiente de aplicación.'
      }
      return `Tu decisión quedó registrada. Aprobaciones reunidas: ${data.aprobaciones} de ${data.aprobacionesRequeridas}.`
    },
    onSuccess: async resultado => {
      informar(resultado)
      seleccionar(undefined)
      await cache.invalidateQueries({ queryKey: clave })
    },
    onSettled: () => { enCurso.current = false },
  })
  const revision = bandeja.data?.find(fila => fila.idRevision === seleccion)
  const errorAccion = accion.isError ? toApiError(accion.error) : null
  return <section className="grid gap-3 rounded-lg border bg-card p-4" aria-labelledby="revision-condiciones">
    <h2 className="text-xl font-semibold" id="revision-condiciones">Refinanciamientos y reestructuraciones</h2>
    {bandeja.isPending && <p role="status">Cargando revisiones…</p>}
    {bandeja.isError && <div className="grid gap-2">
      <p role="alert">{toApiError(bandeja.error).message}</p>
      <Button className="w-fit" variant="outline" disabled={bandeja.isFetching} onClick={() => { void bandeja.refetch() }}>Recargar revisiones</Button>
    </div>}
    {bandeja.data?.length === 0 && <p>No tienes revisiones pendientes en esta agencia.</p>}
    {mensaje && <p role="status">{mensaje}</p>}
    <ul className="grid gap-2">{bandeja.data?.map(fila => <li key={fila.idRevision}>
      <Button variant="outline" className="h-auto w-full justify-start whitespace-normal text-left"
        aria-pressed={fila.idRevision === seleccion} disabled={accion.isPending} onClick={() => {
          accion.reset(); informar(''); seleccionar(fila.idRevision)
        }}>
        <span className="grid gap-1">
          <span>{fila.numeroCredito} · solicitud {fila.idRevision} · {fila.plazoMeses} meses</span>
          <span className="text-xs text-muted-foreground">{estado(fila)}</span>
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
      <p className="font-medium">{revision.tipo === 'Refinanciacion' ? 'Refinanciamiento' : 'Reestructuración'} · {estado(revision)}</p>
      <dl className="grid gap-3 rounded-lg border p-3 sm:grid-cols-3">
        <div><dt>Capital pendiente</dt><dd>{usd.format(Number(revision.capital))}</dd></div>
        <div><dt>Primera cuota propuesta</dt><dd>{usd.format(Number(revision.cuotaPropuesta))}</dd></div>
        {Number(revision.interesCapitalizado) > 0 && <div><dt>Interés incorporado al capital</dt><dd>{usd.format(Number(revision.interesCapitalizado))}</dd></div>}
        <div><dt>Motivo de la solicitud</dt><dd className="break-words">{revision.motivo}</dd></div>
      </dl>
      <fieldset className="grid gap-3" disabled={accion.isPending}>
        {revision.estado === 'PENDIENTE' && <label>Observación<Input name="observacion" required maxLength={300} /></label>}
        {revision.estado === 'PENDIENTE_APLICACION' && <>
          <p className="text-sm text-muted-foreground">La aplicación actualiza el crédito y genera el PDF y el asiento contable.</p>
          <label className="flex items-center gap-2"><input type="checkbox" required /> Confirmo la aplicación del nuevo plan.</label>
        </>}
        <div className="flex flex-wrap gap-2">
          {revision.estado === 'PENDIENTE_APLICACION'
            ? <Button type="submit" value="APLICAR">Aplicar plan</Button>
            : <>
              <Button type="submit" value="APROBAR">Aprobar revisión</Button>
              <Button type="submit" value="RECHAZAR" variant="outline">Rechazar revisión</Button>
            </>}
        </div>
      </fieldset>
      {accion.isPending && <p role="status">Registrando la operación…</p>}
      {errorAccion && <div className="grid gap-2">
        <p role="alert">{errorAccion.message}</p>
        <Button className="w-fit" type="button" variant="outline" disabled={bandeja.isFetching} onClick={() => {
          accion.reset(); seleccionar(undefined); void bandeja.refetch()
        }}>Consultar estado actual</Button>
      </div>}
    </form>}
  </section>
}
