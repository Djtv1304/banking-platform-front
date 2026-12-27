import { LOCALES, type Language } from '@/shared/i18n/language-store'
import { translate } from '@/shared/i18n/catalog'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { cn } from '@/shared/lib'
import { EstadoPantalla, Paginacion } from '@/shared/ui'
import { nombreOperacion } from '@/features/auditoria/lib/presentacion'
import type { ColumnaCatalogo, VistaReporte } from '@/features/reportes/api/reportes.contract'

interface VistaPreviaReporteProps {
  titulo: string
  columnas: readonly ColumnaCatalogo[]
  vista: VistaReporte | undefined
  cargando: boolean
  error: unknown
  page: number
  pageSize: number
  onCambiarPagina: (page: number) => void
  onReintentar?: () => void
}

const FECHA_HORA_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/
const SOLO_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/
const COLUMNAS_OPERACION = ['operacion', 'operación', 'codigoOperacion']

/** Fechas ISO a formato local de Ecuador; códigos de operación a su etiqueta. Solo presentación. */
function formatearTexto(valor: string, clave: string, idioma: Language): string {
  const dia = SOLO_FECHA.exec(valor)
  if (dia && idioma === 'en') return `${dia[2]}/${dia[3]}/${dia[1]}`
  if (dia) return `${dia[3]}/${dia[2]}/${dia[1]}`
  if (FECHA_HORA_ISO.test(valor)) {
    const iso = /(Z|[+-]\d{2}:?\d{2})$/.test(valor) ? valor : `${valor}Z`
    const fecha = new Date(iso)
    if (!Number.isNaN(fecha.getTime())) return fecha.toLocaleString(LOCALES[idioma], { timeZone: 'America/Guayaquil', dateStyle: 'short', timeStyle: 'medium' })
  }
  return COLUMNAS_OPERACION.includes(clave) ? (nombreOperacion(valor, idioma) ?? valor) : valor
}

function formatearCelda(idioma: Language, valor: unknown, tipo: ColumnaCatalogo['tipo'], clave = ''): string {
  if (valor === null || valor === undefined || valor === '') return '—'
  if (typeof valor === 'boolean') return translate(idioma, valor ? 'Sí' : 'No')
  if (typeof valor === 'number') {
    return Number.isFinite(valor)
      ? tipo === 'numero'
        ? valor.toLocaleString(LOCALES[idioma])
        : String(valor)
      : '—'
  }
  if (typeof valor === 'string') return formatearTexto(valor, clave, idioma)
  return String(valor)
}

/** Vista previa paginada con totales; renderiza todos los valores únicamente como texto. */
export function VistaPreviaReporte({
  titulo,
  columnas,
  vista,
  cargando,
  error,
  page,
  pageSize,
  onCambiarPagina,
  onReintentar,
}: VistaPreviaReporteProps) {
  const t = useTranslate()
  const idioma = useLanguage()
  if (error) {
    return <EstadoPantalla estado="error" error={error} reintentar={onReintentar} />
  }

  if (cargando && !vista) {
    return <EstadoPantalla estado="cargando" titulo={t('Generando vista previa…')} />
  }

  if (!vista) return null

  if (vista.items.length === 0) {
    return (
      <EstadoPantalla
        estado="vacio"
        titulo={t('Sin resultados')}
        descripcion={t('No se encontraron registros con los filtros indicados.')}
      />
    )
  }

  const totalPaginas = Math.max(1, Math.ceil(vista.total / pageSize))
  const tieneTotales = columnas.some((col) => col.total && col.clave in vista.totales)

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
      <div className="overflow-x-auto" aria-busy={cargando ? true : undefined}>
        <table aria-label={titulo} className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              {columnas.map((col) => (
                <th
                  key={col.clave}
                  scope="col"
                  className={cn('px-3 py-2.5 font-medium', col.tipo === 'numero' && 'text-right')}
                >
                  {col.titulo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {vista.items.map((fila, idx) => (
              <tr key={idx} className="border-b border-border">
                {columnas.map((col) => (
                  <td
                    key={col.clave}
                    className={cn(
                      'px-3 py-2.5 text-heading',
                      col.tipo === 'numero' && 'text-right tabular-nums',
                    )}
                  >
                    {formatearCelda(idioma, fila[col.clave], col.tipo, col.clave)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {tieneTotales && (
            <tfoot>
              <tr className="border-t-2 border-border bg-muted/40 font-semibold text-heading">
                {columnas.map((col, idx) => {
                  const tieneValor = col.total && col.clave in vista.totales
                  return (
                    <td
                      key={col.clave}
                      className={cn(
                        'px-3 py-2.5',
                        col.tipo === 'numero' && 'text-right tabular-nums',
                      )}
                    >
                      {tieneValor
                        ? formatearCelda(idioma, vista.totales[col.clave], 'numero')
                        : idx === 0
                          ? t('Totales')
                          : ''}
                    </td>
                  )
                })}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <Paginacion
        resumen={t('{total} registros · página {page} de {pages}', { total: vista.total, page, pages: totalPaginas })}
        page={page}
        totalPaginas={totalPaginas}
        ocupado={cargando}
        onCambiar={onCambiarPagina}
      />
    </section>
  )
}
