import { expect, test, type Page } from '@playwright/test'
import { access } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))

// Serve the production build to Chrome in-process. The scenario needs neither
// shared services nor a Vite server listening on a TCP port.
test.beforeEach(async ({ page }) => {
  const index = path.join(dist, 'index.html')
  await access(index).catch(() => { throw new Error('Run npm run build before the language scenario.') })
  await page.route('https://enquo-idioma.test/**', async route => {
    const pathname = new URL(route.request().url()).pathname
    const asset = /^\/assets\/[a-zA-Z0-9._-]+$/.test(pathname)
      ? path.join(dist, pathname.slice(1))
      : index
    await route.fulfill({ path: asset })
  })
})

const heading = { es: 'Acceso al sistema', en: 'System sign-in' } as const
const agencia = {
  idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz',
  provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true,
}
const cedula = {
  codigo: 'CED', nombre: 'Cédula', algoritmo: 'EC_CEDULA', patronCaracteres: 'DIGITOS',
  longitudMinima: 10, longitudMaxima: 10, aplicaNatural: true, aplicaJuridico: false,
  digitoVerificadorBloquea: true, requierePais: false, requiereVencimiento: false,
  permitePrincipal: true, accionAlVencer: 'Avisar', activo: true, version: 'QA',
}
const ruc = { ...cedula, codigo: 'RUC', nombre: 'RUC', algoritmo: 'EC_RUC',
  longitudMinima: 13, longitudMaxima: 13, aplicaNatural: false, aplicaJuridico: true }

const fichaQA = {
  idCliente: 42, identificacion: '******4065', tipoDocumento: 'C', tipoCliente: 'Natural',
  nombres: 'Ana QA', apellidos: 'Prueba', razonSocial: null, estado: 'Activo',
  email: 'a***@example.invalid', telefonoCelular: '******4567', telefonoConvencional: null,
  nombreComercial: null, estadoCivil: 'Soltero', idActividadEconomica: null,
  fechaNacimiento: null, fechaNacimientoEnmascarada: '2000', fechaRegistro: '2026-11-06T10:00:00Z',
  direcciones: [], emailVerificado: false, idAgenciaRegistro: '001',
}

test('recupera filtros y página solo al volver desde la ficha', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'languages', { configurable: true, value: ['es-EC'] }))
  await mockApi(page, true)
  let total = 30
  await page.route('**/api/v1/clientes/busqueda', async route => {
    const body = route.request().postDataJSON() as { page: number }
    await route.fulfill({ json: { items: [fichaQA], page: body.page, pageSize: 20, total } })
  })
  await page.goto('/clientes-busqueda')
  await page.locator('#clientes-nombre').fill('Ana')
  await page.locator('#clientes-estado').selectOption('Activo')
  await expect(page.getByRole('button', { name: 'Siguiente' })).toBeEnabled()
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await expect(page.getByText(/Página 2 de 2/)).toBeVisible()
  await page.locator('main a[href="/clientes-busqueda/42"]').click()
  await page.getByRole('link', { name: 'Volver a la búsqueda' }).click()
  await expect(page.locator('#clientes-nombre')).toHaveValue('Ana')
  await expect(page.locator('#clientes-estado')).toHaveValue('Activo')
  await expect(page.getByText(/Página 2 de 2/)).toBeVisible()
  expect(page.url()).not.toContain('Ana')
  expect(await page.evaluate(() => JSON.stringify(history.state))).not.toContain('Ana')
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain('Ana')
  await page.locator('main a[href="/clientes-busqueda/42"]').click()
  total = 1
  await page.getByRole('link', { name: 'Volver a la búsqueda' }).click()
  await expect(page.getByText(/Página 1 de 1/)).toBeVisible()
  await page.getByRole('button', { name: 'Limpiar' }).click()
  await expect(page.locator('#clientes-nombre')).toHaveValue('')
  await expect(page.locator('#clientes-estado')).toHaveValue('')
  await page.goto('/clientes-busqueda/42')
  await page.getByRole('link', { name: 'Volver a la búsqueda' }).click()
  await expect(page.locator('#clientes-nombre')).toHaveValue('')
})

async function mockApi(page: Page, authenticated: boolean | (() => boolean) = false, roles = ['ADMIN']) {
  const writes: string[] = []
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (request.method() !== 'GET' && /^\/api\/v1\/(?:clientes|seguridad)(?:\/|$)/.test(path)) writes.push(path)
    switch (path) {
      case '/api/v1/auth/me':
        return (typeof authenticated === 'function' ? authenticated() : authenticated)
          ? route.fulfill({ json: {
            idUsuario: 'qa-idioma', nombre: 'Operador QA', email: 'operador@example.invalid',
            roles, permisos: [], idOrganizacion: null, idAgencia: '001',
          } })
          : route.fulfill({ status: 401, json: { code: 'unauthorized' } })
      case '/api/v1/aprobaciones/accesos':
        return route.fulfill({ json: { puedeVer: true, puedeSolicitar: false, pendientesParaMi: 0, diasResaltar: 3 } })
      case '/api/v1/aprobaciones':
        return route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20, pendientesParaMi: 0, diasResaltar: 3 } })
      case '/api/v1/auth/agencias':
        return route.fulfill({ json: {
          idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia],
          agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false,
          accesoTodasAgencias: false, agenciaEsMatriz: true,
        } })
      case '/api/v1/catalogos/agencias':
        return route.fulfill({ json: [agencia] })
      case '/api/v1/seguridad/accesos/configuracion':
        return route.fulfill({ json: {
          modelo: 'FUNCIONES_POR_ROL', version: 'a'.repeat(64), activa: true, roles: ['ADMIN', 'ASESOR'],
          ajustes: [], funciones: [
            { id: 'clientes.consultar', nombre: 'Consultar clientes', modulo: 'Clientes', rutas: [],
              rolesIniciales: ['ADMIN', 'ASESOR'], delegable: true, motivoProteccion: null, dependencias: [] },
            { id: 'clientes.editar', nombre: 'Editar cliente', modulo: 'Clientes', rutas: [],
              rolesIniciales: ['ADMIN'], delegable: true, motivoProteccion: null, dependencias: ['clientes.consultar'] },
            { id: 'usuarios.administrar', nombre: 'Administrar usuarios, roles y agencias', modulo: 'Seguridad', rutas: [],
              rolesIniciales: ['ADMIN'], delegable: false, motivoProteccion: 'La asignación inicial de esta función está protegida.', dependencias: [] },
          ],
        } })
      case '/api/v1/catalogos/tipos-documento':
        return route.fulfill({ json: [cedula, ruc] })
      case '/api/v1/catalogos/paises':
        return route.fulfill({ json: [{ codigoPais: 'ECU', codigoNumerico: '218', nombrePais: 'Ecuador' }] })
      case '/api/v1/catalogos/paises/ECU/ciudades':
        return route.fulfill({ json: [{ idCiudad: 1, codigoPais: 'ECU', nombre: 'Quito', provincia: 'Pichincha' }] })
      case '/api/v1/catalogos/actividades-economicas':
        return route.fulfill({ json: [{ idActividadEconomica: 1, descripcion: 'Servicios QA', areaActividad: 'Comercio QA' }] })
      case '/api/v1/catalogos/tipos-antecedente':
        return route.fulfill({ json: [] })
      case '/api/v1/clientes/registro/requisitos':
        return route.fulfill({ json: { edadMayoria: 18, fechaActual: '2026-12-05' } })
      case '/api/v1/clientes/validaciones/documento':
        return route.fulfill({ json: { valida: true, existe: false, idCliente: null, tipoCoincidencia: null, estadoDocumento: null, mensaje: 'QA' } })
      case '/api/v1/clientes/busqueda':
        return route.fulfill({ json: { items: [fichaQA], page: 1, pageSize: 10, total: 1 } })
      case '/api/v1/clientes/42':
        return route.fulfill({ json: fichaQA })
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })
  return writes
}

async function expectLogin(page: Page, language: keyof typeof heading) {
  await expect(page.locator('html')).toHaveAttribute('lang', language)
  await expect(page.getByRole('heading', { name: heading[language] })).toBeVisible()
  await expect(page).toHaveTitle(language === 'es' ? 'Sistema de gestión' : 'Management system')
}

for (const [locale, expected] of [['es-EC', 'es'], ['en-US', 'en'], ['fr-FR', 'es']] as const) {
  test.describe('first visit with browser locale ' + locale, () => {
    test.use({ locale })
    test('uses the browser language by default', async ({ page }) => {
      await mockApi(page)
      await page.goto('/login')
      await expectLogin(page, expected)
      const name = expected === 'es' ? 'Idioma' : 'Language'
      const trigger = page.getByRole('button', { name, exact: true })
      await expect(trigger).toHaveText(name)
      await trigger.click()
      const selected = page.getByRole('menuitemradio', { name: expected === 'es' ? 'Español' : 'English' })
      await expect(selected).toHaveAttribute('aria-checked', 'true')
      await expect(page.getByRole('menuitemradio')).toHaveCount(2)
      await expect(page.getByRole('menuitemradio').first().getByText('es', { exact: true })).toBeVisible()
      await expect(page.getByRole('menuitemradio').last().getByText('en', { exact: true })).toBeVisible()
      expect(await page.evaluate(() => localStorage.getItem('enquocoop-language'))).toBeNull()
    })
  })
}

test('legacy system preference follows the browser', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('enquocoop-language', 'system')
    Object.defineProperty(navigator, 'languages', { configurable: true, value: ['en-US'] })
  })
  await mockApi(page)
  await page.goto('/login')
  await expectLogin(page, 'en')
  await page.getByRole('button', { name: 'Language', exact: true }).click()
  await expect(page.getByRole('menuitemradio', { name: 'English' })).toHaveAttribute('aria-checked', 'true')
})

test('automatic language follows the first supported browser preference', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { configurable: true, value: ['fr-FR', 'en-GB', 'es-EC'] })
  })
  await mockApi(page)
  await page.goto('/login')
  await expectLogin(page, 'en')
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'languages', { configurable: true, value: ['fr-FR', 'es-EC', 'en-GB'] })
    window.dispatchEvent(new Event('languagechange'))
  })
  await expectLogin(page, 'es')
})

test('keyboard selection persists through browser language changes and keeps the theme', async ({ page }, testInfo) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { configurable: true, value: ['es-EC'] })
  })
  await mockApi(page)
  await page.goto('/login?error=LOGIN_CANCELADO')
  await expectLogin(page, 'es')
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  const trigger = page.getByRole('button', { name: 'Idioma', exact: true })
  const theme = page.getByRole('button', { name: 'Cambiar a modo claro' })
  await expect(trigger).toBeVisible()
  expect((await trigger.boundingBox())?.height).toBe((await theme.boundingBox())?.height)
  await page.setViewportSize({ width: 320, height: 720 })
  await expect(trigger).toBeInViewport({ ratio: 1 })
  await expect(theme).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 1280, height: 720 })
  await trigger.focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('End')
  await expect(page.getByRole('menuitemradio', { name: 'Inglés' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expectLogin(page, 'en')
  await expect(page.getByRole('alert')).toContainText('You canceled sign-in.')
  await expect(page.getByRole('button', { name: 'Language', exact: true })).toBeFocused()
  await expect(page.getByText('$12,480.35', { exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('login-ingles.png') })

  await page.getByRole('button', { name: 'Switch to light mode' }).click()
  await page.reload()
  await expectLogin(page, 'en')
  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/)
  await page.getByRole('button', { name: 'Language' }).click()
  await page.getByRole('menuitemradio', { name: 'Spanish' }).click()
  await expectLogin(page, 'es')
  await expect(page.getByText(/12\.480,35/)).toBeVisible()
  await page.reload()
  await expectLogin(page, 'es')
  expect(await page.evaluate(() => localStorage.getItem('enquocoop-language'))).toBe('es')
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'languages', { configurable: true, value: ['en-US'] })
    window.dispatchEvent(new Event('languagechange'))
  })
  await expectLogin(page, 'es')
  await page.getByRole('button', { name: 'Idioma', exact: true }).click()
  await expect(page.getByRole('menuitemradio', { name: 'Español' })).toHaveAttribute('aria-checked', 'true')
})

test('switching language preserves a registration in progress and its validation', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { configurable: true, value: ['es-EC'] })
  })
  const writes = await mockApi(page, true)
  await page.goto('/registrar-cliente')
  await expect(page.getByRole('heading', { name: 'Registrar cliente', exact: true })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Tipo de documento' })).toHaveText('Cédula')
  await page.getByLabel('Número de documento').fill('1710034065')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()

  await expect(page.getByRole('heading', { name: 'Datos personales' })).toBeVisible()
  await page.getByLabel('Nombres', { exact: true }).fill('Ana QA')
  await expect(page.locator('#telefonoCelular-ayuda')).toContainText('Escribe solo los 9 dígitos, sin el 0 inicial')
  await page.locator('#telefonoCelular').fill('+593 99 123 4567')
  await expect(page.locator('#telefonoCelular')).toHaveValue('99 123 4567')
  await page.locator('#fechaNacimiento').fill('15')
  await page.locator('#fechaNacimiento-mes').selectOption('01')
  await page.locator('#fechaNacimiento-anio').fill('2000')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await expect(page.getByText('Ingresa los apellidos', { exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('registro-espanol.png') })

  await page.getByRole('button', { name: 'Menú de usuario' }).click()
  const menu = page.getByRole('menuitem', { name: /Idioma/ })
  await menu.press('ArrowRight')
  await page.getByRole('menuitemradio', { name: 'Inglés' }).click()

  await expect(page).toHaveURL(/\/registrar-cliente$/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Register client' })).toBeVisible()
  await expect(page.getByText('Document', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Identity check', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Personal details' })).toBeVisible()
  await expect(page.getByLabel('Given names', { exact: true })).toHaveValue('Ana QA')
  await expect(page.locator('#fechaNacimiento')).toHaveValue('15')
  await expect(page.locator('#fechaNacimiento-mes')).toHaveValue('01')
  await expect(page.locator('#fechaNacimiento-mes option:checked')).toHaveText('01 · January')
  await expect(page.locator('#fechaNacimiento-anio')).toHaveValue('2000')
  await expect(page.getByText('Enter family names', { exact: true })).toBeVisible()
  await expect(page.locator('#telefonoCelular-ayuda')).toContainText('Enter only the 9 digits without the leading 0')
  await expect(page.locator('#telefonoCelular')).toHaveValue('99 123 4567')
  expect(writes).toEqual(['/api/v1/clientes/validaciones/documento'])
  await page.screenshot({ path: testInfo.outputPath('registro-ingles.png') })

  await page.getByRole('button', { name: 'User menu' }).click()
  await page.getByRole('menuitem', { name: /Language/ }).press('ArrowRight')
  await page.getByRole('menuitemradio', { name: 'Spanish' }).click()
  await expect(page.getByLabel('Nombres', { exact: true })).toHaveValue('Ana QA')
  await expect(page.getByText('Ingresa los apellidos', { exact: true })).toBeVisible()

  await page.getByLabel('Apellidos', { exact: true }).fill('Prueba')
  await page.getByRole('combobox', { name: 'Género' }).click()
  await page.getByRole('option', { name: 'Femenino' }).click()
  await page.getByRole('combobox', { name: 'Estado civil' }).click()
  await page.getByRole('option', { name: 'Soltero/a' }).click()
  await page.getByLabel('Teléfono celular (Ecuador)').fill('991234567')
  await page.getByLabel('Correo electrónico').fill('ana@example.invalid')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()

  await expect(page.getByRole('heading', { name: 'Direcciones del cliente' })).toBeVisible()
  await page.getByRole('combobox', { name: 'Provincia' }).click()
  await page.getByRole('option', { name: 'Pichincha' }).click()
  await page.getByRole('combobox', { name: 'Ciudad' }).click()
  await page.getByRole('option', { name: 'Quito' }).click()
  await page.getByLabel('Calle principal, número y secundaria').fill('Calle QA 123')
  await page.getByLabel('Referencia de ubicación').fill('Frente al parque QA')

  await page.getByRole('button', { name: 'Menú de usuario' }).click()
  await page.getByRole('menuitem', { name: /Idioma/ }).press('ArrowRight')
  await page.getByRole('menuitemradio', { name: 'Inglés' }).click()
  await expect(page.getByRole('heading', { name: 'Client addresses' })).toBeVisible()
  await expect(page.getByLabel('Main street, number and cross street')).toHaveValue('Calle QA 123')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByLabel('Economic activity group (ISIC section)').selectOption('Comercio QA')
  await page.getByText('Servicios QA', { exact: true }).click()
  await page.getByRole('checkbox', { name: /The client authorizes processing/ }).click()
  await page.getByRole('button', { name: 'Continue to background' }).click()

  await expect(page.getByRole('heading', { name: 'Background check' })).toBeVisible()
  await page.getByRole('radio', { name: 'No', exact: true }).check()
  await page.getByRole('checkbox', { name: /None: the client has no background findings/ }).click()
  await page.getByRole('button', { name: 'Review and submit' }).click()
  const confirmation = page.getByRole('dialog', { name: 'Confirm assessment' })
  await expect(confirmation).toHaveAttribute('lang', 'en')
  await expect(confirmation.getByRole('button', { name: 'Close', exact: true })).toBeVisible()
  await expect(confirmation.getByRole('button', { name: 'Register client' })).toBeVisible()
  await confirmation.getByRole('button', { name: 'Back to form' }).click()
  expect(writes).toEqual(['/api/v1/clientes/validaciones/documento'])
})

test('the company form keeps its draft and the local validation changes language', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { configurable: true, value: ['en-US'] })
  })
  const writes = await mockApi(page, true)
  await page.goto('/registrar-cliente')
  await page.getByRole('combobox', { name: 'Client type' }).click()
  await page.getByRole('option', { name: 'Legal entity' }).click()
  await page.getByLabel('Document number').fill('1234567890001')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()

  await expect(page.getByRole('heading', { name: 'Company details' })).toBeVisible()
  await page.getByLabel('Registered company name').fill('Cooperativa QA')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page.getByText('Enter the email address', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'User menu' }).click()
  await page.getByRole('menuitem', { name: /Language/ }).press('ArrowRight')
  await page.getByRole('menuitemradio', { name: 'Spanish' }).click()

  await expect(page.getByRole('heading', { name: 'Datos de la empresa' })).toBeVisible()
  await expect(page.getByLabel('Razón social')).toHaveValue('Cooperativa QA')
  await expect(page.getByText('Ingresa el correo electrónico', { exact: true })).toBeVisible()
  expect(writes).toEqual(['/api/v1/clientes/validaciones/documento'])
})

test('search filters and the selected profile tab survive a language change', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { configurable: true, value: ['es-EC'] })
  })
  await mockApi(page, true)
  await page.goto('/clientes-busqueda')
  await expect(page.getByRole('heading', { name: 'Consultar clientes' })).toBeVisible()
  const nombre = page.locator('#clientes-nombre')
  await nombre.fill('Ana')
  const form = page.getByRole('search')
  await form.getByRole('button', { name: 'Buscar', exact: true }).click()
  const ficha = page.locator('main a[href="/clientes-busqueda/42"]')
  await expect(ficha).toBeVisible()

  await page.getByRole('button', { name: 'Menú de usuario' }).click()
  await page.getByRole('menuitem', { name: /Idioma/ }).press('ArrowRight')
  await page.getByRole('menuitemradio', { name: 'Inglés' }).click()
  await expect(page.getByRole('heading', { name: 'Find clients' })).toBeVisible()
  await expect(nombre).toHaveValue('Ana')
  await expect(ficha).toBeVisible()
  await ficha.click()

  await page.getByRole('tab', { name: 'Contact', exact: true }).click()
  await expect(page).toHaveURL(/#ficha-contacto$/)
  await expect(page.getByRole('tabpanel', { name: 'Contact', exact: true })).toBeVisible()
  await expect(page.getByText(fichaQA.email, { exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('ficha-ingles.png') })

  await page.getByRole('button', { name: 'User menu' }).click()
  await page.getByRole('menuitem', { name: /Language/ }).press('ArrowRight')
  await page.getByRole('menuitemradio', { name: 'Spanish' }).click()
  await expect(page).toHaveURL(/#ficha-contacto$/)
  await expect(page.getByRole('tab', { name: 'Contacto', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText(fichaQA.email, { exact: true })).toBeVisible()
})

test('a server failure in the profile gives a localized next step and support reference', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('enquocoop-language', 'en')
  })
  await mockApi(page, true)
  await page.route('**/api/v1/clientes/42', route => route.fulfill({
    status: 503,
    json: { code: 'QA_UNKNOWN', detail: 'Servicio de pruebas no disponible.', traceId: 'qa-ref-123' },
  }))
  await page.goto('/clientes-busqueda/42')
  await expect(page.getByRole('main').getByRole('button', { name: 'Retry' })).toBeVisible()
  await expect(page.getByRole('main').getByText('qa-ref-123', { exact: true })).toBeVisible()
})

test('the editor dialog can change language without losing the client draft', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { configurable: true, value: ['es-EC'] })
  })
  const writes = await mockApi(page, true)
  await page.goto('/clientes-busqueda/42')
  await page.getByRole('button', { name: 'Editar datos de identidad' }).click()
  const dialog = page.getByRole('dialog')
  const nombre = dialog.locator('#editar-nombres')
  await nombre.fill('Ana Borrador QA')
  await dialog.getByRole('button', { name: 'Idioma', exact: true }).click()
  await page.getByRole('menuitemradio', { name: 'Inglés' }).click()

  await expect(dialog).toHaveAttribute('lang', 'en')
  await expect(dialog.getByRole('button', { name: 'Language', exact: true })).toBeFocused()
  await expect(dialog.getByRole('heading', { name: 'Identity and primary email' })).toBeVisible()
  await expect(nombre).toHaveValue('Ana Borrador QA')
  await expect(page).toHaveURL(/\/clientes-busqueda\/42$/)
  expect(writes).toHaveLength(0)
  await page.screenshot({ path: testInfo.outputPath('edicion-ingles.png') })
})

for (const preference of ['system', 'en'] as const) {
  test('the simulated sign-in returns to the profile with ' + preference + ' preference', async ({ page }) => {
    await page.addInitScript((value) => {
      Object.defineProperty(navigator, 'languages', { configurable: true, value: ['es-EC'] })
      localStorage.setItem('enquocoop-language', value)
    }, preference)
    let authenticated = false
    await mockApi(page, () => authenticated, ['CAJERO'])
    await page.route('**/api/v1/auth/login?*', route => {
      const target = new URL(route.request().url()).searchParams.get('return_to')
      expect(target).toBe('/clientes-busqueda/42')
      return route.fulfill({ status: 302, headers: { location: 'https://enquo-auth.test/sign-in' } })
    })
    await page.route('https://enquo-auth.test/sign-in', route => route.fulfill({
      contentType: 'text/html',
      body: '<html lang="es"><a href="https://enquo-idioma.test/api/v1/auth/callback?code=qa">Continuar</a></html>',
    }))
    await page.route('**/api/v1/auth/callback?*', route => {
      authenticated = true
      return route.fulfill({ status: 302, headers: { location: 'https://enquo-idioma.test/clientes-busqueda/42' } })
    })
    await page.goto('/clientes-busqueda/42')
    await expectLogin(page, preference === 'en' ? 'en' : 'es')
    await page.locator('a[href^="/api/v1/auth/login"]').click()
    await expect(page).toHaveURL('https://enquo-auth.test/sign-in')
    await page.getByRole('link', { name: 'Continuar' }).click()
    await expect(page).toHaveURL(/\/clientes-busqueda\/42$/)
    await expect(page.locator('html')).toHaveAttribute('lang', preference === 'en' ? 'en' : 'es')
    await expect(page.getByRole('main').getByText(fichaQA.identificacion, { exact: true })).toBeVisible()
    await expect(page.getByRole('tab', { name: /Relacionados|Related people/ })).toHaveCount(0)
  })
}

test('home switches language in place and keeps it after reload', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { configurable: true, value: ['es-EC'] })
  })
  const writes = await mockApi(page, true)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Hola, Operador' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Pendientes por revisar' })).toBeVisible()
  await page.getByRole('button', { name: 'Menú de usuario' }).click()
  await page.getByRole('menuitem', { name: /Idioma/ }).press('ArrowRight')
  await page.getByRole('menuitemradio', { name: 'Inglés' }).click()
  await expect(page).toHaveURL('https://enquo-idioma.test/')
  await expect(page.getByRole('heading', { name: 'Hello, Operador' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Quick actions' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Pending review' })).toBeVisible()
  await expect(page.getByText('You have no pending requests.')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Hello, Operador' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Pending review' })).toBeVisible()
  expect(writes).toEqual([])
})

test('access editor translates in place while preserving role, permissions and draft', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { configurable: true, value: ['es-EC'] })
  })
  const writes = await mockApi(page, true)
  await page.goto('/seguridad/pestanas')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Accesos por función' })).toBeVisible()
  await main.getByRole('button', { name: /^Administrador/ }).click()
  await expect(main.getByRole('checkbox', { name: 'Editar cliente: Administrador' })).toBeChecked()
  await main.getByRole('checkbox', { name: 'Editar cliente: Administrador' }).uncheck()
  await main.getByLabel('Motivo del cambio').fill('Borrador de prueba')

  await page.getByRole('button', { name: 'Menú de usuario' }).click()
  await page.getByRole('menuitem', { name: /Idioma/ }).press('ArrowRight')
  await page.getByRole('menuitemradio', { name: 'Inglés' }).click()

  await expect(page).toHaveURL(/\/seguridad\/pestanas$/)
  await expect(main.getByRole('heading', { name: 'Access by function' })).toBeVisible()
  await expect(main.getByRole('heading', { name: 'Administrator' })).toBeVisible()
  await expect(main.getByRole('heading', { name: 'Clients' })).toBeVisible()
  await expect(main.getByRole('checkbox', { name: 'Find clients: Administrator' })).toBeChecked()
  await expect(main.getByRole('checkbox', { name: 'Edit client: Administrator' })).not.toBeChecked()
  await expect(main.getByRole('checkbox', { name: 'Manage users, roles and branches: Administrator' })).toBeDisabled()
  await expect(main.getByText('The default assignment for this function is protected.')).toBeVisible()
  await expect(main.getByLabel('Reason for the change')).toHaveValue('Borrador de prueba')
  await main.getByLabel('Search by function or module').fill('Edit client')
  await expect(main.getByRole('checkbox', { name: 'Find clients: Administrator' })).toHaveCount(0)
  await main.getByRole('button', { name: 'Review and save' }).click()
  await expect(page.getByRole('dialog', { name: 'Confirm access changes' })).toBeVisible()
  await page.getByRole('button', { name: 'Back to draft' }).click()
  expect(writes).toEqual([])
})

// Product consultation only: all API responses, including session keepalive, are simulated.
// Every business write is rejected and recorded.
const grupoProductosQA = {
  idGrupoProducto: 1, codigo: 'CTA', nombre: 'Cuentas QA', naturaleza: 'Cuenta',
  descripcion: 'Descripción conservada QA', orden: 10, estado: 'A',
}
const productoConsultaQA = {
  idProducto: 1, codigoProducto: 'AHO001', nombreProducto: 'Ahorro QA', tipoProducto: 'Cuenta',
  tipoCuenta: 'Ahorro', montoAperturaMinimo: 20, permiteOperacionesPresenciales: true,
  estado: 'A', estadoCatalogo: 'Activo', idGrupoProducto: 1, codigoGrupo: 'CTA',
  subproductos: [{
    idSubProducto: 1, idProducto: 1, codigoSubProducto: 'AHO001-PN', nombreSubProducto: 'Persona natural QA',
    estado: 'A', fechaRegistro: '2026-12-09T10:00:00Z',
  }],
}

async function mockConsultaProductos(page: Page, editar = true) {
  await page.addInitScript(() => {
    if (!localStorage.getItem('enquocoop-language')) localStorage.setItem('enquocoop-language', 'es')
  })
  await mockApi(page, true)
  const writes: string[] = []
  await page.route('**/api/v1/**', async route => {
    const request = route.request()
    const pathname = new URL(request.url()).pathname
    if (pathname === '/api/v1/auth/refresh' && request.method() === 'POST') return route.fulfill({ status: 204 })
    if (request.method() !== 'GET') {
      writes.push(`${request.method()} ${pathname}`)
      return route.fulfill({ status: 405, json: { code: 'ESCRITURA_PROHIBIDA_EN_PRUEBA' } })
    }
    if (pathname === '/api/v1/auth/me') return route.fulfill({ json: {
      idUsuario: 'qa-productos', nombre: 'Operador QA', email: 'operador@example.invalid',
      roles: ['ADMIN'], permisos: editar ? ['prd-consultar', 'prd-editar'] : ['prd-consultar'],
      idOrganizacion: null, idAgencia: '001',
    } })
    if (pathname === '/api/v1/productos/grupos') return route.fulfill({ json: [
      grupoProductosQA,
      { ...grupoProductosQA, idGrupoProducto: 2, codigo: 'INV', nombre: 'Inversiones QA', naturaleza: 'Inversion', descripcion: null },
    ] })
    if (pathname === '/api/v1/productos') return route.fulfill({ json: [
      productoConsultaQA,
      { ...productoConsultaQA, idProducto: 2, codigoProducto: 'SUS001', nombreProducto: 'Ahorro suspendido QA', estado: 'I', estadoCatalogo: 'Suspendido', subproductos: [] },
      { ...productoConsultaQA, idProducto: 3, codigoProducto: 'BOR001', nombreProducto: 'Ahorro borrador QA', estado: 'I', estadoCatalogo: 'Borrador', subproductos: [] },
      { ...productoConsultaQA, idProducto: 4, codigoProducto: 'RET001', nombreProducto: 'Ahorro retirado QA', estado: 'I', estadoCatalogo: 'Retirado', subproductos: [
        ...productoConsultaQA.subproductos,
        { ...productoConsultaQA.subproductos[0], idSubProducto: 2, codigoSubProducto: 'AHO001-PJ', nombreSubProducto: 'Empresa QA' },
      ] },
    ] })
    return route.fallback()
  })
  return writes
}

async function idiomaProductos(page: Page, language: 'es' | 'en') {
  await page.getByRole('button', { name: language === 'en' ? 'Menú de usuario' : 'User menu' }).click()
  await page.getByRole('menuitem', { name: language === 'en' ? /Idioma/ : /Language/ }).press('ArrowRight')
  await page.getByRole('menuitemradio', { name: language === 'en' ? 'Inglés' : 'Spanish' }).click()
}

test('product consultation switches Spanish to English and back without reload or lost filters', async ({ page }, testInfo) => {
  const writes = await mockConsultaProductos(page)
  await page.goto('/productos?grupo=CTA')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Productos', exact: true })).toBeVisible()
  await expect(main.getByRole('button', { name: 'Nuevo subproducto', exact: true })).toBeVisible()
  await main.getByRole('searchbox', { name: 'Buscar en Cuentas QA' }).fill('QA')
  await main.getByRole('combobox', { name: 'Estado', exact: true }).selectOption('Suspendido')
  await expect(main.getByRole('link', { name: 'Abrir Ahorro suspendido QA' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('productos-es.png'), fullPage: true })
  await page.evaluate(() => { Object.assign(window, { productosDocumentoQA: 'sin-recarga' }) })
  let navigations = 0
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations++ })

  await idiomaProductos(page, 'en')
  await expect(main.getByRole('heading', { name: 'Products', exact: true })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(main).not.toHaveAttribute('lang', 'es')
  await expect(main.getByRole('searchbox', { name: 'Search in Cuentas QA' })).toHaveValue('QA')
  await expect(main.getByRole('combobox', { name: 'Status', exact: true })).toHaveValue('Suspendido')
  const card = main.getByRole('link', { name: 'Open Ahorro suspendido QA', exact: true })
  await expect(card).toBeVisible()
  await expect(card).toContainText('Suspended')
  await expect(card).toContainText('Savings account · minimum opening amount $20.00')
  await expect(card).toContainText('No commercial models yet.')
  await expect(card).toContainText('0 commercial models')
  await expect(card).toHaveAttribute('href', '/productos/2')
  await expect(main.getByText('Descripción conservada QA', { exact: true })).toBeVisible()
  await expect(main.getByRole('group', { name: 'Catalogs for Cuentas QA' }).getByRole('button', { name: 'Fees and surcharges' })).toBeVisible()
  await expect(main.getByRole('button', { name: 'New subproduct', exact: true })).toBeVisible()
  await expect(main.getByRole('button', { name: 'Product types', exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('productos-en.png'), fullPage: true })
  await main.getByRole('button', { name: 'Product types', exact: true }).click()
  const management = page.getByRole('dialog', { name: 'Tipos de productos', exact: true })
  await expect(management).toHaveAttribute('lang', 'es')
  await expect(management.getByRole('heading', { name: 'Tipos de productos', exact: true })).toBeVisible()
  await management.getByRole('button', { name: 'Cerrar', exact: true }).click()

  await idiomaProductos(page, 'es')
  await expect(main.getByRole('heading', { name: 'Productos', exact: true })).toBeVisible()
  await expect(main.getByRole('searchbox', { name: 'Buscar en Cuentas QA' })).toHaveValue('QA')
  await expect(main.getByRole('combobox', { name: 'Estado', exact: true })).toHaveValue('Suspendido')
  expect(await page.evaluate(() => Reflect.get(window, 'productosDocumentoQA'))).toBe('sin-recarga')
  expect(navigations).toBe(0)
  await expect(page).toHaveURL(/\/productos\?grupo=CTA$/)
  await idiomaProductos(page, 'en')
  await main.getByRole('combobox', { name: 'Status', exact: true }).selectOption('todos')
  await expect(main.getByText('1 commercial model', { exact: true })).toBeVisible()
  await expect(main.getByText('2 commercial models', { exact: true })).toBeVisible()
  await expect(main.getByRole('link', { name: 'Open Ahorro borrador QA' })).toContainText('Draft')
  await expect(main.getByRole('link', { name: 'Open Ahorro retirado QA' })).toContainText('Retired')
  await expect(main.getByText('Persona natural QA', { exact: false }).first()).toBeVisible()
  await main.getByRole('searchbox', { name: 'Search in Cuentas QA' }).fill('sin coincidencias')
  await expect(main.getByText('No subproducts match the filters.', { exact: true })).toBeVisible()
  await main.getByRole('tab', { name: 'Inversiones QA', exact: true }).click()
  await expect(main.getByText('Inversiones QA has no subproducts yet.', { exact: false })).toBeVisible()
  await expect(main.getByText('Code INV', { exact: true })).toBeVisible()
  expect(writes).toEqual([])
})

test('product consultation preserves read-only permissions and translates a denied read', async ({ page }) => {
  const writes = await mockConsultaProductos(page, false)
  await page.goto('/productos')
  const main = page.getByRole('main')
  await expect(main.getByText('Solo consulta', { exact: true })).toBeVisible()
  await idiomaProductos(page, 'en')
  await expect(main.getByText('Read only', { exact: true })).toBeVisible()
  await expect(main.getByRole('button', { name: 'New subproduct', exact: true })).toHaveCount(0)
  await expect(main.getByRole('button', { name: 'Product types', exact: true })).toHaveCount(0)
  await page.route('**/api/v1/productos/grupos', route => route.fulfill({ status: 403, json: { code: 'FORBIDDEN', detail: 'Denegado QA' } }))
  await page.reload()
  await expect(main.getByText("You don't have permission for this operation.", { exact: true })).toBeVisible()
  expect(writes).toEqual([])
})
