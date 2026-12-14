import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'

import { consultarListaCierre, descargarCertificadoCierre, solicitarCierre } from '@/features/cuenta/api/cierre.api'
import { Badge, Button, Cargando, ErrorApi } from '@/shared/ui'

const estados = { Cumple: 'Cumple', Impide: 'Pendiente', NoVerificable: 'Por verificar' }

interface DatosCierre {
  idCuenta: number
  agencia: string
  cerrada: boolean
  puedeSolicitar: boolean
  puedeConsultarTarjetas: boolean
  puedeRetirar: boolean
  verRetenciones?: () => void
}

export function CierreCuenta({
  idCuenta, agencia, cerrada, puedeSolicitar, puedeConsultarTarjetas, puedeRetirar, verRetenciones,
}: DatosCierre) {
  const cache = useQueryClient()
  const [motivo, setMotivo] = useState('')
  const clave = ['cuentas', 'cierre', idCuenta, agencia]
  const lista = useQuery({ queryKey: clave, queryFn: () => consultarListaCierre(idCuenta), enabled: !cerrada })
  const solicitud = useMutation({
    mutationFn: () => solicitarCierre(idCuenta, motivo.trim()),
    onSuccess: async () => {
      setMotivo('')
      await cache.invalidateQueries({ queryKey: clave })
    },
    onError: () => void cache.invalidateQueries({ queryKey: clave }),
  })
  const certificado = useMutation({ mutationFn: () => descargarCertificadoCierre(idCuenta) })
  const habilitado = puedeSolicitar && lista.data?.puedeCerrar && !lista.isFetching && !solicitud.data

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5" aria-label="Cierre de cuenta">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-heading">Cierre de cuenta</h2>
        {!cerrada && <Button variant="outline" disabled={lista.isFetching} onClick={() => void lista.refetch()}>Actualizar requisitos</Button>}
      </div>
      {cerrada ? (
        <>
          <Button onClick={() => certificado.mutate()} disabled={certificado.isPending}>Descargar certificado de cierre</Button>
          {certificado.isError && <ErrorApi error={certificado.error} />}
        </>
      ) : (
        <>
          {lista.isPending && <Cargando texto="Consultando requisitos de cierre…" />}
          {lista.isError && <ErrorApi error={lista.error} />}
          {lista.isSuccess && (
            <ul className="divide-y divide-border">
              {lista.data.verificaciones.map(({ codigo, resultado, detalle }) => (
                <li key={codigo} className="flex flex-wrap items-center gap-3 py-3">
                  <Badge variant={resultado === 'Cumple' ? 'secondary' : 'outline'}>{estados[resultado]}</Badge>
                  <span>{detalle}</span>
                  {resultado === 'Impide' && codigo === 'saldoCero' && puedeRetirar && <Link className="text-link underline" to="/caja/retiros">Ir a retiros</Link>}
                  {resultado === 'Impide' && codigo === 'sinTarjetasVivas' && puedeConsultarTarjetas && <Link className="text-link underline" to="/tarjetas">Consultar tarjetas</Link>}
                  {resultado === 'Impide' && codigo === 'sinRetencionesActivas' && verRetenciones && <Button size="sm" variant="link" onClick={verRetenciones}>Ver retenciones</Button>}
                </li>
              ))}
            </ul>
          )}
          {solicitud.isError && <ErrorApi error={solicitud.error} />}
          {solicitud.data && <p role="status">Solicitud <Link className="text-link underline" to={`/aprobaciones/${solicitud.data.idSolicitud}`}>#{solicitud.data.idSolicitud}</Link> enviada a aprobación.</p>}
          {habilitado && (
            <form className="space-y-3" onSubmit={evento => {
              evento.preventDefault()
              if (motivo.trim() && !solicitud.isPending) solicitud.mutate()
            }}>
              <label className="grid gap-2 font-medium">
                Motivo de cierre
                <textarea className="rounded-lg border border-border bg-field p-3" rows={2} maxLength={300} required value={motivo} onChange={evento => setMotivo(evento.target.value)} />
              </label>
              <Button type="submit" disabled={!motivo.trim() || solicitud.isPending}>Solicitar cierre</Button>
            </form>
          )}
        </>
      )}
    </section>
  )
}
