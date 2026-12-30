import { useState } from 'react'
import { ArrowLeft, ChartLine } from 'lucide-react'
import { Link, useNavigate } from 'react-router'

import type { Serie } from '@/features/parametros/api/series.contract'
import { SerieDialog } from '@/features/parametros/components/SerieDialog'
import { usePresentacionSerie } from '@/features/parametros/hooks/usePresentacionSerie'
import { useEdicionSeries, useSeries } from '@/features/parametros/hooks/useSeries'
import { ETIQUETA_PERIODICIDAD, ETIQUETA_UNIDAD, mensajeErrorSerie } from '@/features/parametros/lib/series'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Badge, Button, ErrorApi, TablaPaginada, type ColumnaTabla } from '@/shared/ui'

const rutaSerie = (codigo: string) => `/parametros/series-indices/${encodeURIComponent(codigo)}`

/** PAR-I03 (#869) · Tasas e índices de la institución con su último valor. ADMIN desde la Matriz crea series; las oficiales, el administrador de plataforma. */
export function SeriesIndicesPage() {
  const t = useTranslate()
  const known = useTranslateKnown()
  const ver = usePresentacionSerie()
  const navigate = useNavigate()
  const series = useSeries()
  const { puedeEditar, puedeEditarOficiales, fueraDeMatriz } = useEdicionSeries()
  const [creando, setCreando] = useState(false)

  const columnas: ColumnaTabla<Serie>[] = [
    {
      id: 'nombre',
      titulo: t('Nombre'),
      celda: (s) => (
        <>
          <Link to={rutaSerie(s.codigo)} className="font-medium text-link underline-offset-4 hover:underline">{s.nombre}</Link>
          {s.oficial && <Badge variant="outline" className="ml-2">{t('Oficial')}</Badge>}
          <span className="block text-xs text-muted-foreground">{s.codigo}</span>
        </>
      ),
    },
    { id: 'unidad', titulo: t('Unidad'), celda: (s) => t(ETIQUETA_UNIDAD[s.unidad]) },
    { id: 'periodicidad', titulo: t('Periodicidad'), celda: (s) => t(ETIQUETA_PERIODICIDAD[s.periodicidad]) },
    { id: 'fuente', titulo: t('Fuente'), celda: (s) => s.fuente },
    { id: 'valor', titulo: t('Último valor'), derecha: true, celda: (s) => (s.ultimoValor == null ? '—' : ver.valor(s.ultimoValor, s.unidad)) },
    { id: 'fecha', titulo: t('Fecha'), derecha: true, celda: (s) => (s.ultimaFecha ? ver.fecha(s.ultimaFecha) : '—') },
  ]

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <Button asChild variant="ghost" className="-ml-2.5 w-fit text-muted-foreground"><Link to="/parametros"><ArrowLeft aria-hidden /> {t('Volver a parámetros')}</Link></Button>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="flex items-center gap-3 text-[40px] font-bold tracking-tight text-heading"><ChartLine aria-hidden />{t('Tasas e índices')}</h1>
        {puedeEditar && <Button onClick={() => setCreando(true)}>{t('Nueva serie')}</Button>}
      </header>
      {fueraDeMatriz && <Aviso>{t('Las tasas e índices solo se cambian desde la agencia Matriz.')}</Aviso>}
      {series.isError ? (
        <ErrorApi error={series.error} mensaje={mensajeErrorSerie(series.error, 'consultar', known)} reintentar={() => void series.refetch()} />
      ) : (
        <TablaPaginada
          etiqueta={t('Tasas e índices')}
          columnas={columnas}
          filas={series.data ?? []}
          claveFila={(s) => s.codigo}
          estado={{ cargando: series.isPending, vacio: { titulo: t('No hay series registradas') } }}
        />
      )}
      {creando && <SerieDialog puedeOficial={puedeEditarOficiales} onCerrar={() => setCreando(false)} onCreada={(serie) => void navigate(rutaSerie(serie.codigo))} />}
    </div>
  )
}
