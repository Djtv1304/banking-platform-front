import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { translate } from '@/shared/i18n/catalog'
import type { Language } from '@/shared/i18n/language-store'
import { formatCurrency } from '@/shared/i18n/formats'
import { useState } from 'react'
import { Lock } from 'lucide-react'

import { toApiError, type ApiError } from '@/shared/api'
import { Aviso, Button, Cargando, DialogoConfirmacion } from '@/shared/ui'
import { useAuthStore, usePuedeFuncion } from '@/features/auth'
import type { CierreDiario as ResultadoCierre } from '@/features/contabilidad/api/cierre-diario.contract'
import { VerificacionesCierre } from '@/features/contabilidad/components/VerificacionesCierre'
import { useCerrarDia, useCierrePendiente } from '@/features/contabilidad/hooks/useCierreDiario'
import {
  FUNCION_CERRAR_DIA,
  FUNCION_CONSULTAR_CIERRE,
  mensajeErrorCierre,
  tieneRolCierre,
} from '@/features/contabilidad/lib/cierre-diario'
import { formatearFechaLarga } from '@/features/contabilidad/lib/fecha-contable'

/** E4-06 · Cierre diario: lo consultan y lo ejecutan CONTADOR, ADMIN y SUPERVISOR (desde la Matriz) */
export function CierreDiario() {
  const t = useTranslate()
  const rolPermitido = tieneRolCierre(useAuthStore((state) => state.user?.roles))
  const puedeConsultar = usePuedeFuncion(FUNCION_CONSULTAR_CIERRE, rolPermitido)
  const puedeCerrar = usePuedeFuncion(FUNCION_CERRAR_DIA, rolPermitido)
  if (!puedeConsultar) return <Aviso>{t("No tienes permiso para consultar el cierre diario.")}</Aviso>
  return <Cierre puedeCerrar={puedeCerrar} />
}

const textoResultado = (cierre: ResultadoCierre, language: Language) => translate(language,
  cierre.numeroAsientos === 1
    ? 'Cerramos el {fecha}: {cantidad} asiento, débitos {debitos} y créditos {creditos}.'
    : 'Cerramos el {fecha}: {cantidad} asientos, débitos {debitos} y créditos {creditos}.',
  { fecha: formatearFechaLarga(cierre.fecha, language), cantidad: cierre.numeroAsientos, debitos: formatCurrency(language, cierre.totalDebitos, 'USD'), creditos: formatCurrency(language, cierre.totalCreditos, 'USD') },
)

function Cierre({ puedeCerrar }: { puedeCerrar: boolean }) {
  const t = useTranslate()
  const language = useLanguage()
  const pendiente = useCierrePendiente(true)
  const cerrar = useCerrarDia()
  const [confirmando, setConfirmando] = useState(false)
  const [resultado, setResultado] = useState<ResultadoCierre | null>(null)
  const [error, setError] = useState<ApiError | null>(null)

  const confirmar = (fecha: string) => {
    setError(null)
    setResultado(null)
    cerrar.mutate(fecha, {
      onSuccess: (cierre) => {
        setConfirmando(false)
        setResultado(cierre)
      },
      onError: (falla) => {
        setConfirmando(false)
        const apiError = toApiError(falla)
        setError(apiError)
      },
    })
  }

  const contenido = (() => {
    if (pendiente.isError) {
      return (
        <Aviso tono="error">
          {mensajeErrorCierre(toApiError(pendiente.error), 'consulta', language)}
          <Button variant="outline" size="sm" onClick={() => pendiente.refetch()} className="w-fit">
            {t("Reintentar")}</Button>
        </Aviso>
      )
    }
    if (pendiente.isPending) return <Cargando texto={t("Revisando el día por cerrar…")} />
    const { fecha, primerCierre, ultimoCerrado, pasos } = pendiente.data
    const ultimo = ultimoCerrado && <p className="text-sm text-muted-foreground">{t("Último día cerrado:")} {formatearFechaLarga(ultimoCerrado, language)}.</p>
    if (!fecha) {
      return (
        <div className="flex flex-col gap-1">
          <p className="font-medium text-heading">{t("No hay días por cerrar.")}</p>
          {ultimo}
        </div>
      )
    }
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">{t("Día por cerrar")}</p>
          <p className="text-xl font-semibold text-heading first-letter:uppercase">{formatearFechaLarga(fecha, language)}</p>
          {primerCierre && <p className="text-sm text-muted-foreground">{t("Es el primer cierre: se propone el último día contable antes del vigente.")}</p>}
          {ultimo}
        </div>

        <VerificacionesCierre pasos={pasos} />

        {!pendiente.data.puedeCerrar && <Aviso tono="error">{t("Resuelve las verificaciones que bloquean antes de cerrar el día.")}</Aviso>}

        {puedeCerrar && (
          <Button onClick={() => setConfirmando(true)} disabled={!pendiente.data.puedeCerrar} className="w-fit font-semibold">
            <Lock />{t("Cerrar día")}
          </Button>
        )}

        <DialogoConfirmacion
          abierto={confirmando}
          onAbiertoChange={setConfirmando}
          titulo={t('Cerrar el {fecha}', { fecha: formatearFechaLarga(fecha, language) })}
          descripcion={t("Desde ese momento no se podrán registrar, cambiar ni anular asientos con esa fecha. El cierre no se deshace desde aquí.")}
          textoConfirmar={t("Cerrar día")}
          destructiva
          procesando={cerrar.isPending}
          onConfirmar={() => confirmar(fecha)}
        />
      </div>
    )
  })()

  return (
    <section aria-labelledby="cierre-diario-titulo" className="rounded-3xl border border-border bg-card p-6 sm:p-8">
      <div className="mb-4">
        <h2 id="cierre-diario-titulo" className="text-lg font-semibold text-heading">{t("Cierre diario")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("Un día cerrado ya no admite asientos con su fecha.")}</p>
      </div>
      <div className="flex flex-col gap-3">
        {resultado && <Aviso>{textoResultado(resultado, language)}</Aviso>}
        {error && (
          <Aviso tono="error">
            {mensajeErrorCierre(error, 'cierre', language)}
            {error.bloqueos.length > 0 && (
              <ul className="list-disc pl-5">
                {error.bloqueos.map((bloqueo) => (
                  <li key={bloqueo}>{bloqueo}</li>
                ))}
              </ul>
            )}
          </Aviso>
        )}
        {contenido}
      </div>
    </section>
  )
}
