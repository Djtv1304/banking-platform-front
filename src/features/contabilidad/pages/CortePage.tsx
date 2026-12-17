import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { PERMISOS, useAuthStore, usePermisos } from '@/features/auth'
import { aprobarCorte, consultarCorte, errorCorte, prepararCorte } from '@/features/contabilidad/api/corte.api'
import { diferencias, identificador, type Manifiesto, type PlanCorte } from '@/features/contabilidad/api/corte.contract'
import { IdentificacionPlan, ManifiestoCorte } from '@/features/contabilidad/components/ManifiestoCorte'
import { PrepararCorte } from '@/features/contabilidad/components/PrepararCorte'
import { Aviso, Button, Input, Textarea } from '@/shared/ui'

export function CortePage() {
  const permisos = usePermisos()
  const usuario = useAuthStore(s => s.user)
  const preparar = permisos.includes(PERMISOS.cortePreparar)
  const aprobar = permisos.includes(PERMISOS.corteAprobar)
  if (!usuario || (!preparar && !aprobar)) return <Aviso tono="error">No tienes permiso para gestionar el corte.</Aviso>
  return <Corte key={[usuario.idUsuario, usuario.idOrganizacion, usuario.idAgencia, preparar, aprobar].join('/')} preparar={preparar} aprobar={aprobar} />
}

function Corte({ preparar, aprobar }: { preparar: boolean; aprobar: boolean }) {
  const [consulta, setConsulta] = useState(!preparar)
  const [borrador, setBorrador] = useState<Manifiesto>()
  const [id, setId] = useState('')
  // /auth/me solo entrega el sujeto WorkOS. El servidor compara también el ID interno.
  const [propios, setPropios] = useState<Set<string>>(() => new Set())
  const [recibos, setRecibos] = useState<Map<string, PlanCorte>>(() => new Map())
  const alta = useMutation({ mutationFn: prepararCorte, retry: false, onSuccess: plan => {
    setPropios(prev => new Set(prev).add(plan.IdPlan.toLowerCase()))
  } })
  const lectura = useMutation({ mutationFn: consultarCorte, retry: false })
  const firma = useMutation({
    mutationFn: ({ plan, comentario }: { plan: PlanCorte; comentario: string }) => aprobarCorte(plan, comentario),
    retry: false,
    onSuccess: plan => setRecibos(prev => new Map(prev).set(plan.IdPlan.toLowerCase(), plan)),
  })
  const ocupado = alta.isPending || lectura.isPending || firma.isPending
  const plan = lectura.data
  const clave = plan?.IdPlan.toLowerCase() ?? ''
  const recibido = recibos.get(clave)
  const revisado = recibido && recibido.HashPlan === plan?.HashPlan ? recibido : plan
  const errores = revisado ? diferencias(revisado.contenido) : []
  const uuid = identificador.safeParse(id.trim())

  function limpiarRevision() {
    lectura.reset()
    firma.reset()
    setId('')
  }

  return <main className="mx-auto grid w-full max-w-6xl gap-5">
    <header className="grid gap-2">
      <p className="text-sm font-medium text-muted-foreground">Contabilidad · E2-01</p>
      <h1 className="text-3xl font-bold tracking-tight text-heading">Corte y reclasificación contable</h1>
      <p className="max-w-3xl text-muted-foreground">Una persona prepara el plan institucional y otra lo aprueba. La ejecución definitiva corresponde exclusivamente al operador autorizado en SSMS.</p>
    </header>
    {preparar && aprobar && <div className="flex flex-wrap gap-2">
      <Button aria-pressed={!consulta} variant={consulta ? 'outline' : 'default'} disabled={ocupado} onClick={() => setConsulta(false)}>Preparar plan</Button>
      <Button aria-pressed={consulta} variant={consulta ? 'default' : 'outline'} disabled={ocupado} onClick={() => setConsulta(true)}>Consultar y aprobar</Button>
    </div>}

    {preparar && <PrepararCorte key={alta.data?.IdPlan ?? 'nuevo'} visible={!consulta && !borrador && !alta.data} revisar={setBorrador} />}
    {!consulta && preparar && borrador && !alta.data && <>
      <Aviso>Revisa los importes y las evidencias. Al preparar el plan se fijarán el contenido y el hash.</Aviso>
      <ManifiestoCorte datos={borrador} />
      {alta.isError && <Aviso tono="error">{errorCorte(alta.error, true)}</Aviso>}
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="outline" disabled={ocupado} onClick={() => { alta.reset(); setBorrador(undefined) }}>Volver a editar</Button>
        <Button disabled={ocupado} onClick={() => { limpiarRevision(); alta.mutate(borrador) }}>{alta.isPending ? 'Preparando…' : 'Confirmar preparación'}</Button>
      </div>
    </>}
    {!consulta && preparar && alta.data && <>
      <Aviso>Plan preparado. Comparte el ID y el hash con otra persona autorizada para aprobarlo.</Aviso>
      <IdentificacionPlan plan={alta.data} />
      <ManifiestoCorte datos={alta.data.contenido} />
      <Button className="justify-self-start" variant="outline" onClick={() => { alta.reset(); setBorrador(undefined) }}>Preparar otro plan</Button>
    </>}

    {consulta && aprobar && <>
      <form className="grid gap-3 rounded-2xl border border-border bg-card p-5" onSubmit={e => {
        e.preventDefault()
        if (!uuid.success || ocupado) return
        firma.reset()
        lectura.mutate(uuid.data)
      }}>
        <label htmlFor="id-plan" className="font-semibold">ID del plan</label>
        <div className="flex flex-wrap gap-3">
          <Input id="id-plan" className="min-w-0 flex-1 basis-72" autoComplete="off" placeholder="UUID entregado por el preparador" value={id} disabled={ocupado}
            onChange={e => { lectura.reset(); firma.reset(); setId(e.target.value) }} />
          <Button type="submit" disabled={ocupado || !uuid.success}><Search />{lectura.isPending ? 'Consultando…' : 'Consultar plan'}</Button>
        </div>
        {id && !uuid.success && <span className="text-sm text-destructive">Ingresa un UUID válido.</span>}
      </form>
      {lectura.isError && <Aviso tono="error">{errorCorte(lectura.error, false)}</Aviso>}
      {revisado && !lectura.isPending && <>
        <IdentificacionPlan plan={revisado} />
        <ManifiestoCorte datos={revisado.contenido} />
        {revisado.IdSolicitud === null && (propios.has(clave)
          ? <Aviso tono="error">Preparaste este plan. Debe aprobarlo otra persona.</Aviso>
          : errores.length ? <Aviso tono="error">{errores.join(' ')}</Aviso>
          : firma.isError ? <Aviso tono="error">{errorCorte(firma.error, true)} Vuelve a consultar el plan antes de continuar.</Aviso>
          : <Aprobar key={clave} ocupado={ocupado} enviar={comentario => firma.mutate({ plan: revisado, comentario })} />)}
      </>}
    </>}
  </main>
}

function Aprobar({ ocupado, enviar }: { ocupado: boolean; enviar: (comentario: string) => void }) {
  const [comentario, setComentario] = useState('')
  const [confirmado, setConfirmado] = useState(false)
  return <form className="grid gap-4 rounded-2xl border border-border bg-card p-5" onSubmit={e => {
    e.preventDefault()
    if (!ocupado && confirmado && comentario.trim()) enviar(comentario.trim())
  }}>
    <h2 className="text-lg font-semibold">Aprobación institucional</h2>
    <label className="grid gap-2">Comentario de aprobación
      <Textarea required maxLength={500} disabled={ocupado} value={comentario} onChange={e => setComentario(e.target.value)} />
    </label>
    <label className="flex items-start gap-2">
      <input className="mt-1" type="checkbox" required disabled={ocupado} checked={confirmado} onChange={e => setConfirmado(e.target.checked)} />
      No preparé este plan y verifiqué el manifiesto, los controles, la conciliación y el hash.
    </label>
    <Button className="justify-self-end" type="submit" disabled={ocupado || !confirmado || !comentario.trim()}>{ocupado ? 'Aprobando…' : 'Aprobar plan'}</Button>
  </form>
}
