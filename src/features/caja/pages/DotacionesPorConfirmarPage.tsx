import { useState } from 'react'
import { Check, X } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, DialogoConfirmacion, InsigniaEstado } from '@/shared/ui'
import { mensajeErrorCaja, mensajeErrorDotacionSupervisor, solicitudDeOtroSupervisor } from '@/features/caja/api/caja.api'
import type { SolicitudDotacion } from '@/features/caja/api/caja.contract'
import { ErrorBloque } from '@/features/caja/components/Bloques'
import { EncabezadoBandeja, type ResultadoBandeja } from '@/features/caja/components/EncabezadoBandeja'
import { TablaPiezas } from '@/features/caja/components/TablaPiezas'
import { useConfirmarDotacion, useRechazarDotacion, useSolicitudesPorJornada } from '@/features/caja/hooks/useCaja'
import { useVentanillasAbiertas } from '@/features/caja/hooks/useVentanillasAbiertas'
import { motivoSinAcciones, pendientesPorConfirmar, TEXTO_SIN_ACCIONES, type SinAcciones } from '@/features/caja/lib/dotacion'
import { etiquetaTipoDotacion, formatearFechaHora, formatearMonto } from '@/features/caja/lib/formato'

const SIN_CONFIRMAR = 'No pudimos saber si la operación quedó hecha. Actualiza la lista y revisa antes de volver a intentarlo.'

type Accion = { tipo: 'confirmar' | 'rechazar'; solicitud: SolicitudDotacion }

/**
 * E7-02 paso 2 · El supervisor ve las dotaciones que piden los cajeros de su agencia y confirma la
 * entrega del efectivo o la rechaza con un motivo. Solo puede resolver las que el cajero le asignó: el
 * backend lo valida. La sesión trae el id de WorkOS y la solicitud el id interno del supervisor, así que no
 * se comparan: cada solicitud trae `asignadaAMi`, que calcula el backend. Con `false` la fila se muestra sin
 * acciones; con `true` o sin el campo (backend anterior) se ofrecen y el backend decide. Cuando responde que
 * la solicitud es de otro supervisor (o del propio solicitante), la fila también deja de ofrecerlas: esa
 * asignación no cambia. Se recuerda solo mientras la página está abierta. Tras cualquier respuesta la lista
 * se vuelve a pedir.
 */
export function DotacionesPorConfirmarPage() {
  const { consulta: jornadas, jornadas: listaJornadas, valores, nombreBoveda, ventanilla } = useVentanillasAbiertas()
  const solicitudes = useSolicitudesPorJornada(listaJornadas)
  const confirmar = useConfirmarDotacion()
  const rechazar = useRechazarDotacion()
  const [accion, setAccion] = useState<Accion | null>(null)
  const [resultado, setResultado] = useState<ResultadoBandeja | null>(null)
  const [ajenas, setAjenas] = useState<ReadonlyMap<number, SinAcciones>>(new Map())

  const pendientes = pendientesPorConfirmar(solicitudes.map((consulta) => consulta.data))
  const fallidas = solicitudes.filter((consulta) => consulta.isError)
  const cargandoSolicitudes = solicitudes.some((consulta) => consulta.isPending)
  const procesando = confirmar.isPending || rechazar.isPending

  const resolver = async (motivo?: string) => {
    if (!accion) return
    const { solicitud } = accion
    try {
      if (accion.tipo === 'confirmar') {
        const dotacion = await confirmar.mutateAsync(solicitud.idSolicitud)
        const alerta = dotacion.bovedaBajoMinimo ? ' La bóveda quedó bajo su mínimo.' : ''
        setResultado({ tono: 'info', texto: `Entrega confirmada: ${formatearMonto(solicitud.monto)} a ${ventanilla(solicitud.idJornada)}.${alerta}` })
      } else {
        await rechazar.mutateAsync({ idSolicitud: solicitud.idSolicitud, motivo: motivo ?? '' })
        setResultado({ tono: 'info', texto: `Solicitud de ${ventanilla(solicitud.idJornada)} rechazada.` })
      }
    } catch (error) {
      const que = accion.tipo === 'confirmar' ? 'confirmar dotaciones' : 'rechazar dotaciones'
      if (solicitudDeOtroSupervisor(error)) {
        const motivoAjena: SinAcciones = toApiError(error).code === 'DOBLE_CUSTODIA' ? 'propia' : 'otro-supervisor'
        setAjenas((previas) => new Map(previas).set(solicitud.idSolicitud, motivoAjena))
      }
      setResultado({ tono: 'error', texto: mensajeErrorDotacionSupervisor(error, que, SIN_CONFIRMAR) })
    }
    setAccion(null)
  }

  const contenido = (() => {
    if (jornadas.isPending) return <Cargando texto="Buscando las jornadas abiertas…" />
    if (jornadas.isError) {
      return <ErrorBloque error={jornadas.error} que="consultar las jornadas de caja" cargando={jornadas.isFetching} reintentar={() => void jornadas.refetch()} />
    }
    if (listaJornadas.length === 0) return <Aviso>No hay jornadas de caja abiertas en tu agencia.</Aviso>
    if (cargandoSolicitudes) return <Cargando texto="Cargando las solicitudes…" />
    return (
      <>
        {fallidas.length > 0 && (
          <Aviso tono="error">
            No pudimos cargar las solicitudes de {fallidas.length === 1 ? 'una ventanilla' : `${fallidas.length} ventanillas`}.{' '}
            {mensajeErrorCaja(fallidas[0].error, 'consultar las solicitudes de dotación')}
          </Aviso>
        )}
        {pendientes.length === 0 ? (
          fallidas.length < listaJornadas.length && <Aviso>No hay dotaciones por confirmar.</Aviso>
        ) : (
          <ul className="flex flex-col gap-4">
            {pendientes.map((solicitud) => {
              const sinAcciones = motivoSinAcciones(solicitud, ajenas.get(solicitud.idSolicitud))
              return (
                <li key={solicitud.idSolicitud} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold text-heading">
                        {ventanilla(solicitud.idJornada)} · {formatearMonto(solicitud.monto)}
                      </h2>
                      <p className="text-sm text-muted-foreground">
                        {formatearFechaHora(solicitud.fechaSolicitud)} · Sale de {nombreBoveda(solicitud.idBoveda)}
                      </p>
                    </div>
                    <InsigniaEstado tono="advertencia">{`Dotación ${etiquetaTipoDotacion(solicitud.tipoDotacion).toLowerCase()}`}</InsigniaEstado>
                  </div>
                  <TablaPiezas titulo="Piezas solicitadas" desglose={solicitud.desglose} valores={valores} />
                  {solicitud.observacion && <p className="text-sm text-muted-foreground">Observación: {solicitud.observacion}</p>}
                  {sinAcciones ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <InsigniaEstado tono="neutro">La resuelve otro supervisor</InsigniaEstado>
                      <p className="text-sm text-muted-foreground">{TEXTO_SIN_ACCIONES[sinAcciones]}</p>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" disabled={procesando} onClick={() => setAccion({ tipo: 'confirmar', solicitud })}>
                        <Check />
                        Confirmar entrega
                      </Button>
                      <Button variant="outline" size="sm" disabled={procesando} onClick={() => setAccion({ tipo: 'rechazar', solicitud })}>
                        <X />
                        Rechazar
                      </Button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </>
    )
  })()

  return (
    <div className="flex flex-col gap-8">
      <EncabezadoBandeja
        titulo="Dotaciones por confirmar"
        descripcion="Efectivo que piden los cajeros de tu agencia. Confírmalo cuando lo entregues en la ventanilla. Solo puedes resolver las que el cajero te asignó."
        resultado={resultado}
        onActualizar={() => setResultado(null)}
      />
      {contenido}

      <DialogoConfirmacion
        abierto={accion?.tipo === 'confirmar'}
        onAbiertoChange={(abierto) => !abierto && setAccion(null)}
        titulo="Confirmar entrega"
        descripcion={
          accion
            ? `Confirmas que entregaste ${formatearMonto(accion.solicitud.monto)} a ${ventanilla(accion.solicitud.idJornada)}. El efectivo sale de la bóveda y entra a la ventanilla.`
            : ''
        }
        textoConfirmar="Confirmar entrega"
        onConfirmar={() => resolver()}
        procesando={confirmar.isPending}
      />
      <DialogoConfirmacion
        abierto={accion?.tipo === 'rechazar'}
        onAbiertoChange={(abierto) => !abierto && setAccion(null)}
        titulo="Rechazar dotación"
        descripcion={accion ? `El cajero de ${ventanilla(accion.solicitud.idJornada)} verá el motivo y podrá pedir otra.` : ''}
        textoConfirmar="Rechazar"
        destructiva
        motivo={{ obligatorio: true, minimo: 5 }}
        onConfirmar={(motivo) => resolver(motivo)}
        procesando={rechazar.isPending}
      />
    </div>
  )
}
