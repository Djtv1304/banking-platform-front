import { useTranslate, useLanguage, useTranslateKnown } from '@/shared/i18n/use-translate'
import { LOCALES } from '@/shared/i18n/language-store'
import { presentarReporte } from '@/features/reportes/lib/presentacion'
import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'

import { Button, Input, InsigniaEstado, Label, TablaPaginada, type ColumnaTabla } from '@/shared/ui'
import { hasAnyRole, useAuthStore } from '@/features/auth'
import { listarEjecuciones, listarReportes } from '@/features/reportes/api/reportes.api'
import type { EjecucionReporte } from '@/features/reportes/api/reportes.contract'
import { formatearFechaIso } from '@/features/reportes/lib/fechas'
import {
  describirFiltros,
  etiquetaFormato,
  HISTORIAL_COMPLETO_ROLES,
  rangoInvalido,
  tonoResultado,
} from '@/features/reportes/lib/historial'

const PAGE_SIZE = 25
const SIN_FILTROS = { codigo: '', desde: '', hasta: '' }

/** E8-03 · Reportes generados: quién, cuándo, con qué filtros y con qué resultado (REPEjecuciones). */
export function HistorialReportesPage() {
  const t = useTranslate()
  const idioma = useLanguage()
  const traducir = useTranslateKnown()
  const [filtros, setFiltros] = useState(SIN_FILTROS)
  const [page, setPage] = useState(1)
  const roles = useAuthStore((s) => s.user?.roles)
  const veTodas = hasAnyRole(roles ?? [], HISTORIAL_COMPLETO_ROLES)
  const conError = rangoInvalido(filtros.desde, filtros.hasta)

  const catalogo = useQuery({
    queryKey: ['reportes', 'catalogo'],
    queryFn: ({ signal }) => listarReportes(signal),
    staleTime: 5 * 60_000,
  })
  const historial = useQuery({
    queryKey: ['reportes', 'ejecuciones', filtros, page],
    queryFn: ({ signal }) => listarEjecuciones({ ...filtros, page, pageSize: PAGE_SIZE }, signal),
    enabled: !conError,
    placeholderData: keepPreviousData,
  })

  const reportes = new Map((catalogo.data ?? []).map((r) => [r.codigo, presentarReporte(idioma, r)]))
  const total = historial.data?.total ?? 0
  const totalPaginas = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const cambiar = (campo: keyof typeof SIN_FILTROS, valor: string) => {
    setFiltros((actual) => ({ ...actual, [campo]: valor }))
    setPage(1)
  }

  const columnas: ColumnaTabla<EjecucionReporte>[] = [
    { id: 'fecha', titulo: t('Fecha y hora'), celda: (e) => formatearFechaIso(e.fechaUtc, idioma) ?? e.fechaUtc },
    {
      id: 'reporte',
      titulo: t('Reporte'),
      celda: (e) => {
        const nombre = reportes.get(e.codigo)?.nombre
        return nombre ? <>{nombre} <span className="text-xs text-muted-foreground">{e.codigo}</span></> : e.codigo
      },
    },
    ...(veTodas ? [{ id: 'usuario', titulo: t('Usuario'), celda: (e: EjecucionReporte) => <span className="whitespace-nowrap">{idioma === 'es' ? 'n.º' : 'No.'} {e.usuarioId}</span> }] : []),
    { id: 'agencia', titulo: t('Agencia'), celda: (e) => e.idAgencia ?? '—' },
    { id: 'filtros', titulo: t('Filtros'), celda: (e) => <span className="break-words">{describirFiltros(e.filtros, reportes.get(e.codigo), idioma)}</span> },
    { id: 'formato', titulo: t('Formato'), celda: (e) => e.formato === 'Vista' ? t('Vista previa') : etiquetaFormato(e.formato) },
    { id: 'filas', titulo: t('Filas'), derecha: true, celda: (e) => e.filas.toLocaleString(LOCALES[idioma]) },
    { id: 'resultado', titulo: t('Resultado'), celda: (e) => <InsigniaEstado tono={tonoResultado(e.resultado)}>{['Exitoso', 'Rechazado', 'Fallido'].includes(e.resultado) ? traducir(e.resultado) : e.resultado}</InsigniaEstado> },
  ]

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <Button asChild variant="ghost" className="-ml-2.5 w-fit text-muted-foreground">
          <Link to="/reportes"><ArrowLeft aria-hidden /> {t('Volver a reportes')}</Link>
        </Button>
        <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t('Historial de reportes')}</h1>
      </header>

      <section aria-label={t('Reportes generados')} className="rounded-2xl border border-border bg-card p-5">
        <TablaPaginada
          etiqueta={t('Historial de reportes')}
          columnas={columnas}
          filas={conError ? [] : (historial.data?.items ?? [])}
          claveFila={(e) => e.idEjecucion}
          anchoMinimo="min-w-[900px]"
          filtros={
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="historial-reporte">{t('Reporte')}</Label>
                <select
                  id="historial-reporte"
                  value={filtros.codigo}
                  onChange={(e) => cambiar('codigo', e.target.value)}
                  className="h-8 w-full rounded-lg border border-input bg-field px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <option value="">{t('Todos')}</option>
                  {[...reportes.values()].map((r) => <option key={r.codigo} value={r.codigo}>{r.nombre} ({r.codigo})</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="historial-desde">{t('Desde')}</Label>
                <Input id="historial-desde" type="date" value={filtros.desde} onChange={(e) => cambiar('desde', e.target.value)} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="historial-hasta">{t('Hasta')}</Label>
                <Input
                  id="historial-hasta"
                  type="date"
                  value={filtros.hasta}
                  aria-invalid={conError}
                  aria-describedby={conError ? 'historial-hasta-error' : undefined}
                  onChange={(e) => cambiar('hasta', e.target.value)}
                />
                {conError && (
                  <p id="historial-hasta-error" role="alert" className="text-xs text-destructive">
                    {t('La fecha «Hasta» no puede ser anterior a «Desde».')}
                  </p>
                )}
              </div>
            </div>
          }
          paginacion={conError ? undefined : {
            resumen: t('{total} registros · página {page} de {totalPaginas}', { total, page, totalPaginas }),
            page,
            totalPaginas,
            ocupado: historial.isFetching,
            onCambiar: setPage,
          }}
          estado={{
            cargando: !conError && historial.isFetching,
            error: conError ? undefined : historial.error,
            reintentar: () => void historial.refetch(),
            vacio: { titulo: conError ? t('Revisa las fechas') : t('No hay reportes generados con esos filtros'), descripcion: '' },
          }}
        />
      </section>
    </div>
  )
}
