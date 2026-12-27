import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

/** Simulates a store update while a modal owns focus. This is not a user interaction. */
async function simulateLanguageUpdate(page: Page, target: 'es' | 'en') {
  await page.evaluate(async (language) => {
    const modulePath = '/src/shared/i18n/language-store.ts'
    const { useLanguageStore } = await import(modulePath)
    useLanguageStore.getState().setPreference(language)
  }, target)
  await expect(page.locator('html')).toHaveAttribute('lang', target)
}

const group = { idGrupoProducto: 1, codigo: 'CTA', nombre: 'Cuentas', naturaleza: 'Cuenta', descripcion: 'Descripción propia ñ', orden: 10, estado: 'A' }
const contributions = { ...group, idGrupoProducto: 2, codigo: 'APO', nombre: 'Aportaciones propias', orden: 30 }
const model = { idSubProducto: 41, idProducto: 9, codigoSubProducto: 'AHO-QA-01', nombreSubProducto: 'Modelo propio ñ', estado: 'A', estadoCatalogo: 'Borrador', fechaRegistro: '2026-11-19T12:00:00Z' }
const product = { idProducto: 9, codigoProducto: 'AHO-QA', nombreProducto: 'Cuenta propia ñ', descripcion: 'Descripción propia ñ', tipoProducto: 'Cuenta', tipoCuenta: 'Ahorro', idGrupoProducto: 1, codigoGrupo: 'CTA', nombreGrupo: 'Cuentas', permiteOperacionesPresenciales: true, estado: 'A', estadoCatalogo: 'Borrador', subproductos: [model] }
const certificate = { ...product, idProducto: 10, codigoProducto: 'APO001', nombreProducto: 'Certificado propio ñ', tipoCuenta: 'CERTIFICADO_APORTACION', idGrupoProducto: 2, codigoGrupo: 'APO', nombreGrupo: contributions.nombre, subproductos: [] }
const catalog = { clave: 'grupos-producto', nombre: 'Tipos de productos', descripcion: 'Tipos de productos', permiteCrear: true, ambito: 'productos', campos: [{ nombre: 'nombre', etiqueta: 'Nombre', tipo: 'texto', editable: true, nulo: false }], camposAlta: [] }
const links = { tasasInteres: [], comisiones: [], seguros: [], sistemasAmortizacion: [] }
const preview = { ejemplo: '12300000001', estadoSecuencia: 'DISPONIBLE', agenciaEjemplo: null }

type ListScenario = 'normal' | 'states' | 'forbidden' | 'no-groups' | 'no-products' | 'links-forbidden' | 'detail-forbidden'

async function prepare(page: Page, readonly = false, scenario: ListScenario = 'normal') {
  const writes: string[] = []
  const agency = { idAgencia: '001', codigo: '001', nombre: 'Matriz QA', estado: 'A', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito' }
  const fixtures: Record<string, unknown> = {
    '/auth/me': { idUsuario: 'qa-productos', nombre: 'Operador QA', email: 'qa@example.invalid', idOrganizacion: null, idAgencia: '001', roles: [readonly ? 'SUPERVISOR' : 'ADMIN'], permisos: readonly ? ['prd-consultar'] : ['prd-consultar', 'prd-editar', 'prd-condicion', 'prd-numeracion', 'prd-estado'] },
    '/auth/agencias': { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agency], agenciasPermitidas: [agency], requiereSeleccionAgencia: false, alcanceGlobal: !readonly },
    '/aprobaciones/accesos': { puedeVer: true, puedeSolicitar: !readonly, pendientesParaMi: 0, diasResaltar: 30 },
    '/aprobaciones/notificaciones': { items: [], total: 0 },
    '/catalogos/agencias': [agency],
    '/productos': scenario === 'no-products' ? [] : scenario === 'states' ? [
      product,
      { ...product, idProducto: 11, codigoProducto: 'AHO-QA-11', nombreProducto: 'Retirada QA', estadoCatalogo: 'Retirado', subproductos: [] },
      { ...product, idProducto: 12, codigoProducto: 'AHO-QA-12', nombreProducto: 'Suspendida QA', estadoCatalogo: 'Suspendido', subproductos: [model, { ...model, idSubProducto: 42, codigoSubProducto: 'AHO-QA-02', nombreSubProducto: 'Segundo QA' }] },
    ] : [product, certificate],
    '/productos/grupos': scenario === 'no-groups' ? [] : [group, contributions],
    '/productos/9': product,
    '/productos/10': certificate,
    '/productos/9/vinculos': links,
    '/productos/tipos': [{ idTipoProducto: 1, codigo: 'AHO', nombre: 'Cuenta de ahorro', tipoProducto: 'Cuenta', tipoCuenta: 'Ahorro' }],
    '/productos/subproductos/41/ficha': { producto: product, subproducto: model, elegibilidad: { edadMinima: 18, tipoClientePermitido: 'Ambos' }, tasas: [], comisiones: [], seguros: [], sistemasAmortizacion: [], cupos: [] },
    '/productos/subproductos/41/vinculos': links,
    '/productos/subproductos/41/vigencias': { fechaConsulta: '2026-11-19', condiciones: [], cupos: [], restricciones: [], solicitudes: [], tiposRestriccion: [{ codigo: 'SIN_RETIROS_DIAS', nombre: 'Regla propia ñ', usaDias: true, usaMonto: false, usaCantidad: false }] },
    '/productos/subproductos/41/cupos': [],
    '/productos/subproductos/41/activacion': { completa: false, puntos: [] },
    '/productos/subproductos/41/numeracion': { ...preview, regla: null, historial: [], usada: false, solicitudPendiente: null },
    '/contabilidad/cuentas-producto/subproductos/41': { idSubProducto: 41, codigoSubProducto: model.codigoSubProducto, idTipoProducto: 1, tipoTarjeta: null, aviso: null, roles: [], faltantes: [] },
    '/catalogos/administracion': [catalog],
    '/catalogos/administracion/grupos-producto': [],
    '/catalogos/redes': [],
    '/catalogos/tasas-interes': [],
    '/catalogos/comisiones': [],
    '/catalogos/seguros': [],
    '/catalogos/sistemas-amortizacion': [],
    '/institucion': { nombre: 'Cooperativa QA', sitioWeb: null, logoUrl: null, origen: 'ENTIDAD' },
  }
  await page.addInitScript(() => { if (!localStorage.getItem('enquocoop-language')) localStorage.setItem('enquocoop-language', 'es') })
  await page.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== 'http://127.0.0.1:5176') return route.abort('blockedbyclient')
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const pathname = url.pathname.replace(/^\/api\/v1/, '')
    if (request.method() === 'POST' && pathname === '/auth/refresh') return route.fulfill({ status: 204 })
    if (request.method() === 'POST' && pathname === '/productos/subproductos/41/numeracion/ejemplo') return route.fulfill({ json: preview })
    if (request.method() !== 'GET') {
      writes.push(request.method() + ' ' + pathname)
      return route.fulfill({ status: 405, json: { code: 'ESCRITURA_PROHIBIDA_EN_PRUEBA' } })
    }
    if ((scenario === 'forbidden' && pathname === '/productos/grupos') ||
        (scenario === 'detail-forbidden' && pathname === '/productos/subproductos/41/ficha') ||
        (scenario === 'links-forbidden' && pathname === '/productos/9/vinculos')) {
      return route.fulfill({ status: 403, json: { code: 'FORBIDDEN', detail: 'Denegado QA' } })
    }
    if (Object.hasOwn(fixtures, pathname)) return route.fulfill({ json: fixtures[pathname] })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return writes
}

test('Consulta conserva estados, conteos y rutas de los subproductos', async ({ page }) => {
  const writes = await prepare(page, true, 'states')
  await page.goto('/productos?grupo=CTA')
  const main = page.getByRole('main')
  for (const language of ['es', 'en', 'es'] as const) {
    if (await page.locator('html').getAttribute('lang') !== language) await switchLanguage(page, language)
    const es = language === 'es'
    for (const [id, status, count] of [
      [9, es ? 'Borrador' : 'Draft', es ? '1 modelo comercial' : '1 commercial model'],
      [11, es ? 'Retirado' : 'Retired', es ? '0 modelos comerciales' : '0 commercial models'],
      [12, es ? 'Suspendido' : 'Suspended', es ? '2 modelos comerciales' : '2 commercial models'],
    ] as const) {
      const link = main.locator(`a[href="/productos/${id}"]`)
      await expect(link).toHaveCount(1)
      await expect(link.getByText(status, { exact: true })).toBeVisible()
      await expect(link.getByText(count, { exact: true })).toBeVisible()
    }
  }
  expect(writes).toEqual([])
})

test('Consulta de Productos conserva los datos propios y los permisos al cambiar de idioma', async ({ page }) => {
  const writes = await prepare(page, true)
  await page.goto('/productos?grupo=CTA')
  const original = await page.evaluateHandle(() => document)
  const main = page.getByRole('main')
  await expect(main.getByText('Solo consulta', { exact: true })).toBeVisible()
  for (const language of ['en', 'es'] as const) {
    await switchLanguage(page, language)
    await expect(main.getByText(language === 'es' ? 'Solo consulta' : 'Read only', { exact: true })).toBeVisible()
    await expect(main.getByText('Cuenta propia ñ', { exact: true })).toBeVisible()
    await expect(main.getByText('Descripción propia ñ', { exact: true })).toBeVisible()
    await expect(main.getByRole('button', { name: /^(Nuevo subproducto|New subproduct|Tipos de productos|Product types)$/ })).toHaveCount(0)
  }
  await main.getByRole('searchbox').fill('ninguna-coincidencia-ñ')
  await expect(main.getByText('Ningún subproducto coincide con los filtros.')).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(main.getByText('No subproducts match the filters.')).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(main.getByRole('searchbox')).toHaveValue('ninguna-coincidencia-ñ')
  await main.getByRole('searchbox').clear()
  await expect(main.getByText('Cuenta propia ñ', { exact: true })).toBeVisible()
  expect(await page.evaluate(d => d === document, original)).toBe(true)
  expect(writes).toEqual([])
})

const listScenarios = [
  ['forbidden', 'No tienes permiso para esta operación.', "You don't have permission for this operation."],
  ['no-groups', 'Todavía no hay tipos de productos.', 'There are no product types yet.'],
  ['no-products', 'Cuentas todavía no tiene subproductos.', 'Accounts has no subproducts yet.'],
] as const

for (const [scenario, es, en] of listScenarios) {
  test(`Listado de Productos traduce el aviso sin recargar: ${scenario}`, async ({ page }) => {
    const writes = await prepare(page, true, scenario)
    await page.goto('/productos?grupo=CTA')
    const original = await page.evaluateHandle(() => document)
    const main = page.getByRole('main')
    await expect(main.getByText(es)).toBeVisible()
    await switchLanguage(page, 'en')
    await expect(main.getByText(en)).toBeVisible()
    await switchLanguage(page, 'es')
    await expect(main.getByText(es)).toBeVisible()
    expect(await page.evaluate(d => d === document, original)).toBe(true)
    expect(writes).toEqual([])
  })
}

test('Ficha de subproducto muestra el 403 propio en ambos idiomas', async ({ page }) => {
  const writes = await prepare(page, false, 'detail-forbidden')
  await page.goto('/productos/subproductos/41/ficha')
  const main = page.getByRole('main')
  await expect(main.getByText('No tienes permiso para esta operación.')).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(main.getByText("You don't have permission for this operation.")).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(main.getByText('No tienes permiso para esta operación.')).toBeVisible()
  expect(writes).toEqual([])
})

test('Vínculos de producto muestra el 403 propio en ambos idiomas', async ({ page }) => {
  const writes = await prepare(page, false, 'links-forbidden')
  await page.goto('/productos/9')
  await page.getByRole('button', { name: 'Tasas y cargos' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('No tienes permiso para esta operación.')).toBeVisible()
  await simulateLanguageUpdate(page, 'en')
  await expect(dialog.getByText("You don't have permission for this operation.")).toBeVisible()
  await simulateLanguageUpdate(page, 'es')
  await expect(dialog.getByText('No tienes permiso para esta operación.')).toBeVisible()
  expect(writes).toEqual([])
})

test('Programación mantiene restricciones y explica los cupos en ambos idiomas', async ({ page }) => {
  const writes = await prepare(page)
  await page.goto('/productos/subproductos/41/condiciones')
  const dialog = page.getByRole('dialog')
  await page.getByRole('tab', { name: 'Restricciones' }).click()
  await page.getByRole('button', { name: 'Programar nuevo conjunto' }).click()
  await expect(dialog.getByLabel('Tipo de restricción')).toHaveValue('SIN_RETIROS_DIAS')
  await dialog.getByLabel('Descripción').fill('Regla propia ñ / 01')
  await dialog.getByLabel('Días').fill('7')
  await simulateLanguageUpdate(page, 'en')
  await expect(dialog.getByLabel('Restriction type')).toHaveValue('SIN_RETIROS_DIAS')
  await expect(dialog.getByLabel('Description')).toHaveValue('Regla propia ñ / 01')
  await expect(dialog.getByLabel('Days')).toHaveValue('7')
  await simulateLanguageUpdate(page, 'es')
  await expect(dialog.getByLabel('Descripción')).toHaveValue('Regla propia ñ / 01')
  await expect(dialog.getByLabel('Días')).toHaveValue('7')
  await page.keyboard.press('Escape')
  await page.getByRole('tab', { name: 'Cupos por canal' }).click()
  await page.getByRole('button', { name: 'Programar nuevo conjunto' }).click()
  await expect(dialog.getByText(/márcalo y completa sus importes/)).toBeVisible()
  await simulateLanguageUpdate(page, 'en')
  await expect(dialog.getByText(/The request includes the full set of channels/)).toBeVisible()
  await simulateLanguageUpdate(page, 'es')
  await expect(dialog.getByText(/se aplicará el menor entre el límite/)).toBeVisible()
  expect(writes).toEqual([])
})

test('Productos conserva filtros y texto propio; formulario en ambos idiomas y simulación de estado abierto', async ({ page }) => {
  const writes = await prepare(page)
  await page.goto('/productos?grupo=CTA')
  const original = await page.evaluateHandle(() => document)
  const search = page.getByRole('main').getByRole('searchbox')
  const state = page.getByRole('main').getByRole('combobox')
  const dialog = page.getByRole('dialog')
  await search.fill('Cuenta propia')
  await state.selectOption('Borrador')
  await page.getByRole('button', { name: 'Nuevo subproducto', exact: true }).click()
  await dialog.locator('#producto-codigo').fill('A')
  await dialog.locator('#producto-nombre').fill('Borrador exacto ñ / 123')
  await dialog.getByRole('button', { name: 'Crear en Borrador' }).click()
  await expect(dialog.getByText('Usa de 3 a 10 letras, números o guiones, sin espacios.')).toBeVisible()
  await test.step('SIMULACIÓN de estado: borrador y validación reactivos con modal abierto', async () => {
    await simulateLanguageUpdate(page, 'en')
    await expect(dialog.getByRole('heading', { name: 'New subproduct for Accounts' })).toBeVisible()
    await expect(dialog.getByText('Use 3 to 10 letters, numbers, or hyphens, without spaces.')).toBeVisible()
    await expect(dialog.locator('#producto-codigo')).toHaveValue('A')
    await expect(dialog.locator('#producto-nombre')).toHaveValue('Borrador exacto ñ / 123')
    await simulateLanguageUpdate(page, 'es')
    await expect(dialog.getByText('Usa de 3 a 10 letras, números o guiones, sin espacios.')).toBeVisible()
    await expect(dialog.locator('#producto-nombre')).toHaveValue('Borrador exacto ñ / 123')
  })
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await switchLanguage(page, 'en')
  await expect(search).toHaveValue('Cuenta propia')
  await expect(state).toHaveValue('Borrador')
  await expect(page.getByText('Descripción propia ñ', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'New subproduct', exact: true }).click()
  await expect(dialog.getByRole('heading', { name: 'New subproduct for Accounts' })).toBeVisible()
  await dialog.locator('#producto-codigo').fill('A')
  await dialog.locator('#producto-nombre').fill('Borrador exacto ñ / 123')
  await dialog.getByRole('button', { name: /create.*draft/i }).click()
  await expect(dialog.getByText('Use 3 to 10 letters, numbers, or hyphens, without spaces.')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Product types', exact: true }).click()
  await expect(dialog.getByRole('heading', { name: 'Product types', exact: true }).first()).toBeVisible()
  await page.keyboard.press('Escape')
  await switchLanguage(page, 'es')
  await expect(search).toHaveValue('Cuenta propia')
  await expect(state).toHaveValue('Borrador')
  await expect(page.getByText('Descripción propia ñ', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Tipos de productos', exact: true }).click()
  await expect(dialog.getByRole('heading', { name: 'Tipos de productos', exact: true }).first()).toBeVisible()
  expect(await page.evaluate(d => d === document, original)).toBe(true)
  expect(writes).toEqual([])
})

test('detalle, ficha, programación y numeración siguen el idioma y preservan entradas', async ({ page }) => {
  test.setTimeout(90_000)
  const writes = await prepare(page)
  await page.goto('/productos/10')
  await page.getByRole('button', { name: 'Modelo comercial', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('#sub-codigo')).toHaveValue('APO001-STD')
  await dialog.locator('#sub-nombre').fill('Aporte propio ñ')
  await test.step('SIMULACIÓN de estado: modelo abierto conserva nombre y código', async () => {
    await simulateLanguageUpdate(page, 'en')
    await expect(dialog.locator('#sub-nombre')).toHaveValue('Aporte propio ñ')
    await expect(dialog.getByRole('heading')).toContainText('Certificado propio ñ')
    await simulateLanguageUpdate(page, 'es')
    await expect(dialog.locator('#sub-codigo')).toHaveValue('APO001-STD')
  })

  await page.goto('/productos/9')
  await page.getByRole('button', { name: 'Parámetros de AHO-QA-01' }).click()
  await expect(dialog.getByRole('heading', { name: 'Parámetros de Modelo propio ñ', exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Cerrar', exact: true }).last().click()
  await switchLanguage(page, 'en')
  await page.getByRole('button', { name: 'Settings for AHO-QA-01' }).click()
  await expect(dialog.getByRole('heading', { name: 'Parameters for Modelo propio ñ' })).toBeVisible()
  await page.keyboard.press('Escape')
  await switchLanguage(page, 'es')
  await page.getByRole('link', { name: 'Ficha de AHO-QA-01' }).click()
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Eligibility', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Modelo propio ñ' })).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(page.getByRole('heading', { name: 'Elegibilidad', exact: true })).toBeVisible()

  await page.goto('/productos/subproductos/41/condiciones')
  await page.getByRole('button', { name: 'Programar nuevo conjunto' }).click()
  await dialog.getByLabel('Monto mínimo de apertura (USD)').fill('12.34')
  await test.step('SIMULACIÓN de estado: programación abierta conserva importe', async () => {
    await simulateLanguageUpdate(page, 'en')
    await expect(dialog.getByLabel('Minimum opening amount (USD)')).toHaveValue('12.34')
    await simulateLanguageUpdate(page, 'es')
    await expect(dialog.getByLabel('Monto mínimo de apertura (USD)')).toHaveValue('12.34')
  })
  await dialog.getByRole('button', { name: 'Volver', exact: true }).click()
  await switchLanguage(page, 'en')
  await page.getByRole('button', { name: 'Schedule new set' }).click()
  await expect(dialog.getByLabel('Minimum opening amount (USD)')).toBeVisible()
  await page.keyboard.press('Escape')
  await switchLanguage(page, 'es')
  await page.getByRole('tab', { name: 'Tasas y cargos' }).click()
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Rates, fees, and insurance' })).toBeVisible()
  await switchLanguage(page, 'es')
  await page.getByRole('tab', { name: 'Numeración' }).click()
  await page.getByLabel('Prefijo').fill('123')
  await expect(page.getByText(preview.ejemplo, { exact: true })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(page.getByLabel('Prefix')).toHaveValue('123')
  await switchLanguage(page, 'es')
  await expect(page.getByLabel('Prefijo')).toHaveValue('123')
  expect(writes).toEqual([])
})

test('consulta de solo lectura conserva permisos cuando cambia el idioma', async ({ page }) => {
  const writes = await prepare(page, true)
  await page.goto('/productos/subproductos/41/condiciones')
  await expect(page.getByText('Solo tiene permisos de lectura.', { exact: true })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(page.getByText('You have read-only access.', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Schedule new set' })).toHaveCount(0)
  await switchLanguage(page, 'es')
  await expect(page.getByRole('button', { name: 'Programar nuevo conjunto' })).toHaveCount(0)
  expect(writes).toEqual([])
})

test('selector compacto solo en encabezado y sin control de idioma en diálogos', async ({ page }) => {
  const writes = await prepare(page)
  await page.goto('/productos?grupo=CTA')
  const header = page.getByRole('banner')
  const language = header.getByRole('button', { name: 'Idioma', exact: true })
  await expect(language).toBeVisible()
  const bounds = await language.boundingBox()
  expect(bounds?.width).toBe(36)
  expect(bounds?.height).toBe(36)
  await page.getByRole('button', { name: 'Nuevo subproducto', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: /^(Idioma|Language)$/ })).toHaveCount(0)
  await page.keyboard.press('Tab')
  expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await language.focus()
  await page.keyboard.press('Enter')
  await page.getByRole('menuitemradio', { name: 'English', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.getByRole('button', { name: 'New subproduct', exact: true }).click()
  await expect(dialog.getByRole('heading', { name: 'New subproduct for Accounts' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: /^(Idioma|Language)$/ })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(header.getByRole('button', { name: 'Language', exact: true })).toBeVisible()
  expect(writes).toEqual([])
})
