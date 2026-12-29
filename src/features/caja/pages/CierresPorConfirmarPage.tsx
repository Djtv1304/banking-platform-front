import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { translate } from '@/shared/i18n/catalog'
import type { Language } from '@/shared/i18n/language-store'
import { useState } from 'react'
import { Check } from 'lucide-react'

import { AvisoReemplazo, hasAnyRole, useAuthStore, useEncargosVigentes } from '@/features/auth'
import { CAJA_ROLES } from '@/features/caja/lib/acceso'
import { Aviso, Button, Cargando, DialogoConfirmacion, InsigniaEstado } from '@/shared/ui'
import { mensajeErrorCierre } from '@/features/caja/api/caja.api'
import type { Cuadre, SolicitudDevolucion } from '@/features/caja/api/caja.contract'
import { Dato } from '@/features/caja/components/Bloques'
import { estadoVentanillas } from '@/features/caja/components/EstadoVentanillas'
import { EncabezadoBandeja, type ResultadoBandeja } from '@/features/caja/components/EncabezadoBandeja'
import { TablaPiezas } from '@/features/caja/components/TablaPiezas'
import { useAutorizarCuadre, useCierresPorJornada, useConfirmarDevolucion } from '@/features/caja/hooks/useCaja'
import { useVentanillasAbiertas } from '@/features/caja/hooks/useVentanillasAbiertas'
import { cierresPorResolver, estadoCuadre, textoDiferencia } from '@/features/caja/lib/cuadre'
import { formatearMonto } from '@/features/caja/lib/formato'

const SIN_CONFIRMAR = 'No pudimos saber si la operación quedó hecha. Actualiza la lista y revisa antes de volver a intentarlo.'

type Accion = { tipo: 'autorizar'; idJornada: number; cuadre: Cuadre } | { tipo: 'recibir'; idJornada: number; solicitud: SolicitudDevolucion }

const montoDevolucion = ({ monto }: SolicitudDevolucion, language: Language) => (monto == null ? translate(language, "el efectivo") : formatearMonto(monto, language))

/**
 * E7-09 · Lo que el cajero necesita del supervisor para cerrar: que autorice la diferencia del conteo y que
 * confirme que recibió el efectivo. El backend solo lista las devoluciones asignadas a quien consulta.
 */
export function CierresPorConfirmarPage() {
  const t = useTranslate()
  const language = useLanguage()
  const known = useTranslateKnown()
  const ventanillas = useVentanillasAbiertas()
  const { jornadas, valores, nombreBoveda, ventanilla } = ventanillas
  const roles = useAuthStore((s) => s.user?.roles)
  const { acciones: delegadas } = useEncargosVigentes()
  const propio = hasAnyRole(roles ?? [], CAJA_ROLES.confirmarCierre)
  const puedeAutorizar = propio || delegadas.has('caja.cuadre.autorizar')
  const puedeRecibir = propio || delegadas.has('caja.devolucion.confirmar')
  const cierres = useCierresPorJornada(jornadas)
  const autorizar = useAutorizarCuadre()
  const recibir = useConfirmarDevolucion()
  const [accion, setAccion] = useState<Accion | null>(null)
  const [resultado, setResultado] = useState<ResultadoBandeja | null>(null)

  const { diferencias, devoluciones } = cierresPorResolver(cierres.map((cierre) => cierre.data))
  const fallidos = cierres.filter((cierre) => cierre.isError)
  const procesando = autorizar.isPending || recibir.isPending

  const resolver = async (observaciones?: string) => {
    if (!accion) return
    const { idJornada } = accion
    try {
      if (accion.tipo === 'autorizar') {
        await autorizar.mutateAsync({ idJornada, observaciones: observaciones ?? '' })
        setResultado({ tono: 'info', texto: language => translate(language, "Diferencia de {ventanilla} autorizada.", { ventanilla: ventanilla(idJornada, language) }) })
      } else {
        const devolucion = await recibir.mutateAsync({ idJornada, solicitud: accion.solicitud })
        const excede = devolucion.superaLimiteMaximo
        setResultado({ tono: 'info', texto: language => translate(language, "Recibiste {monto} de {ventanilla}.", { monto: montoDevolucion(accion.solicitud, language), ventanilla: ventanilla(idJornada, language) }) + (excede ? " " + translate(language, "La bóveda superó su límite máximo.") : "") })
      }
    } catch (error) {
      const que = accion.tipo === 'autorizar' ? 'autorizar diferencias' : 'recibir devoluciones'
      setResultado({ tono: 'error', texto: language => mensajeErrorCierre(error, que, SIN_CONFIRMAR, language) })
    }
    setAccion(null)
  }

  const contenido = (() => {
    const estado = estadoVentanillas(ventanillas, language)
    if (estado) return estado
    if (cierres.some((cierre) => cierre.isPending)) return <Cargando texto={t("Cargando los cierres…")} />
    return (
      <>
        {fallidos.length > 0 && (
          <Aviso tono="error">
            {fallidos.length === 1 ? t("No pudimos cargar el cierre de una ventanilla.") : t("No pudimos cargar el cierre de {cantidad} ventanillas.", { cantidad: fallidos.length })}{' '}
            {mensajeErrorCierre(fallidos[0].error, 'consultar los cierres de caja', false, language)}
          </Aviso>
        )}
        {diferencias.length + devoluciones.length === 0 && fallidos.length < jornadas.length && <Aviso>{t("No hay cierres por confirmar.")}</Aviso>}
        <ul className="flex flex-col gap-4">
          {diferencias.map(({ idJornada, cuadre }) => (
            <li key={`cuadre-${idJornada}`} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="text-lg font-semibold text-heading">
                  {ventanilla(idJornada, language)} · {textoDiferencia(cuadre.diferenciaDinero, language)}
                </h2>
                <InsigniaEstado tono={estadoCuadre(cuadre.estadoCuadre).tono}>{known(estadoCuadre(cuadre.estadoCuadre).texto)}</InsigniaEstado>
              </div>
              <dl className="flex flex-wrap gap-8">
                <Dato etiqueta={t("Esperado")}>{formatearMonto(cuadre.saldoEsperado ?? 0, language)}</Dato>
                <Dato etiqueta={t("Contado")}>{formatearMonto(cuadre.saldoFinalFisico ?? 0, language)}</Dato>
              </dl>
              {cuadre.observaciones && <p className="text-sm text-muted-foreground">{t("Observación")}: {cuadre.observaciones}</p>}
              {puedeAutorizar && <Button size="sm" disabled={procesando} onClick={() => setAccion({ tipo: 'autorizar', idJornada, cuadre })} className="w-fit">
                <Check />
                {t("Autorizar diferencia")}
              </Button>}
            </li>
          ))}
          {devoluciones.map(({ idJornada, solicitud }) => (
            <li key={solicitud.clave} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-heading">
                    {ventanilla(idJornada, language)} · {montoDevolucion(solicitud, language)}
                  </h2>
                  <p className="text-sm text-muted-foreground">{t("Entra a {boveda}", { boveda: nombreBoveda(solicitud.datos.idBovedaDestino, language) })}</p>
                </div>
                <InsigniaEstado tono="advertencia">{solicitud.datos.idCuadreCaja == null ? t("Devolución parcial") : t("Devolución")}</InsigniaEstado>
              </div>
              <TablaPiezas titulo={t("Piezas devueltas")} desglose={solicitud.datos.desglose} valores={valores} />
              {solicitud.datos.observacion && <p className="text-sm text-muted-foreground">{t("Observación")}: {solicitud.datos.observacion}</p>}
              {puedeRecibir && <Button size="sm" disabled={procesando} onClick={() => setAccion({ tipo: 'recibir', idJornada, solicitud })} className="w-fit">
                <Check />
                {t("Confirmar que lo recibí")}
              </Button>}
            </li>
          ))}
        </ul>
      </>
    )
  })()

  return (
    <div className="flex flex-col gap-8">
      <EncabezadoBandeja titulo={t("Cierres por confirmar")} resultado={resultado} onActualizar={() => setResultado(null)} />
      {!propio && <AvisoReemplazo acciones={['caja.cuadre.autorizar', 'caja.devolucion.confirmar']} />}
      {contenido}

      <DialogoConfirmacion
        abierto={accion?.tipo === 'autorizar'}
        onAbiertoChange={(abierto) => !abierto && setAccion(null)}
        titulo={t("Autorizar diferencia")}
        descripcion={
          accion?.tipo === 'autorizar'
            ? t("{ventanilla}: {diferencia}. Después el cajero ya no podrá volver a contar.", { ventanilla: ventanilla(accion.idJornada, language), diferencia: textoDiferencia(accion.cuadre.diferenciaDinero, language).toLowerCase() })
            : ''
        }
        textoConfirmar={t("Autorizar")}
        motivo={{ obligatorio: true, minimo: 5, etiqueta: t("Observación") }}
        onConfirmar={resolver}
        procesando={autorizar.isPending}
      />
      <DialogoConfirmacion
        abierto={accion?.tipo === 'recibir'}
        onAbiertoChange={(abierto) => !abierto && setAccion(null)}
        titulo={t("Confirmar devolución")}
        descripcion={
          accion?.tipo === 'recibir'
            ? t("Confirmas que recibiste {monto} de {ventanilla}. El efectivo sale de la ventanilla y entra a la bóveda.", { monto: montoDevolucion(accion.solicitud, language), ventanilla: ventanilla(accion.idJornada, language) })
            : ''
        }
        textoConfirmar={t("Confirmar que lo recibí")}
        onConfirmar={() => resolver()}
        procesando={recibir.isPending}
      />
    </div>
  )
}
