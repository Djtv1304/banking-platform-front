import { useState } from 'react'
import { Check, X } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, DialogoConfirmacion, InsigniaEstado } from '@/shared/ui'
import { mensajeErrorCaja, mensajeErrorCierre, mensajeErrorDotacionSupervisor, solicitudDeOtroSupervisor } from '@/features/caja/api/caja.api'
import type { SolicitudDevolucion, SolicitudDotacion } from '@/features/caja/api/caja.contract'
import { estadoVentanillas } from '@/features/caja/components/EstadoVentanillas'
import { EncabezadoBandeja, type ResultadoBandeja } from '@/features/caja/components/EncabezadoBandeja'
import { TablaPiezas } from '@/features/caja/components/TablaPiezas'
import { useConfirmarDevolucion, useConfirmarDotacion, useDevolucionesPorJornada, useRechazarDotacion, useSolicitudesPorJornada } from '@/features/caja/hooks/useCaja'
import { useVentanillasAbiertas } from '@/features/caja/hooks/useVentanillasAbiertas'
import { motivoSinAcciones, pendientesPorConfirmar, TEXTO_SIN_ACCIONES, type SinAcciones } from '@/features/caja/lib/dotacion'
import { etiquetaTipoDotacion, formatearFechaHora, formatearMonto } from '@/features/caja/lib/formato'

const SIN_CONFIRMAR = 'No pudimos saber si la operación quedó hecha. Actualiza la lista y revisa antes de volver a intentarlo.'

type Accion =
  | { tipo: 'confirmar'; solicitud: SolicitudDotacion }
  | { tipo: 'rechazar'; solicitud: SolicitudDotacion }
  | { tipo: 'recibir'; idJornada: number; devolucion: SolicitudDevolucion }

const montoDevolucion = ({ monto }: SolicitudDevolucion) => (monto == null ? 'el efectivo' : formatearMonto(monto))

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
  const ventanillas = useVentanillasAbiertas()
  const { jornadas: listaJornadas, valores, nombreBoveda, ventanilla } = ventanillas
  const solicitudes = useSolicitudesPorJornada(listaJornadas)
  const confirmar = useConfirmarDotacion()
  const rechazar = useRechazarDotacion()
  const devolucionesPorJornada = useDevolucionesPorJornada(listaJornadas)
  const recibir = useConfirmarDevolucion()
  const [accion, setAccion] = useState<Accion | null>(null)
  const [resultado, setResultado] = useState<ResultadoBandeja | null>(null)
  const [ajenas, setAjenas] = useState<ReadonlyMap<number, SinAcciones>>(new Map())

  const pendientes = pendientesPorConfirmar(solicitudes.map((consulta) => consulta.data))
  const fallidas = solicitudes.filter((consulta) => consulta.isError)
  const cargandoSolicitudes = solicitudes.some((consulta) => consulta.isPending)
  const devoluciones = devolucionesPorJornada.flatMap((consulta) => (consulta.data?.solicitudes ?? []).map((devolucion) => ({ idJornada: consulta.data!.idJornada, devolucion })))
  const devolucionesFallidas = devolucionesPorJornada.filter((consulta) => consulta.isError)
  const procesando = confirmar.isPending || rechazar.isPending || recibir.isPending

  const resolver = async (motivo?: string) => {
    if (!accion) return
    if (accion.tipo === 'recibir') {
      try {
        const registrada = await recibir.mutateAsync({ idJornada: accion.idJornada, solicitud: accion.devolucion })
        const alerta = registrada.superaLimiteMaximo ? ' La bóveda superó su límite máximo.' : ''
        setResultado({ tono: 'info', texto: `Recibiste ${montoDevolucion(accion.devolucion)} de ${ventanilla(accion.idJornada)}.${alerta}` })
      } catch (error) {
        setResultado({ tono: 'error', texto: mensajeErrorCierre(error, 'recibir devoluciones', SIN_CONFIRMAR) })
      }
      setAccion(null)
      return
    }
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
    const estado = estadoVentanillas(ventanillas)
    if (estado) return estado
    if (cargandoSolicitudes) return <Cargando texto="Cargando las solicitudes…" />
    return (
      <>
        {fallidas.length > 0 && (
          <Aviso tono="error">
            No pudimos cargar las solicitudes de {fallidas.length === 1 ? 'una ventanilla' : `${fallidas.length} ventanillas`}.{' '}
            {mensajeErrorCaja(fallidas[0].error, 'consultar las solicitudes de dotación')}
          </Aviso>
        )}
        {devolucionesFallidas.length > 0 && (
          <Aviso tono="error">
            No pudimos cargar las devoluciones de {devolucionesFallidas.length === 1 ? 'una ventanilla' : `${devolucionesFallidas.length} ventanillas`}.{' '}
            {mensajeErrorCierre(devolucionesFallidas[0].error, 'consultar las devoluciones de caja')}
          </Aviso>
        )}
        {pendientes.length + devoluciones.length === 0 && fallidas.length < listaJornadas.length && <Aviso>No hay dotaciones ni devoluciones por confirmar.</Aviso>}
        {pendientes.length + devoluciones.length > 0 && (
          <ul className="flex flex-col gap-4">
            {devoluciones.map(({ idJornada, devolucion }) => (
              <li key={devolucion.clave} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-heading">
                      {ventanilla(idJornada)} · {montoDevolucion(devolucion)}
                    </h2>
                    <p className="text-sm text-muted-foreground">Entra a {nombreBoveda(devolucion.datos.idBovedaDestino)}</p>
                  </div>
                  <InsigniaEstado tono="advertencia">{devolucion.datos.idCuadreCaja == null ? 'Devolución parcial' : 'Devolución al cuadre'}</InsigniaEstado>
                </div>
                <TablaPiezas titulo="Piezas devueltas" desglose={devolucion.datos.desglose} valores={valores} />
                {devolucion.datos.observacion && <p className="text-sm text-muted-foreground">Observación: {devolucion.datos.observacion}</p>}
                <Button size="sm" disabled={procesando} onClick={() => setAccion({ tipo: 'recibir', idJornada, devolucion })} className="w-fit">
                  <Check />
                  Confirmar que lo recibí
                </Button>
              </li>
            ))}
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
        titulo="Dotaciones y devoluciones por confirmar"
        descripcion="Efectivo que piden los cajeros de tu agencia (confírmalo cuando lo entregues) y el que devuelven a la bóveda al cuadrar (confírmalo cuando lo recibas). Solo puedes resolver lo que el cajero te asignó."
        resultado={resultado}
        onActualizar={() => setResultado(null)}
      />
      {contenido}

      <DialogoConfirmacion
        abierto={accion?.tipo === 'recibir'}
        onAbiertoChange={(abierto) => !abierto && setAccion(null)}
        titulo="Confirmar devolución"
        descripcion={
          accion?.tipo === 'recibir'
            ? `Confirmas que recibiste ${montoDevolucion(accion.devolucion)} de ${ventanilla(accion.idJornada)}. El efectivo sale de la ventanilla y entra a la bóveda.`
            : ''
        }
        textoConfirmar="Confirmar que lo recibí"
        onConfirmar={() => resolver()}
        procesando={recibir.isPending}
      />
      <DialogoConfirmacion
        abierto={accion?.tipo === 'confirmar'}
        onAbiertoChange={(abierto) => !abierto && setAccion(null)}
        titulo="Confirmar entrega"
        descripcion={
          accion?.tipo === 'confirmar'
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
        descripcion={accion?.tipo === 'rechazar' ? `El cajero de ${ventanilla(accion.solicitud.idJornada)} verá el motivo y podrá pedir otra.` : ''}
        textoConfirmar="Rechazar"
        destructiva
        motivo={{ obligatorio: true, minimo: 5 }}
        onConfirmar={(motivo) => resolver(motivo)}
        procesando={rechazar.isPending}
      />
    </div>
  )
}
