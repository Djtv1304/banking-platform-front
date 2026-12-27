import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import { VistaPreviaReporte } from '@/features/reportes/components/VistaPreviaReporte'
import { erroresFiltros } from '@/features/reportes/lib/filtros'
import { translate } from '@/shared/i18n/catalog'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

it('localiza el error pendiente sin interpretar etiquetas de usuario', () => {
  const errores = erroresFiltros([
    { nombre: 'desde', tipo: 'fecha', obligatorio: false, etiqueta: 'Todos', opciones: [] },
  ], {}, 30)
  expect(errores.desde((key, values) => translate('en', key, values))).toContain('Todos')
  expect(errores.desde((key, values) => translate('es', key, values))).toContain('«Todos»')
})

it('localiza la vista en inglés conservando datos y títulos propios del cliente', () => {
  const html = renderToStaticMarkup(
    <TranslationScope.Provider value="en">
      <VistaPreviaReporte
        titulo="Preview of QA"
        columnas={[
          { clave: 'nombre', titulo: 'Clientes', tipo: 'texto', total: false },
          { clave: 'activo', titulo: 'QA', tipo: 'texto', total: false },
          { clave: 'monto', titulo: 'USD', tipo: 'numero', total: true },
        ]}
        vista={{ items: [{ nombre: 'Todos', activo: true, monto: 2345.67 }], total: 1, totales: { monto: 2345.67 }, page: 1, pageSize: 25 }}
        cargando={false}
        error={null}
        page={1}
        pageSize={25}
        onCambiarPagina={() => {}}
      />
    </TranslationScope.Provider>,
  )
  for (const text of ['Clientes', 'Todos', 'Yes', '2,345.67', 'Totals', 'page 1 of 1']) expect(html).toContain(text)
})
