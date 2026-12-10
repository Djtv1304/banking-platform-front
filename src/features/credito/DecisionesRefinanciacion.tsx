import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient, toApiError } from '@/shared/api'
import { Button, Input } from '@/shared/ui'

type Revision = {
  idCredito: number; idRevision: number; numeroCredito: string; tipo: string
  estado: 'PENDIENTE' | 'PENDIENTE_APLICACION'; capital: string; plazoMeses: number; cuotaPropuesta: string; interesCapitalizado: string; motivo: string
}
type Accion = 'APROBAR' | 'RECHAZAR' | 'APLICAR'
const clave = ['creditos', 'revision-condiciones'] as const
const usd = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })

export function DecisionesRefinanciacion({ agencia }: { agencia: string }) {
  const cache = useQueryClient()
  const [seleccion, seleccionar] = useState<number>()
  const [mensaje, informar] = useState('')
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
        return `Plan versión ${data.versionPlan} aplicado. Asiento ${data.idAsiento}.`
      }
      await apiClient.post(`${base}/decision`, { decision, observacion })
      return 'Tu decisión quedó registrada.'
    },
    onSuccess: async resultado => {
      informar(resultado)
      seleccionar(undefined)
      await cache.invalidateQueries({ queryKey: clave })
    },
  })
  const revision = bandeja.data?.find(fila => fila.idRevision === seleccion)
  return <section className="grid gap-3 rounded-lg border bg-card p-4" aria-labelledby="revision-condiciones">
    <h2 className="text-xl font-semibold" id="revision-condiciones">Refinanciamientos y reestructuraciones</h2>
    {bandeja.isPending && <p role="status">Cargando revisiones…</p>}
    {bandeja.isError && <p role="alert">{toApiError(bandeja.error).message}</p>}
    {bandeja.data?.length === 0 && <p>No tienes revisiones pendientes en esta agencia.</p>}
    {mensaje && <p role="status">{mensaje}</p>}
    <ul className="grid gap-2">{bandeja.data?.map(fila => <li key={fila.idRevision}>
      <Button variant="outline" aria-pressed={fila.idRevision === seleccion} onClick={() => {
        accion.reset(); informar(''); seleccionar(fila.idRevision)
      }}>
        {fila.numeroCredito} · {usd.format(Number(fila.capital))} · {fila.plazoMeses} meses
      </Button>
    </li>)}</ul>
    {revision && <form key={revision.idRevision} className="grid gap-3" onSubmit={evento => {
      evento.preventDefault()
      if (accion.isPending) return
      const valor = (evento.nativeEvent as SubmitEvent).submitter?.getAttribute('value')
      if (valor !== 'APROBAR' && valor !== 'RECHAZAR' && valor !== 'APLICAR') return
      const observacion = String(new FormData(evento.currentTarget).get('observacion') ?? '').trim()
      accion.mutate({ revision, decision: valor, observacion })
    }}>
      <p>{revision.tipo === 'Refinanciacion' ? 'Refinanciamiento' : 'Reestructuración'} · {revision.estado === 'PENDIENTE_APLICACION' ? 'Autorizada, pendiente de aplicación' : 'Pendiente de decisión'}</p>
      <dl className="grid gap-2 sm:grid-cols-3">
        <div><dt>Cuota propuesta</dt><dd>{usd.format(Number(revision.cuotaPropuesta))}</dd></div>
        <div><dt>Interés capitalizado</dt><dd>{usd.format(Number(revision.interesCapitalizado))}</dd></div>
        <div><dt>Motivo de la solicitud</dt><dd>{revision.motivo}</dd></div>
      </dl>
      {revision.estado === 'PENDIENTE' && <label>Observación<Input name="observacion" required maxLength={300} /></label>}
      {revision.estado === 'PENDIENTE_APLICACION' && <label><input type="checkbox" required /> Confirmo la aplicación del nuevo plan.</label>}
      <div className="flex flex-wrap gap-2">
        {revision.estado === 'PENDIENTE_APLICACION'
          ? <Button type="submit" value="APLICAR" disabled={accion.isPending}>Aplicar plan</Button>
          : <>
            <Button type="submit" value="APROBAR" disabled={accion.isPending}>Aprobar revisión</Button>
            <Button type="submit" value="RECHAZAR" variant="outline" disabled={accion.isPending}>Rechazar revisión</Button>
          </>}
      </div>
      {accion.isError && <p role="alert">{toApiError(accion.error).message}</p>}
    </form>}
  </section>
}
