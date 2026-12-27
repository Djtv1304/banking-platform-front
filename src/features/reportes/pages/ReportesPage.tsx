import { presentarReporte } from '@/features/reportes/lib/presentacion'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { History } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router'

import { ApiError } from '@/shared/api'
import { Button, ErrorApi, EstadoPantalla } from '@/shared/ui'
import { exportarReporte, listarReportes, obtenerVistaReporte } from '@/features/reportes/api/reportes.api'
import type { FormatoExportacion, ValoresFiltros } from '@/features/reportes/api/reportes.contract'
import { FiltrosReporte } from '@/features/reportes/components/FiltrosReporte'
import { ListaReportes } from '@/features/reportes/components/ListaReportes'
import { VistaPreviaReporte } from '@/features/reportes/components/VistaPreviaReporte'
import { agruparReportesPorModulo, leerFiltrosInicialesDeEstado } from '@/features/reportes/lib/filtros'

const PAGE_SIZE = 25

interface ConsultaActiva {
  codigo: string
  filtros: ValoresFiltros
  page: number
}

/** E8-03 · Motor de reportes: catálogo autorizado por módulo, filtros dinámicos, vista previa y exportación. */
export function ReportesPage() {
  const t = useTranslate()
  const idioma = useLanguage()
  const { codigo } = useParams<{ codigo?: string }>()
  const location = useLocation()
  const [consulta, setConsulta] = useState<ConsultaActiva | null>(null)

  const catalogo = useQuery({
    queryKey: ['reportes', 'catalogo'],
    queryFn: ({ signal }) => listarReportes(signal),
    staleTime: 5 * 60_000,
  })

  const reportes = catalogo.data ?? []
  const primerReporte = agruparReportesPorModulo(reportes)[0]?.reportes[0]
  const reporteActivo = codigo
    ? reportes.find((r) => r.codigo === codigo)
    : primerReporte
  const presentado = reporteActivo && presentarReporte(idioma, reporteActivo)
  const filtrosIniciales = reporteActivo
    ? leerFiltrosInicialesDeEstado(location.state, reporteActivo)
    : undefined

  const consultaActiva =
    reporteActivo && consulta && consulta.codigo === reporteActivo.codigo ? consulta : null

  const vista = useQuery({
    queryKey: ['reportes', 'vista', consultaActiva?.codigo, consultaActiva?.filtros, consultaActiva?.page],
    queryFn: ({ signal }) =>
      obtenerVistaReporte(
        {
          codigo: consultaActiva!.codigo,
          filtros: consultaActiva!.filtros,
          page: consultaActiva!.page,
          pageSize: PAGE_SIZE,
        },
        signal,
      ),
    enabled: consultaActiva !== null,
    gcTime: 0,
    retry: false,
  })

  const exportacion = useMutation({
    mutationFn: (entrada: { codigo: string; formato: FormatoExportacion; filtros: ValoresFiltros }) =>
      exportarReporte(entrada),
  })

  function manejarConsultar(filtros: ValoresFiltros) {
    if (!reporteActivo) return
    exportacion.reset()
    setConsulta({ codigo: reporteActivo.codigo, filtros, page: 1 })
  }

  function manejarExportar(formato: FormatoExportacion, filtros: ValoresFiltros) {
    if (!reporteActivo) return
    exportacion.mutate({ codigo: reporteActivo.codigo, formato, filtros })
  }

  function manejarCambioPagina(nuevaPagina: number) {
    if (!consultaActiva) return
    setConsulta({ ...consultaActiva, page: nuevaPagina })
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t('Reportes')}</h1>
          <p className="text-muted-foreground">
            {t('Consulta y exporta los reportes habilitados para tu perfil.')}
          </p>
        </div>
        <Button asChild variant="outline"><Link to="/reportes/historial"><History aria-hidden /> {t('Historial')}</Link></Button>
      </div>

      {catalogo.isLoading && <EstadoPantalla estado="cargando" titulo={t('Cargando reportes…')} />}

      {catalogo.isError && (
        <EstadoPantalla estado="error" error={catalogo.error} reintentar={() => void catalogo.refetch()} />
      )}

      {catalogo.data && reportes.length === 0 && (
        <EstadoPantalla
          estado="vacio"
          titulo={t('No hay reportes disponibles')}
          descripcion={t('Tu perfil no tiene reportes autorizados en este momento.')}
        />
      )}

      {catalogo.data && reportes.length > 0 && (
        <div className="grid items-start gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <ListaReportes reportes={reportes} codigoSeleccionado={reporteActivo?.codigo} />

          <div className="flex min-w-0 flex-col gap-5">
            {!presentado ? (
              <EstadoPantalla
                estado="vacio"
                titulo={t('Reporte no disponible')}
                descripcion={t('El reporte solicitado no existe o no está autorizado para tu perfil.')}
              />
            ) : (
              <>
                <div className="flex flex-col gap-1">
                  <h2 className="text-xl font-semibold text-heading">{presentado.nombre}</h2>
                  <p className="text-xs text-muted-foreground">
                    {presentado.modulo} · {t('Código {codigo}', { codigo: presentado.codigo })}
                  </p>
                </div>

                <FiltrosReporte
                  key={presentado.codigo}
                  reporte={presentado}
                  valoresIniciales={filtrosIniciales}
                  consultando={vista.isFetching}
                  exportando={exportacion.isPending}
                  onConsultar={manejarConsultar}
                  onExportar={manejarExportar}
                />

                {exportacion.isError && (
                  <ErrorApi
                    error={exportacion.error}
                    mensaje={exportacion.error instanceof ApiError && exportacion.error.code === 'RESPUESTA_REPORTE_INVALIDA'
                      ? t('No pudimos validar el archivo exportado.')
                      : undefined}
                  />
                )}

                {consultaActiva && (
                  <VistaPreviaReporte
                    titulo={t('Vista previa de {nombre}', { nombre: presentado.nombre })}
                    columnas={presentado.columnas}
                    vista={vista.data}
                    cargando={vista.isFetching}
                    error={vista.isError ? vista.error : null}
                    page={consultaActiva.page}
                    pageSize={PAGE_SIZE}
                    onCambiarPagina={manejarCambioPagina}
                    onReintentar={() => void vista.refetch()}
                  />
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
