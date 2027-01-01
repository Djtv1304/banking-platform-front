import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { monthName } from '@/shared/i18n/formats'
import { useState } from 'react'
import { Link } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ClockAlert } from 'lucide-react'

import { estadoSolicitudSchema, type SolicitudIndicadoresAprobacion } from '@/features/aprobaciones/api/aprobaciones.contract'
import { useHistorialAprobaciones, useIndicadoresAprobaciones } from '@/features/aprobaciones/hooks/useAprobaciones'
import {
  aFiltrosHistorial,
  esquemaFiltrosHistorial,
  fechaEcuador,
  resumenAntiguedad,
  type FiltrosHistorial,
  type FormularioFiltrosHistorial,
} from '@/features/aprobaciones/lib/historial'
import { etiquetaObjetivo, etiquetaOperacion, responsable, idLegible } from '@/features/aprobaciones/lib/presentacion'
import { Aviso, Badge, Button, Cargando, ErrorApi, Input, InsigniaEstado, Label, Paginacion } from '@/shared/ui'
import { CODIGO_CORTE } from '@/features/contabilidad/api/corte.contract'
import { NOMBRE_RECLASIFICACION } from '@/features/contabilidad/lib/reclasificacion'

const PAGE_SIZE = 20
const SELECT = 'h-9 rounded-xl border border-border bg-field px-3 text-sm text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50'
const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

function fechaActualEcuador() {
  const [anio, mes] = fechaEcuador().split('-').map(Number)
  return { anio, mes }
}

function formatoFecha(fechaIso: string | null, language: 'es' | 'en') {
  if (!fechaIso) return '—'
  return new Date(fechaIso).toLocaleString(language === 'en' ? 'en-US' : 'es-EC', { timeZone: 'America/Guayaquil' })
}

export function PestanaHistorialAprobaciones({ soloReclasificacion = false }: { soloReclasificacion?: boolean }) {
  const t = useTranslate()
  const language = useLanguage()
  const decimal = new Intl.NumberFormat(language === 'en' ? 'en-US' : 'es-EC', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const localize = useTranslateKnown()
  const hoy = fechaActualEcuador()
  const [page, setPage] = useState(1)
  const [filtros, setFiltros] = useState<FiltrosHistorial>(() => ({
    desde: fechaEcuador(-30),
    hasta: fechaEcuador(),
  }))
  const [indicadoresForm, setIndicadoresForm] = useState({
    anio: String(hoy.anio),
    mes: String(hoy.mes),
    agencia: '',
  })
  const [paramIndicadores, setParamIndicadores] = useState<SolicitudIndicadoresAprobacion>(() => ({
    anio: hoy.anio,
    mes: hoy.mes,
  }))

  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormularioFiltrosHistorial>({
    resolver: zodResolver(esquemaFiltrosHistorial),
    defaultValues: {
      estado: '',
      operacion: '',
      agencia: '',
      solicitante: '',
      aprobador: '',
      desde: fechaEcuador(-30),
      hasta: fechaEcuador(),
    },
  })

  const historial = useHistorialAprobaciones(
    soloReclasificacion ? { ...filtros, operacion: CODIGO_CORTE } : filtros,
    page,
    PAGE_SIZE,
    true,
  )
  const indicadores = useIndicadoresAprobaciones(paramIndicadores, !soloReclasificacion)

  const buscar = handleSubmit((form) => {
    setPage(1)
    setFiltros(aFiltrosHistorial(form))
  })

  const verAntiguedadPendientes = () => {
    reset({
      estado: 'Pendiente',
      operacion: '',
      agencia: '',
      solicitante: '',
      aprobador: '',
      desde: '',
      hasta: '',
    })
    setPage(1)
    setFiltros({ estado: 'Pendiente' })
  }

  const consultarIndicadores = (e: React.FormEvent) => {
    e.preventDefault()
    const anio = Number(indicadoresForm.anio)
    const mes = Number(indicadoresForm.mes)
    if (!Number.isInteger(anio) || anio < 2000 || !Number.isInteger(mes) || mes < 1 || mes > 12) return
    const agencia = indicadoresForm.agencia.trim()
    setParamIndicadores({ anio, mes, ...(agencia ? { agencia } : {}) })
  }

  const totalPaginas = historial.data ? Math.max(1, Math.ceil(historial.data.total / historial.data.pageSize)) : 1

  return (
    <div className="space-y-6">
      {!soloReclasificacion && <section aria-labelledby="titulo-indicadores" className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="titulo-indicadores" className="text-lg font-semibold text-heading">{t("Indicadores mensuales")}</h2>
            <p className="text-sm text-muted-foreground">{t("Resumen mensual de solicitudes, tiempos de resolución y relevo.")}</p>
          </div>
          <form onSubmit={consultarIndicadores} className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor="ind-anio">{t("Año")}</Label>
              <Input
                id="ind-anio"
                type="number"
                min={2000}
                max={2100}
                className="w-24"
                value={indicadoresForm.anio}
                onChange={(e) => setIndicadoresForm((prev) => ({ ...prev, anio: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="ind-mes">{t("Mes")}</Label>
              <select
                id="ind-mes"
                className={SELECT}
                value={indicadoresForm.mes}
                onChange={(e) => setIndicadoresForm((prev) => ({ ...prev, mes: e.target.value }))}
              >
                {MESES.map((nombre, idx) => (
                  <option key={nombre} value={String(idx + 1)}>{monthName(language, idx).replace(/^./, char => char.toLocaleUpperCase(language === 'en' ? 'en-US' : 'es-EC'))}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="ind-agencia">{t("Agencia (opcional)")}</Label>
              <Input
                id="ind-agencia"
                autoComplete="off"
                placeholder={t('Todas')}
                className="w-32"
                value={indicadoresForm.agencia}
                onChange={(e) => setIndicadoresForm((prev) => ({ ...prev, agencia: e.target.value }))}
              />
            </div>
            <Button type="submit" variant="outline" disabled={indicadores.isFetching}>
              {t("Consultar indicadores")}
            </Button>
          </form>
        </div>

        {indicadores.isPending && <Cargando texto={t('Cargando indicadores...')} />}
        {indicadores.isError && <ErrorApi error={indicadores.error} mensaje={t('No se pudieron consultar los indicadores.')} reintentar={() => void indicadores.refetch()} />}
        {indicadores.data && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-xl border border-border p-3">
                <p className="text-xs text-muted-foreground">{t("Total solicitudes")}</p>
                <p className="text-xl font-semibold text-heading">{indicadores.data.total}</p>
              </div>
              <div className="rounded-xl border border-border p-3">
                <p className="text-xs text-muted-foreground">{t("% Aprobadas")}</p>
                <p className="text-xl font-semibold text-heading">{decimal.format(indicadores.data.porcentajeAprobadas)}%</p>
              </div>
              <div className="rounded-xl border border-border p-3">
                <p className="text-xs text-muted-foreground">{t("% Rechazadas")}</p>
                <p className="text-xl font-semibold text-heading">{decimal.format(indicadores.data.porcentajeRechazadas)}%</p>
              </div>
              <div className="rounded-xl border border-border p-3">
                <p className="text-xs text-muted-foreground">{t("Mediana resolución")}</p>
                <p className="text-xl font-semibold text-heading">
                  {indicadores.data.medianaResolucionHoras !== null
                    ? `${decimal.format(indicadores.data.medianaResolucionHoras)} h`
                    : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-border p-3">
                <p className="text-xs text-muted-foreground">{t("Resueltas por relevo")}</p>
                <p className="text-xl font-semibold text-heading">{indicadores.data.resueltasPorRelevo}</p>
              </div>
            </div>

            {indicadores.data.porOperacion.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">{t("Totales por operación")}</caption>
                  <thead className="bg-muted/50">
                    <tr>
                      {(['Operación', 'Total', 'Aprobadas', 'Rechazadas', 'Pendientes', 'Canceladas'] as const).map((col) => (
                        <th key={col} scope="col" className="p-2.5">{t(col)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {indicadores.data.porOperacion.map((op) => (
                      <tr key={op.codigoTransaccion} className="border-t border-border">
                        <td className="p-2.5 font-medium">{op.codigoTransaccion === CODIGO_CORTE ? NOMBRE_RECLASIFICACION : etiquetaOperacion(op.codigoTransaccion, t)}</td>
                        <td className="p-2.5">{op.total}</td>
                        <td className="p-2.5">{op.aprobadas}</td>
                        <td className="p-2.5">{op.rechazadas}</td>
                        <td className="p-2.5">{op.pendientes}</td>
                        <td className="p-2.5">{op.canceladas}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t("No hay operaciones registradas para el período seleccionado.")}</p>
            )}
          </div>
        )}
      </section>}

      <section aria-labelledby="titulo-historial" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="titulo-historial" className="text-lg font-semibold text-heading">{t("Historial de solicitudes")}</h2>
            {historial.data && (
              <p className="text-xs text-muted-foreground">
                {t('Umbral de alerta por antigüedad: {dias} días.', { dias: historial.data.diasAlerta })}
              </p>
            )}
          </div>
          <Button type="button" variant="outline" onClick={verAntiguedadPendientes}>
            <ClockAlert aria-hidden className="size-4" />
            {t('Antigüedad (pendientes)')}
          </Button>
        </div>

        <form noValidate onSubmit={(e) => void buscar(e)} className="grid gap-4 rounded-2xl border border-border bg-card p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="hist-estado">{t("Estado")}</Label>
            <select id="hist-estado" className={SELECT} {...register('estado')}>
              <option value="">{t("Todos")}</option>
              {estadoSolicitudSchema.options.map((op) => (
                <option key={op} value={op}>{t(op)}</option>
              ))}
            </select>
          </div>
          {!soloReclasificacion && <div className="flex flex-col gap-1.5">
            <Label htmlFor="hist-operacion">{t("Operación")}</Label>
            <Input id="hist-operacion" autoComplete="off" aria-invalid={!!errors.operacion} {...register('operacion')} />
            {errors.operacion && <p role="alert" className="text-xs text-destructive">{localize(errors.operacion.message ?? '')}</p>}
          </div>}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="hist-agencia">{t("Agencia")}</Label>
            <Input id="hist-agencia" autoComplete="off" aria-invalid={!!errors.agencia} {...register('agencia')} />
            {errors.agencia && <p role="alert" className="text-xs text-destructive">{localize(errors.agencia.message ?? '')}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="hist-solicitante">{t("Solicitante (ID)")}</Label>
            <Input id="hist-solicitante" type="number" autoComplete="off" aria-invalid={!!errors.solicitante} {...register('solicitante')} />
            {errors.solicitante && <p role="alert" className="text-xs text-destructive">{localize(errors.solicitante.message ?? '')}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="hist-aprobador">{t("Aprobador (ID)")}</Label>
            <Input id="hist-aprobador" type="number" autoComplete="off" aria-invalid={!!errors.aprobador} {...register('aprobador')} />
            {errors.aprobador && <p role="alert" className="text-xs text-destructive">{localize(errors.aprobador.message ?? '')}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="hist-desde">{t("Desde")}</Label>
            <Input id="hist-desde" type="date" aria-invalid={!!errors.desde} {...register('desde')} />
            {errors.desde && <p role="alert" className="text-xs text-destructive">{localize(errors.desde.message ?? '')}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="hist-hasta">{t("Hasta")}</Label>
            <Input id="hist-hasta" type="date" aria-invalid={!!errors.hasta} {...register('hasta')} />
            {errors.hasta && <p role="alert" className="text-xs text-destructive">{localize(errors.hasta.message ?? '')}</p>}
          </div>
          <div className="flex items-end">
            <Button type="submit" disabled={historial.isFetching}>{t("Buscar")}</Button>
          </div>
        </form>

        {historial.isPending ? (
          <Cargando texto={t('Cargando historial de aprobaciones...')} />
        ) : historial.isError ? (
          <ErrorApi error={historial.error} mensaje={t('No se pudo consultar el historial de aprobaciones.')} reintentar={() => void historial.refetch()} />
        ) : historial.data.items.length === 0 ? (
          <Aviso>{t("No se encontraron solicitudes con los filtros indicados.")}</Aviso>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{t("Historial de aprobaciones")}</caption>
              <thead className="bg-muted/50">
                <tr>
                  {([
                    'Solicitud',
                    'Operación',
                    'Objetivo',
                    'Agencia',
                    'Solicitante',
                    'Aprobador',
                    'Estado',
                    'Antigüedad',
                    'Solicitada',
                    'Resolución',
                  ] as const).map((col) => (
                    <th key={col} scope="col" className="p-3">{t(col)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {historial.data.items.map((item) => {
                  const antiguedad = resumenAntiguedad(item)
                  return (
                    <tr
                      key={item.idSolicitud}
                      className={
                        antiguedad.resaltada
                          ? 'border-t border-border border-l-4 border-l-destructive bg-destructive/5'
                          : 'border-t border-border'
                      }
                    >
                      <td className="p-3 whitespace-nowrap">
                        <Link
                          className="rounded font-medium text-link underline focus-visible:outline-2"
                          to={`/aprobaciones/${item.idSolicitud}`}
                          state={{ desdeHistorial: soloReclasificacion ? 'reclasificacion' : 'aprobaciones' }}
                        >
                          #{item.idSolicitud}
                        </Link>
                      </td>
                      <td className="p-3">{item.codigoTransaccion === CODIGO_CORTE ? NOMBRE_RECLASIFICACION : etiquetaOperacion(item.codigoTransaccion, t)}</td>
                      <td className="p-3">
                        {item.codigoTransaccion === CODIGO_CORTE ? item.idObjetivo : `${etiquetaObjetivo(item.tipoObjetivo, t)}: ${idLegible(item.tipoObjetivo, item.idObjetivo, t)}`}
                      </td>
                      <td className="p-3">{item.idAgencia ?? t('Institucional')}</td>
                      <td className="p-3">{responsable(item.solicitante)}</td>
                      <td className="p-3">{item.aprobador ? responsable(item.aprobador) : '—'}</td>
                      <td className="p-3">
                        <Badge variant="outline">{t(item.estado)}</Badge>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span>{item.antiguedadDias === 1 ? t('{dias} día', { dias: item.antiguedadDias }) : t('{dias} días', { dias: item.antiguedadDias })}</span>
                        {antiguedad.etiquetaAlerta && (
                          <InsigniaEstado tono="peligro" className="ml-2">
                            {t('Vencida')}
                          </InsigniaEstado>
                        )}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <time dateTime={item.fechaSolicitud}>{formatoFecha(item.fechaSolicitud, language)}</time>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        {item.fechaResolucion ? (
                          <time dateTime={item.fechaResolucion}>{formatoFecha(item.fechaResolucion, language)}</time>
                        ) : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {historial.data && !historial.isError && (
          <Paginacion
            resumen={t('{total} solicitudes · página {pagina} de {paginas}', { total: historial.data.total, pagina: page, paginas: totalPaginas })}
            page={page}
            totalPaginas={totalPaginas}
            ocupado={historial.isFetching}
            onCambiar={setPage}
          />
        )}
      </section>
    </div>
  )
}
