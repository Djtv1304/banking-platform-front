import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando } from '@/shared/ui'
import { obtenerContextoAgencias } from '@/features/auth/api/auth.api'
import { useAgencias } from '@/features/catalogos'
import { FiltrosBalance } from '@/features/contabilidad/components/FiltrosBalance'
import { ResultadoBalance } from '@/features/contabilidad/components/ResultadoBalance'
import { useBalanceComprobacion } from '@/features/contabilidad/hooks/useLibros'
import { etiquetaAgencia } from '@/features/contabilidad/lib/asientos'
import { armarParametrosBalance, mensajeErrorLibros, type ConsultaBalance } from '@/features/contabilidad/lib/libros'

/** E4-02 · Balance de comprobación (CON09Balance): CONTADOR, AUDITOR, ADMIN y SUPERVISOR */
export function BalanceComprobacionPage() {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const [consulta, setConsulta] = useState<ConsultaBalance | null>(null)
  const contexto = useQuery({ queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal), retry: false })
  const bloquearAgencia = !contexto.data?.alcanceGlobal && !contexto.data?.accesoTodasAgencias
  const balance = useBalanceComprobacion(consulta ? armarParametrosBalance(consulta) : null)

  const agencias = useAgencias()
  const nombresAgencia = useMemo(() => new Map(agencias.data.map(a => [a.idAgencia, etiquetaAgencia(a)])), [agencias.data])

  const resultado = (() => {
    if (!consulta) return null
    if (balance.isError) {
      return (
        <Aviso tono="error">
          {mensajeErrorLibros(toApiError(balance.error), traducir)}
          <Button variant="outline" size="sm" onClick={() => balance.refetch()} className="w-fit">
            {t("Reintentar")}</Button>
        </Aviso>
      )
    }
    if (balance.isPending) return <Cargando texto={t("Consultando el balance de comprobación…")} />
    return <ResultadoBalance balance={balance.data} agencias={nombresAgencia} />
  })()

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <header>
        <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t("Balance de comprobación")}</h1>
        <p className="mt-2 text-base text-muted-foreground">{t("Saldos, débitos y créditos de cada cuenta en un rango de hasta 366 días.")}</p>
      </header>

      <section aria-label={t("Consulta")} className="rounded-3xl border border-border bg-card p-6 not-dark:shadow-xl not-dark:shadow-brand-ink/5 sm:p-8">
        <FiltrosBalance
          consultando={balance.isFetching}
          bloquearAgencia={bloquearAgencia}
          agenciaFija={bloquearAgencia ? contexto.data?.idAgencia ?? '' : undefined}
          permitirTodas={!!contexto.data?.alcanceGlobal}
          agenciaInicial={contexto.data?.idAgencia ?? undefined}
          onConsultar={setConsulta}
        />
      </section>

      {resultado && (
        <section aria-label={t("Resultado")} className="rounded-3xl border border-border bg-card p-4 sm:p-6">
          {resultado}
        </section>
      )}
    </div>
  )
}
