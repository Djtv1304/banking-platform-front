import { ErrorApi } from '@/shared/ui/error-api'
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { PERMISOS, useAuthStore, usePermisos } from '@/features/auth'
import { errorCorte, prepararCorte } from '@/features/contabilidad/api/corte.api'
import { estadosCorte, type PreparacionCorte } from '@/features/contabilidad/api/corte.contract'
import { ContextoReclasificacion } from '@/features/contabilidad/components/PrepararCorte'
import { Aviso, Button } from '@/shared/ui'

export function CortePage() {
  const permisos = usePermisos()
  if (!permisos.includes(PERMISOS.corteAcceder)) return <Aviso tono="error">No tienes permiso para gestionar el corte.</Aviso>

  return <main className="mx-auto grid w-full max-w-6xl gap-5">
    <header className="grid gap-2">
      <p className="text-sm font-medium text-muted-foreground">Contabilidad · E2-01</p>
      <h1 className="text-3xl font-bold tracking-tight text-heading">Corte y reclasificación contable</h1>
      <p className="max-w-3xl text-muted-foreground">Prepara el manifiesto para que otro contador autorizado lo revise en la bandeja de aprobaciones.</p>
    </header>
    <ReclasificacionCorte />
  </main>
}

export function ReclasificacionCorte() {
  const permisos = usePermisos()
  const usuario = useAuthStore(s => s.user)
  if (!usuario) return null

  const preparar = permisos.includes(PERMISOS.cortePreparar)
  const aprobar = permisos.includes(PERMISOS.corteAprobar)
  const supervisar = usuario.roles.includes('ADMIN')
  const alcance = [usuario.idUsuario, usuario.idOrganizacion, usuario.idAgencia].join('/')

  return <div className="grid gap-5">
    {aprobar && <Button asChild className="justify-self-start" variant="outline"><Link to="/aprobaciones">Ir a aprobaciones</Link></Button>}
    {supervisar && <Button asChild className="justify-self-start" variant="outline"><Link to="/aprobaciones?bandeja=historial">Historial de aprobaciones</Link></Button>}
    {preparar && <Preparacion key={alcance} alcance={alcance} />}
    {supervisar && !preparar && <ContextoReclasificacion alcance={alcance} />}
  </div>
}

function Preparacion({ alcance }: { alcance: string }) {
  const [borrador, setBorrador] = useState<{ entrada: PreparacionCorte; clave: string }>()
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
    void cache.invalidateQueries({ queryKey: ['corte-e201', alcance] })
  }

  return <>
    <ContextoReclasificacion key={formulario} alcance={alcance} visible={!borrador} borrador={borrador?.entrada}
      revisar={entrada => setBorrador({ entrada, clave: crypto.randomUUID() })} />
    {borrador && <>
      {solicitud ? <Aviso>
        <p>Solicitud #{solicitud.idSolicitud}. {estadosCorte[solicitud.estado]}</p>
        <p>ID del plan: <code className="break-all">{solicitud.idPlan}</code></p>
        <p>Hash del plan (SHA-256): <code className="break-all">{solicitud.hashPlan}</code></p>
      </Aviso> : <Aviso>Revisa los importes y las evidencias. Al confirmar, se congela el manifiesto y se registra la solicitud de aprobación.</Aviso>}
      {alta.isError && <ErrorApi error={alta.error} mensaje={errorCorte(alta.error, true)} />}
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
