import { useState, type FormEvent } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useParams } from 'react-router'

import { VALORES_POR_PAGINA, type FiltroValores, type ResultadoCarga, type Serie, type ValorSerie } from '@/features/parametros/api/series.contract'
import { CargaValoresDialog } from '@/features/parametros/components/CargaValoresDialog'
import { usePresentacionSerie } from '@/features/parametros/hooks/usePresentacionSerie'
import { useEdicionSeries, useSeries, useValoresSerie } from '@/features/parametros/hooks/useSeries'
import { ETIQUETA_PERIODICIDAD, ETIQUETA_UNIDAD, mensajeErrorSerie } from '@/features/parametros/lib/series'
import { hoyEcuador } from '@/features/parametros/lib/validacion'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Badge, Button, Cargando, Checkbox, ErrorApi, Input, InsigniaEstado, Label, TablaPaginada, type ColumnaTabla } from '@/shared/ui'

/** PAR-I03 (#869) · Valores de una serie con su fecha, del más reciente al más antiguo. ADMIN desde la Matriz los carga; los de una oficial, el administrador de plataforma. */
export function SerieValoresPage() {
  const t = useTranslate()
  const known = useTranslateKnown()
  const { codigo = '' } = useParams()
  const series = useSeries()
  const serie = series.data?.find((s) => s.codigo === codigo)

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <Button asChild variant="ghost" className="-ml-2.5 w-fit text-muted-foreground"><Link to="/parametros/series-indices"><ArrowLeft aria-hidden /> {t('Volver a tasas e índices')}</Link></Button>
      {series.isPending ? (
        <Cargando texto={t('Cargando los valores…')} />
      ) : series.isError ? (
        <ErrorApi error={series.error} mensaje={mensajeErrorSerie(series.error, 'consultar', known)} reintentar={() => void series.refetch()} />
      ) : serie ? (
        <DetalleSerie key={serie.codigo} serie={serie} />
      ) : (
        <Aviso tono="error">{t('La serie no existe.')}</Aviso>
      )}
    </div>
  )
}

function DetalleSerie({ serie }: { serie: Serie }) {
  const t = useTranslate()
  const ver = usePresentacionSerie()
  const hoy = hoyEcuador()
  const { puedeEditar, puedeEditarOficiales, fueraDeMatriz } = useEdicionSeries()
  const puedeCargar = serie.oficial ? puedeEditarOficiales : puedeEditar
  const [filtro, setFiltro] = useState<FiltroValores>({})
  const [page, setPage] = useState(1)
  const [cargando, setCargando] = useState(false)
  const [resultado, setResultado] = useState<ResultadoCarga | null>(null)
  const valores = useValoresSerie(serie.codigo, { ...filtro, page })
  const total = valores.data?.total ?? 0

  const estado: ColumnaTabla<ValorSerie> = {
    id: 'estado',
    titulo: t('Estado'),
    celda: (v) => <InsigniaEstado tono={v.vigente ? 'exito' : 'neutro'}>{v.vigente ? t('Vigente') : t('Reemplazado')}</InsigniaEstado>,
  }
  const columnas: ColumnaTabla<ValorSerie>[] = [
    { id: 'fecha', titulo: t('Fecha'), celda: (v) => ver.fecha(v.fecha) },
    { id: 'valor', titulo: t('Valor'), derecha: true, celda: (v) => ver.valor(v.valor, serie.unidad) },
    ...(filtro.historial ? [estado] : []),
    { id: 'responsable', titulo: t('Responsable'), celda: (v) => v.responsable },
    { id: 'registro', titulo: t('Fecha de registro'), celda: (v) => ver.momento(v.fechaCreacion) },
  ]
  const ficha = [
    [t('Código'), serie.codigo],
    [t('Unidad'), t(ETIQUETA_UNIDAD[serie.unidad])],
    [t('Periodicidad'), t(ETIQUETA_PERIODICIDAD[serie.periodicidad])],
    [t('Fuente'), serie.fuente],
  ]

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className="min-w-0 text-[40px] leading-tight font-bold tracking-tight break-words text-heading">{serie.nombre}</h1>
          {serie.oficial && <Badge variant="outline">{t('Oficial')}</Badge>}
        </div>
        {puedeCargar && <Button onClick={() => { setResultado(null); setCargando(true) }}>{t('Cargar valores')}</Button>}
      </header>
      <dl className="flex flex-wrap gap-x-10 gap-y-3 text-sm">
        {ficha.map(([etiqueta, dato]) => (
          <div key={etiqueta}>
            <dt className="text-muted-foreground">{etiqueta}</dt>
            <dd className="font-medium text-heading">{dato}</dd>
          </div>
        ))}
      </dl>
      {fueraDeMatriz && <Aviso>{t('Las tasas e índices solo se cambian desde la agencia Matriz.')}</Aviso>}
      {puedeEditar && !puedeCargar && <Aviso>{t('Es común a todas las cooperativas: solo el administrador de plataforma carga sus valores.')}</Aviso>}
      {resultado && <Aviso>{t('Valores nuevos: {registrados}. Reemplazados: {corregidos}. Sin cambios: {sinCambios}.', { ...resultado })}</Aviso>}
      <TablaPaginada
        etiqueta={t('Valores de la serie')}
        columnas={columnas}
        filas={valores.data?.items ?? []}
        claveFila={(v) => `${v.fecha}-${v.revision}`}
        estado={{ cargando: valores.isPending, error: valores.error, reintentar: () => void valores.refetch(), vacio: { titulo: t('No hay valores para mostrar') } }}
        filtros={<FiltrosValores hoy={hoy} onBuscar={(nuevo) => { setFiltro(nuevo); setPage(1) }} />}
        paginacion={{ resumen: t('Total: {total}', { total }), page, totalPaginas: Math.max(1, Math.ceil(total / VALORES_POR_PAGINA)), ocupado: valores.isFetching, onCambiar: setPage }}
      />
      {cargando && (
        <CargaValoresDialog
          serie={serie}
          hoy={hoy}
          onCerrar={() => setCargando(false)}
          onCargada={(hecho) => { setCargando(false); setResultado(hecho); setPage(1) }}
        />
      )}
    </>
  )
}

function FiltrosValores({ hoy, onBuscar }: { hoy: string; onBuscar: (filtro: FiltroValores) => void }) {
  const t = useTranslate()
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [historial, setHistorial] = useState(false)
  const [invalido, setInvalido] = useState(false)

  function buscar(evento: FormEvent) {
    evento.preventDefault()
    const alReves = desde !== '' && hasta !== '' && hasta < desde
    setInvalido(alReves)
    if (!alReves) onBuscar({ ...(desde && { desde }), ...(hasta && { hasta }), ...(historial && { historial }) })
  }

  function limpiar() {
    setDesde('')
    setHasta('')
    setHistorial(false)
    setInvalido(false)
    onBuscar({})
  }

  const error = invalido ? 'serie-rango-error' : undefined
  return (
    <form noValidate className="flex flex-wrap items-end gap-4" onSubmit={buscar}>
      <div className="grid gap-2">
        <Label htmlFor="serie-desde">{t('Desde')}</Label>
        <Input id="serie-desde" type="date" max={hoy} className="h-10" value={desde} aria-invalid={invalido} aria-describedby={error} onChange={(e) => setDesde(e.target.value)} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="serie-hasta">{t('Hasta')}</Label>
        <Input id="serie-hasta" type="date" max={hoy} className="h-10" value={hasta} aria-invalid={invalido} aria-describedby={error} onChange={(e) => setHasta(e.target.value)} />
      </div>
      <div className="flex h-10 items-center gap-2">
        <Checkbox id="serie-historial" checked={historial} onCheckedChange={(marcado) => setHistorial(marcado === true)} />
        <Label htmlFor="serie-historial">{t('Incluir valores reemplazados')}</Label>
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="lg">{t('Buscar')}</Button>
        <Button type="button" size="lg" variant="outline" onClick={limpiar}>{t('Limpiar filtros')}</Button>
      </div>
      {invalido && <p id="serie-rango-error" role="alert" className="w-full text-sm text-destructive">{t('La fecha final no puede ser anterior a la inicial.')}</p>}
    </form>
  )
}
