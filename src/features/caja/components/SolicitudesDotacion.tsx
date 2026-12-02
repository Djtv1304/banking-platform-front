import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { HandCoins, RefreshCw } from 'lucide-react'

import { cn } from '@/shared/lib'
import { Aviso, Button, Cargando, InsigniaEstado } from '@/shared/ui'
import { mensajeErrorCaja } from '@/features/caja/api/caja.api'
import type { Jornada, SolicitudDotacion } from '@/features/caja/api/caja.contract'
import { SolicitarDotacionDialog } from '@/features/caja/components/SolicitarDotacionDialog'
import { CAJA_KEY, useAutorizadoresDotacion, useSolicitudesDotacion } from '@/features/caja/hooks/useCaja'
import { estadoSolicitud, tipoDotacionSiguiente } from '@/features/caja/lib/dotacion'
import { etiquetaTipoDotacion, formatearFechaHora, formatearMonto } from '@/features/caja/lib/formato'

/**
 * E7-02 · Solicitudes de dotación del cajero: las pide aquí y ve si el supervisor ya las confirmó o
 * rechazó. Al confirmarse, el efectivo aparece en «Efectivo recibido de la bóveda».
 */
export function SolicitudesDotacion({ jornada, dotacionesRecibidas }: { jornada: Jornada; dotacionesRecibidas: number | null }) {
  const cache = useQueryClient()
  const solicitudes = useSolicitudesDotacion(jornada.idJornadaCaja)
  const lista = solicitudes.data ?? []
  // Los nombres de los supervisores salen de la misma lista que se usa al pedir
  const autorizadores = useAutorizadoresDotacion(jornada.idJornadaCaja, lista.length > 0)
  const [abierto, setAbierto] = useState(false)
  const [enviada, setEnviada] = useState<SolicitudDotacion | null>(null)

  const nombre = (idUsuario: number) => autorizadores.data?.find((item) => item.idUsuario === idUsuario)?.nombreCompleto ?? 'Supervisor asignado'
  const actualizando = solicitudes.isFetching
  // Hasta saber cuántas dotaciones hay no se puede decidir si la siguiente es inicial
  const puedePedir = dotacionesRecibidas !== null && solicitudes.isSuccess
  const tipo = tipoDotacionSiguiente(dotacionesRecibidas ?? 0, lista)

  const actualizar = () => {
    setEnviada(null)
    void cache.invalidateQueries({ queryKey: [...CAJA_KEY, 'solicitudes-dotacion', jornada.idJornadaCaja] })
    void cache.invalidateQueries({ queryKey: [...CAJA_KEY, 'dotaciones', jornada.idJornadaCaja] })
  }

  return (
    <section aria-labelledby="jornada-solicitudes" className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="jornada-solicitudes" className="text-lg font-semibold text-heading">
          Solicitudes de dotación
        </h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" disabled={actualizando} onClick={actualizar}>
            <RefreshCw className={cn(actualizando && 'animate-spin')} />
            Actualizar
          </Button>
          <Button size="sm" disabled={!puedePedir} onClick={() => setAbierto(true)}>
            <HandCoins />
            Solicitar dotación
          </Button>
        </div>
      </div>

      {enviada && (
        <Aviso>
          Solicitud enviada por {formatearMonto(enviada.monto)}. {nombre(enviada.autorizadoPor)} debe confirmarla cuando te entregue el efectivo.
        </Aviso>
      )}

      {solicitudes.isPending ? (
        <Cargando texto="Cargando las solicitudes…" />
      ) : solicitudes.isError ? (
        <Aviso tono="error">
          {mensajeErrorCaja(solicitudes.error, 'consultar las solicitudes de dotación')}
          <Button variant="outline" size="sm" disabled={actualizando} onClick={() => void solicitudes.refetch()} className="w-fit">
            <RefreshCw className={cn(actualizando && 'animate-spin')} />
            Reintentar
          </Button>
        </Aviso>
      ) : lista.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aún no pides efectivo a la bóveda en esta jornada.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Solicitudes de dotación de la jornada</caption>
            <thead className="text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">Fecha y hora</th>
                <th scope="col" className="py-2 pr-4 font-medium">Tipo</th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">Monto</th>
                <th scope="col" className="py-2 pr-4 font-medium">Supervisor</th>
                <th scope="col" className="py-2 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((solicitud) => {
                const estado = estadoSolicitud(solicitud.estado)
                return (
                  <tr key={solicitud.idSolicitud} className="border-t border-border align-top">
                    <td className="py-2 pr-4 whitespace-nowrap">{formatearFechaHora(solicitud.fechaSolicitud)}</td>
                    <td className="py-2 pr-4">{etiquetaTipoDotacion(solicitud.tipoDotacion)}</td>
                    <td className="py-2 pr-4 text-right whitespace-nowrap tabular-nums">{formatearMonto(solicitud.monto)}</td>
                    <td className="py-2 pr-4">{nombre(solicitud.autorizadoPor)}</td>
                    <td className="py-2">
                      <InsigniaEstado tono={estado.tono}>{estado.texto}</InsigniaEstado>
                      {solicitud.motivo && <p className="mt-1 text-muted-foreground">Motivo: {solicitud.motivo}</p>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {puedePedir && (
        <SolicitarDotacionDialog
          jornada={jornada}
          tipoDotacion={tipo}
          open={abierto}
          onCerrar={() => setAbierto(false)}
          onEnviada={(solicitud) => {
            setAbierto(false)
            setEnviada(solicitud)
          }}
        />
      )}
    </section>
  )
}
