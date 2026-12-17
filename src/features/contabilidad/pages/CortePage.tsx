import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { PERMISOS, useAuthStore, usePermisos } from '@/features/auth'
import { errorCorte, prepararCorte } from '@/features/contabilidad/api/corte.api'
import { estadosCorte, type Manifiesto } from '@/features/contabilidad/api/corte.contract'
import { ManifiestoCorte } from '@/features/contabilidad/components/ManifiestoCorte'
import { PrepararCorte } from '@/features/contabilidad/components/PrepararCorte'
import { Aviso, Button } from '@/shared/ui'

export function CortePage() {
  const permisos = usePermisos()
  const usuario = useAuthStore(s => s.user)
  const preparar = permisos.includes(PERMISOS.cortePreparar)
  const aprobar = permisos.includes(PERMISOS.corteAprobar)
  if (!usuario || (!preparar && !aprobar)) return <Aviso tono="error">No tienes permiso para gestionar el corte.</Aviso>

  return <main className="mx-auto grid w-full max-w-6xl gap-5">
    <header className="grid gap-2">
      <p className="text-sm font-medium text-muted-foreground">Contabilidad · E2-01</p>
      <h1 className="text-3xl font-bold tracking-tight text-heading">Corte y reclasificación contable</h1>
      <p className="max-w-3xl text-muted-foreground">Prepara el manifiesto para que otro contador autorizado lo revise en la bandeja de aprobaciones.</p>
    </header>
    {aprobar && <Button asChild className="justify-self-start" variant="outline"><Link to="/aprobaciones">Ir a aprobaciones</Link></Button>}
    {preparar && <Preparacion key={[usuario.idUsuario, usuario.idOrganizacion, usuario.idAgencia].join('/')} />}
  </main>
}

function Preparacion() {
  const [borrador, setBorrador] = useState<Manifiesto>()
  const [formulario, setFormulario] = useState(0)
  const cache = useQueryClient()
  const alta = useMutation({
    mutationFn: prepararCorte,
    retry: false,
    onSuccess: () => cache.invalidateQueries({ queryKey: ['aprobaciones'] }),
  })
  const solicitud = alta.data

  function nuevoPlan() {
    alta.reset()
    setBorrador(undefined)
    setFormulario(numero => numero + 1)
  }

  return <>
    <PrepararCorte key={formulario} visible={!borrador} revisar={setBorrador} />
    {borrador && <>
      {solicitud ? <Aviso>
        <p>Solicitud #{solicitud.idSolicitud}. {estadosCorte[solicitud.estado]}</p>
        <p>ID del plan: <code className="break-all">{solicitud.idPlan}</code></p>
        <p>Hash del plan (SHA-256): <code className="break-all">{solicitud.hashPlan}</code></p>
      </Aviso> : <Aviso>Revisa los importes y las evidencias. Al confirmar, se congela el manifiesto y se registra la solicitud de aprobación.</Aviso>}
      <ManifiestoCorte datos={borrador} />
      {alta.isError && <Aviso tono="error">{errorCorte(alta.error, true)}</Aviso>}
      <div className="flex flex-wrap justify-end gap-3">
        {(solicitud || alta.isError) && <Button variant="outline" onClick={nuevoPlan}>Preparar otro plan</Button>}
        {solicitud ? <Button asChild><Link to={`/aprobaciones/${solicitud.idSolicitud}`}>Ver solicitud en aprobaciones</Link></Button> : <>
          {alta.isIdle && <Button variant="outline" onClick={() => setBorrador(undefined)}>Volver a editar</Button>}
          <Button disabled={alta.isPending} onClick={() => alta.mutate(borrador)}>
            {alta.isPending ? 'Preparando…' : alta.isError ? 'Reintentar preparación' : 'Confirmar preparación'}
          </Button>
        </>}
      </div>
    </>}
  </>
}
