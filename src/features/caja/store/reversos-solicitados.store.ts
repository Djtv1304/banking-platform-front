import { create } from 'zustand'

/**
 * E7-08 · Reversos pedidos en esta sesión, por transacción original. La original sigue Completada hasta que
 * otra persona aprueba la solicitud, y ni CAJ-12 ni TRX-02 lo dicen: sin esto, «Reversar» volvería a salir.
 * Al recargar se olvida y el backend responde 409 SOLICITUD_YA_PENDIENTE si ya hay una.
 */
const useReversosSolicitados = create<{ solicitudes: ReadonlyMap<number, number> }>(() => ({ solicitudes: new Map() }))

export const solicitudReverso = (idTransaccion: number) => useReversosSolicitados.getState().solicitudes.get(idTransaccion)

/** El número de la solicitud pendiente de esta transacción, si se pidió en esta sesión */
export const useSolicitudReverso = (idTransaccion: number) => useReversosSolicitados((estado) => estado.solicitudes.get(idTransaccion))

export const marcarReversoSolicitado = (idTransaccion: number, idSolicitud: number) =>
  useReversosSolicitados.setState((estado) => ({ solicitudes: new Map(estado.solicitudes).set(idTransaccion, idSolicitud) }))

export const olvidarReversosSolicitados = () => useReversosSolicitados.setState({ solicitudes: new Map() })
