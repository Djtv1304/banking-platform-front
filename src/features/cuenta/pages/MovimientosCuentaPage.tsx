import { formatCurrency } from '@/shared/i18n/formats'
import { TIPOS_TRANSACCION } from '@/shared/lib/tipos-transaccion'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { cn } from '@/shared/lib'
import { Button } from '@/shared/ui'
import type { Movimiento } from '@/features/cuenta/api/movimientos.contract'
import { Aviso, Cargando } from '@/features/cuenta/components/Aviso'
import { FiltrosMovimientos } from '@/features/cuenta/components/FiltrosMovimientos'
import { useCuenta } from '@/features/cuenta/hooks/useCuentas'
import { useMovimientos } from '@/features/cuenta/hooks/useMovimientos'
import { leerIdCuenta, totalPaginas } from '@/features/cuenta/lib/filtros'
import {
  armarParametrosMovimientos,
  esCuentaInexistente,
  filaMovimiento,
  textoFechaContable,
  filtrosMovimientosIniciales,
  mensajeErrorMovimientos,
  type FiltrosMovimientos as Filtros,
} from '@/features/cuenta/lib/movimientos'

/** CTA-06 · Movimientos de una cuenta por rango de fechas contables y tipo de transacción */
export function MovimientosCuentaPage() {
  const t = useTranslate()
  const { idCuenta: param } = useParams()
  // Un id no numérico o ≤ 0 no llega a la API: se trata igual que una cuenta inexistente
  const idCuenta = leerIdCuenta(param)
  const cuenta = useCuenta(idCuenta)
  const [parametros] = useSearchParams()
  const pagoJudicial = parametros.get('tipo') === 'Ejecucion_Retencion'

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <Button asChild variant="ghost" size="lg" className="-ml-2.5 w-fit rounded-lg text-muted-foreground">
        <Link to={idCuenta === null ? '/cuentas' : `/cuentas/${idCuenta}`}>
          <ArrowLeft />
          {idCuenta === null ? t("Volver a la búsqueda") : t("Volver a la cuenta")}
        </Link>
      </Button>
      <header>
        <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t("Movimientos")}</h1>
        <p className="mt-2 text-base text-muted-foreground">
          {cuenta.data && <span className="font-medium text-heading">{t("Cuenta")} {cuenta.data.numeroCuenta} · </span>}
          {t("Débitos y créditos de la cuenta por fecha contable. Un reverso aparece como un movimiento más.")}
        </p>
      </header>
      <MovimientosCuenta key={idCuenta} idCuenta={idCuenta} pagoJudicial={pagoJudicial} />
    </div>
  )
}

export function MovimientosCuenta({ idCuenta, pagoJudicial = false }: { idCuenta: number | null; pagoJudicial?: boolean }) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  // «Hoy» se fija al abrir la pantalla; los filtros quedan en memoria, no en la URL
  const [inicial] = useState(() => {
    const filtros = filtrosMovimientosIniciales()
    return pagoJudicial ? { ...filtros, tipoTransaccion: 'Ejecucion_Retencion' } : filtros
  })
  const [filtros, setFiltros] = useState<Filtros>(inicial)
  const [page, setPage] = useState(1)
  const movimientos = useMovimientos(idCuenta, armarParametrosMovimientos(filtros, page))

  const consultar = (nuevos: Filtros) => {
    setFiltros(nuevos)
    setPage(1)
  }

  const resultado = (() => {
    if (idCuenta === null || (movimientos.isError && esCuentaInexistente(toApiError(movimientos.error)))) {
      return <Aviso>{t("No existe una cuenta con ese ID.")}</Aviso>
    }
    if (movimientos.isError) return <Aviso tono="error">{mensajeErrorMovimientos(toApiError(movimientos.error), localize)}</Aviso>
    if (movimientos.isPending) return <Cargando texto={t("Consultando los movimientos…")} />
    if (movimientos.data.items.length === 0) {
      return <Aviso>{t("Esta cuenta no tiene movimientos en el rango y el tipo consultados.")}</Aviso>
    }

    const { items, total } = movimientos.data
    return (
      <div className="flex flex-col gap-4">
        <TablaMovimientos movimientos={items} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {t(total === 1 ? "Página {page} de {pages} · {total} resultado" : "Página {page} de {pages} · {total} resultados", { page, pages: totalPaginas(total, movimientos.data.pageSize), total })}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="lg"
              disabled={page <= 1 || movimientos.isFetching}
              onClick={() => setPage((actual) => actual - 1)}
              className="rounded-lg px-4"
            >
              <ChevronLeft />
              {t("Anterior")}
            </Button>
            <Button
              variant="outline"
              size="lg"
              disabled={page >= totalPaginas(total, movimientos.data.pageSize) || movimientos.isFetching}
              onClick={() => setPage((actual) => actual + 1)}
              className="rounded-lg px-4"
            >
              {t("Siguiente")}
              <ChevronRight />
            </Button>
          </div>
        </div>
      </div>
    )
  })()

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-3xl border border-border bg-card p-6 not-dark:shadow-xl not-dark:shadow-brand-ink/5 sm:p-8">
        <FiltrosMovimientos inicial={inicial} consultando={movimientos.isFetching} onConsultar={consultar} />
      </section>

      <section aria-label={t("Resultados")} className="rounded-3xl border border-border bg-card p-6 sm:p-8">
        {resultado}
      </section>
    </div>
  )
}

const encabezados = ['Fecha', 'Tipo', 'Movimiento', 'Monto', 'Saldo posterior', 'Comprobante'] as const

function TablaMovimientos({ movimientos }: { movimientos: Movimiento[] }) {
  const language = useLanguage()
  const localize = useTranslateKnown()
  const t = useTranslate()
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="border-b border-border text-muted-foreground">
          <tr>
            {encabezados.map((encabezado, i) => (
              <th key={encabezado} scope="col" className={cn('px-3 py-3 font-medium', i === 3 || i === 4 ? 'text-right' : '')}>
                {t(encabezado)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {movimientos.map((movimiento) => {
            const fila = filaMovimiento(movimiento)
            return (
              <tr key={fila.id} className="border-b border-border">
                <td className="px-3 py-3 whitespace-nowrap text-heading">{textoFechaContable(movimiento.fechaContable, language)}</td>
                <td className="px-3 py-3 text-heading">{(TIPOS_TRANSACCION as readonly string[]).includes(movimiento.tipoTransaccion) ? localize(fila.tipo) : fila.tipo}</td>
                <td className={cn('px-3 py-3 font-medium', fila.esDebito ? 'text-destructive' : 'text-heading')}>
                  {fila.esDebito ? t("Débito") : t("Crédito")}
                </td>
                <td className="px-3 py-3 text-right font-medium text-heading tabular-nums">{formatCurrency(language, movimiento.monto, "USD")}</td>
                <td className="px-3 py-3 text-right text-heading tabular-nums">{formatCurrency(language, movimiento.saldoPosterior, "USD")}</td>
                <td className="px-3 py-3 text-muted-foreground">{fila.comprobante}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
