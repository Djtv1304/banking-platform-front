import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { Aviso, AvisoRequiereAprobacion, Button, Cargando, DialogoConfirmacion, InsigniaEstado } from '@/shared/ui'
import { useAuthStore, usePuedeFuncion } from '@/features/auth'
import { SeguroDepositos } from '@/features/contabilidad/components/SeguroDepositos'
import { VerificacionesCierre } from '@/features/contabilidad/components/VerificacionesCierre'
import { useCierreMensual, useSolicitarCierreMensual } from '@/features/contabilidad/hooks/useCierreMensual'
import { FUNCION_CONSULTAR_SEGURO } from '@/features/contabilidad/lib/seguro-depositos'
import { tieneRolCierre } from '@/features/contabilidad/lib/cierre-diario'
import {
  FUNCION_CONSULTAR_CIERRE_MENSUAL,
  FUNCION_SOLICITAR_CIERRE_MENSUAL,
  mensajeErrorCierreMensual,
} from '@/features/contabilidad/lib/cierre-mensual'
import { formatearFechaLarga } from '@/features/contabilidad/lib/fecha-contable'
import { esMismoMes, formatearMes, mesDeFecha, sumarMeses, type Mes } from '@/features/contabilidad/lib/mes-contable'

/** E4-07 · Cierre mensual: lo consultan y lo piden CONTADOR, ADMIN y SUPERVISOR (desde la Matriz); lo aprueba otra persona */
export function CierreMensual({ fechaContable, seguro = false }: { fechaContable: string; seguro?: boolean }) {
  const t = useTranslate()
  const rolPermitido = tieneRolCierre(useAuthStore((state) => state.user?.roles))
  const puedeConsultar = usePuedeFuncion(seguro ? FUNCION_CONSULTAR_SEGURO : FUNCION_CONSULTAR_CIERRE_MENSUAL, rolPermitido)
  const puedeSolicitar = usePuedeFuncion(FUNCION_SOLICITAR_CIERRE_MENSUAL, rolPermitido)
  if (!puedeConsultar) return <Aviso>{seguro ? t('No tienes permiso para consultar el seguro de depósitos.') : t('No tienes permiso para consultar el cierre mensual.')}</Aviso>
  return <Meses fechaContable={fechaContable} puedeSolicitar={puedeSolicitar} seguro={seguro} />
}

/** Empieza en el mes anterior al vigente, que es el que toca cerrar, y llega hasta el vigente */
function Meses({ fechaContable, puedeSolicitar, seguro }: { fechaContable: string; puedeSolicitar: boolean; seguro: boolean }) {
  const t = useTranslate()
  const language = useLanguage()
  const vigente = mesDeFecha(fechaContable)
  const [mes, setMes] = useState(() => sumarMeses(vigente, -1))

  return (
    <section aria-labelledby="cierre-mensual-titulo" className="min-w-0 rounded-3xl border border-border bg-card p-4 sm:p-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="cierre-mensual-titulo" className="text-lg font-semibold text-heading">{seguro ? t("Período del seguro") : t("Cierre mensual")}</h2>
          {!seguro && <p className="mt-1 text-sm text-muted-foreground">{t("Un mes cerrado no se vuelve a abrir.")}</p>}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => setMes(sumarMeses(mes, -1))} aria-label={t("Mes anterior")}>
            <ChevronLeft />
          </Button>
          <span className="sm:min-w-40 text-center font-semibold text-heading first-letter:uppercase" aria-live="polite">{formatearMes(mes, language)}</span>
          <Button variant="outline" size="icon" onClick={() => setMes(sumarMeses(mes, 1))} disabled={esMismoMes(mes, vigente)} aria-label={t("Mes siguiente")}>
            <ChevronRight />
          </Button>
        </div>
      </div>
      {/* Con `key`, el error de un mes no se queda a la vista en otro */}
      {seguro ? <SeguroDepositos mes={mes} /> : <CierreDelMes key={`${mes.anio}-${mes.mes}`} mes={mes} puedeSolicitar={puedeSolicitar} />}
    </section>
  )
}

function CierreDelMes({ mes, puedeSolicitar }: { mes: Mes; puedeSolicitar: boolean }) {
  const t = useTranslate()
  const language = useLanguage()
  const cierre = useCierreMensual(mes)
  const solicitar = useSolicitarCierreMensual()
  const [confirmando, setConfirmando] = useState(false)

  if (cierre.isError) {
    const error = toApiError(cierre.error)
    const mensaje = mensajeErrorCierreMensual(error, 'consulta', language)
    if (error.code === 'PERIODO_NO_ENCONTRADO') return <p className="text-sm text-muted-foreground">{mensaje}</p>
    return (
      <Aviso tono="error">
        {mensaje}
        <Button variant="outline" size="sm" onClick={() => cierre.refetch()} className="w-fit">
          {t("Reintentar")}</Button>
      </Aviso>
    )
  }
  if (cierre.isPending) return <Cargando texto={t("Revisando el mes…")} />

  const { estado, fechaCierre, pasos, solicitud } = cierre.data
  if (estado === 'CERRADO') {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <InsigniaEstado tono="exito">{t("Cerrado")}</InsigniaEstado>
        {fechaCierre && <p className="text-sm text-muted-foreground">{t("Se cerró el")} {formatearFechaLarga(fechaCierre.slice(0, 10), language)}.</p>}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {solicitar.isError && <Aviso tono="error">{mensajeErrorCierreMensual(toApiError(solicitar.error), 'solicitud', language)}</Aviso>}
      {solicitud && <AvisoRequiereAprobacion idSolicitud={solicitud.idSolicitud} />}

      <VerificacionesCierre pasos={pasos} />

      {!solicitud && !cierre.data.puedeSolicitar && <Aviso tono="error">{t("Resuelve las verificaciones que bloquean antes de pedir el cierre.")}</Aviso>}

      {puedeSolicitar && !solicitud && (
        <Button onClick={() => setConfirmando(true)} disabled={!cierre.data.puedeSolicitar} className="w-fit font-semibold">
          <Lock />{t("Solicitar cierre")}
        </Button>
      )}

      <DialogoConfirmacion
        abierto={confirmando}
        onAbiertoChange={setConfirmando}
        titulo={t('Solicitar el cierre de {mes}', { mes: formatearMes(mes, language) })}
        descripcion={t("Cuando otra persona lo apruebe, el mes quedará cerrado y no se podrá volver a abrir.")}
        textoConfirmar={t("Solicitar cierre")}
        procesando={solicitar.isPending}
        onConfirmar={() => solicitar.mutate(mes, { onSettled: () => setConfirmando(false) })}
      />
    </div>
  )
}
