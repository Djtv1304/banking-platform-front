import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { translate } from '@/shared/i18n/catalog'
import type { Language } from '@/shared/i18n/language-store'
import { useState } from 'react'
import { Check, X } from 'lucide-react'

import { AvisoReemplazo, hasAnyRole, useAuthStore, useEncargosVigentes } from '@/features/auth'
import { CAJA_ROLES } from '@/features/caja/lib/acceso'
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

const montoDevolucion = ({ monto }: SolicitudDevolucion, language: Language) => (monto == null ? translate(language, "el efectivo") : formatearMonto(monto, language))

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
  const t = useTranslate()
  const language = useLanguage()
  const known = useTranslateKnown()
  const ventanillas = useVentanillasAbiertas()
  const { jornadas: listaJornadas, valores, nombreBoveda, ventanilla } = ventanillas
  const roles = useAuthStore((s) => s.user?.roles)
  const { acciones: delegadas } = useEncargosVigentes()
  const propio = hasAnyRole(roles ?? [], CAJA_ROLES.confirmarDotacion)
  const puedeConfirmar = propio || delegadas.has('caja.dotacion.confirmar')
  const puedeRechazar = propio || delegadas.has('caja.dotacion.rechazar')
  const puedeRecibir = propio || delegadas.has('caja.devolucion.confirmar')
  const solicitudes = useSolicitudesPorJornada(puedeConfirmar || puedeRechazar ? listaJornadas : [])
  const confirmar = useConfirmarDotacion()
  const rechazar = useRechazarDotacion()
  const devolucionesPorJornada = useDevolucionesPorJornada(puedeRecibir ? listaJornadas : [])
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
        const excede = registrada.superaLimiteMaximo
        setResultado({ tono: 'info', texto: language => translate(language, "Recibiste {monto} de {ventanilla}.", { monto: montoDevolucion(accion.devolucion, language), ventanilla: ventanilla(accion.idJornada, language) }) + (excede ? " " + translate(language, "La bóveda superó su límite máximo.") : "") })
      } catch (error) {
        setResultado({ tono: 'error', texto: language => mensajeErrorCierre(error, 'recibir devoluciones', SIN_CONFIRMAR, language) })
      }
      setAccion(null)
      return
    }
    const { solicitud } = accion
    try {
      if (accion.tipo === 'confirmar') {
        const dotacion = await confirmar.mutateAsync(solicitud.idSolicitud)
        const bajoMinimo = dotacion.bovedaBajoMinimo
        setResultado({ tono: 'info', texto: language => translate(language, "Entrega confirmada: {monto} a {ventanilla}.", { monto: formatearMonto(solicitud.monto, language), ventanilla: ventanilla(solicitud.idJornada, language) }) + (bajoMinimo ? " " + translate(language, "La bóveda quedó bajo su mínimo.") : "") })
      } else {
        await rechazar.mutateAsync({ idSolicitud: solicitud.idSolicitud, motivo: motivo ?? '' })
        setResultado({ tono: 'info', texto: language => translate(language, "Solicitud de {ventanilla} rechazada.", { ventanilla: ventanilla(solicitud.idJornada, language) }) })
      }
    } catch (error) {
      const que = accion.tipo === 'confirmar' ? 'confirmar dotaciones' : 'rechazar dotaciones'
      if (solicitudDeOtroSupervisor(error)) {
        const motivoAjena: SinAcciones = toApiError(error).code === 'DOBLE_CUSTODIA' ? 'propia' : 'otro-supervisor'
        setAjenas((previas) => new Map(previas).set(solicitud.idSolicitud, motivoAjena))
      }
      setResultado({ tono: 'error', texto: language => mensajeErrorDotacionSupervisor(error, que, SIN_CONFIRMAR, language) })
    }
    setAccion(null)
  }

  const contenido = (() => {
    const estado = estadoVentanillas(ventanillas, language)
    if (estado) return estado
    if (cargandoSolicitudes) return <Cargando texto={t("Cargando las solicitudes…")} />
    return (
      <>
        {fallidas.length > 0 && (
          <Aviso tono="error">
            {fallidas.length === 1 ? t("No pudimos cargar las solicitudes de una ventanilla.") : t("No pudimos cargar las solicitudes de {cantidad} ventanillas.", { cantidad: fallidas.length })}{' '}
            {mensajeErrorCaja(fallidas[0].error, 'consultar las solicitudes de dotación', false, language)}
          </Aviso>
        )}
        {devolucionesFallidas.length > 0 && (
          <Aviso tono="error">
            {devolucionesFallidas.length === 1 ? t("No pudimos cargar las devoluciones de una ventanilla.") : t("No pudimos cargar las devoluciones de {cantidad} ventanillas.", { cantidad: devolucionesFallidas.length })}{' '}
            {mensajeErrorCierre(devolucionesFallidas[0].error, 'consultar las devoluciones de caja', false, language)}
          </Aviso>
        )}
        {pendientes.length + devoluciones.length === 0 && fallidas.length < listaJornadas.length && <Aviso>{t("No hay dotaciones ni devoluciones por confirmar.")}</Aviso>}
        {pendientes.length + devoluciones.length > 0 && (
          <ul className="flex flex-col gap-4">
            {devoluciones.map(({ idJornada, devolucion }) => (
              <li key={devolucion.clave} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-heading">
                      {ventanilla(idJornada, language)} · {montoDevolucion(devolucion, language)}
                    </h2>
                    <p className="text-sm text-muted-foreground">{t("Entra a {boveda}", { boveda: nombreBoveda(devolucion.datos.idBovedaDestino, language) })}</p>
                  </div>
                  <InsigniaEstado tono="advertencia">{devolucion.datos.idCuadreCaja == null ? t("Devolución parcial") : t("Devolución al cuadre")}</InsigniaEstado>
                </div>
                <TablaPiezas titulo={t("Piezas devueltas")} desglose={devolucion.datos.desglose} valores={valores} />
                {devolucion.datos.observacion && <p className="text-sm text-muted-foreground">{t("Observación")}: {devolucion.datos.observacion}</p>}
                <Button size="sm" disabled={procesando} onClick={() => setAccion({ tipo: 'recibir', idJornada, devolucion })} className="w-fit">
                  <Check />
                  {t("Confirmar que lo recibí")}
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
                        {ventanilla(solicitud.idJornada, language)} · {formatearMonto(solicitud.monto, language)}
                      </h2>
                      <p className="text-sm text-muted-foreground">
                        {formatearFechaHora(solicitud.fechaSolicitud, language)} · {t("Sale de {boveda}", { boveda: nombreBoveda(solicitud.idBoveda, language) })}
                      </p>
                    </div>
                    <InsigniaEstado tono="advertencia">{t("Dotación {tipo}", { tipo: etiquetaTipoDotacion(solicitud.tipoDotacion, language).toLowerCase() })}</InsigniaEstado>
                  </div>
                  <TablaPiezas titulo={t("Piezas solicitadas")} desglose={solicitud.desglose} valores={valores} />
                  {solicitud.observacion && <p className="text-sm text-muted-foreground">{t("Observación")}: {solicitud.observacion}</p>}
                  {sinAcciones ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <InsigniaEstado tono="neutro">{t("La resuelve otro supervisor")}</InsigniaEstado>
                      <p className="text-sm text-muted-foreground">{known(TEXTO_SIN_ACCIONES[sinAcciones])}</p>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {puedeConfirmar && <Button size="sm" disabled={procesando} onClick={() => setAccion({ tipo: 'confirmar', solicitud })}>
                        <Check />
                        {t("Confirmar entrega")}
                      </Button>}
                      {puedeRechazar && <Button variant="outline" size="sm" disabled={procesando} onClick={() => setAccion({ tipo: 'rechazar', solicitud })}>
                        <X />
                        {t("Rechazar")}
                      </Button>}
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
        titulo={t("Dotaciones y devoluciones por confirmar")}
        descripcion={t("Efectivo que piden los cajeros de tu agencia (confírmalo cuando lo entregues) y el que devuelven a la bóveda al cuadrar (confírmalo cuando lo recibas). Solo puedes resolver lo que el cajero te asignó.")}
        resultado={resultado}
        onActualizar={() => setResultado(null)}
      />
      {!propio && <AvisoReemplazo acciones={['caja.dotacion.confirmar', 'caja.dotacion.rechazar', 'caja.devolucion.confirmar']} />}
      {contenido}

      <DialogoConfirmacion
        abierto={accion?.tipo === 'recibir'}
        onAbiertoChange={(abierto) => !abierto && setAccion(null)}
        titulo={t("Confirmar devolución")}
        descripcion={
          accion?.tipo === 'recibir'
            ? t("Confirmas que recibiste {monto} de {ventanilla}. El efectivo sale de la ventanilla y entra a la bóveda.", { monto: montoDevolucion(accion.devolucion, language), ventanilla: ventanilla(accion.idJornada, language) })
            : ''
        }
        textoConfirmar={t("Confirmar que lo recibí")}
        onConfirmar={() => resolver()}
        procesando={recibir.isPending}
      />
      <DialogoConfirmacion
        abierto={accion?.tipo === 'confirmar'}
        onAbiertoChange={(abierto) => !abierto && setAccion(null)}
        titulo={t("Confirmar entrega")}
        descripcion={
          accion?.tipo === 'confirmar'
            ? t("Confirmas que entregaste {monto} a {ventanilla}. El efectivo sale de la bóveda y entra a la ventanilla.", { monto: formatearMonto(accion.solicitud.monto, language), ventanilla: ventanilla(accion.solicitud.idJornada, language) })
            : ''
        }
        textoConfirmar={t("Confirmar entrega")}
        onConfirmar={() => resolver()}
        procesando={confirmar.isPending}
      />
      <DialogoConfirmacion
        abierto={accion?.tipo === 'rechazar'}
        onAbiertoChange={(abierto) => !abierto && setAccion(null)}
        titulo={t("Rechazar dotación")}
        descripcion={accion?.tipo === 'rechazar' ? t("El cajero de {ventanilla} verá el motivo y podrá pedir otra.", { ventanilla: ventanilla(accion.solicitud.idJornada, language) }) : ''}
        textoConfirmar={t("Rechazar")}
        destructiva
        motivo={{ obligatorio: true, minimo: 5 }}
        onConfirmar={(motivo) => resolver(motivo)}
        procesando={rechazar.isPending}
      />
    </div>
  )
}
