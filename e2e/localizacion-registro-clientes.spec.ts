import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

const base = '/api/v1'
const custom = 'Guardar'
const rule = { algoritmo: 'NINGUNO', patronCaracteres: 'ALFANUMERICO', longitudMinima: 1, longitudMaxima: 20, digitoVerificadorBloquea: false, requierePais: false, requiereVencimiento: false, permitePrincipal: true, accionAlVencer: 'Avisar', activo: true, version: 'qa' }

test.use({ actionTimeout: 10_000 })
async function prepare(page: Page) {
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  const blocked: string[] = [], documents: string[] = [], readChecks: unknown[] = []
  const parecidos = { consultas: [] as unknown[], fichas: [] as unknown[] }
  page.on('request', req => { if (req.isNavigationRequest() && req.resourceType() === 'document' && req.frame() === page.mainFrame()) documents.push(req.url()) })
  await page.route('**/*', route => {
    const req = route.request()
    if (new URL(req.url()).origin === 'http://127.0.0.1:5176' && ['GET', 'HEAD'].includes(req.method())) return route.continue()
    return route.abort()
  })
  await page.route('**/api/v1/**', route => {
    const req = route.request(), path = new URL(req.url()).pathname, method = req.method()
    const agency = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
    if (path === base + '/auth/refresh' && method === 'POST') return route.fulfill({ status: 204 })
    if (path === base + '/clientes/validaciones/documento' && method === 'POST') {
      readChecks.push(req.postDataJSON())
      return route.fulfill({ json: { valida: true, existe: false, idCliente: null, mensaje: 'Documento QA', tipoCoincidencia: null, estadoDocumento: null, advertencias: [] } })
    }
    if (path === base + '/clientes/validaciones/parecidos' && method === 'POST') {
      parecidos.consultas.push(req.postDataJSON())
      return route.fulfill({ json: { fichas: parecidos.fichas } })
    }
    if (method !== 'GET') { blocked.push(method + ' ' + path); return route.fulfill({ status: 405, json: {} }) }
    if (path === base + '/auth/me') return route.fulfill({ json: { idUsuario: 'qa-registro', nombre: 'Personal QA', email: 'qa@example.invalid', roles: ['ASESOR'], permisos: [], autorizacion: { activa: true, version: 'a'.repeat(64), funciones: ['clientes.registrar'], rutas: ['/registrar-cliente'] }, idOrganizacion: null, idAgencia: '001' } })
    if (path === base + '/auth/agencias') return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agency], agenciasPermitidas: [agency], requiereSeleccionAgencia: false, alcanceGlobal: false, agenciaEsMatriz: true } })
    if (path === base + '/catalogos/agencias') return route.fulfill({ json: [agency] })
    if (path === base + '/catalogos/tipos-documento') return route.fulfill({ json: [
      { ...rule, codigo: 'CED', nombre: 'Cédula', aplicaNatural: true, aplicaJuridico: false },
      { ...rule, codigo: 'PAS', nombre: custom, aplicaNatural: true, aplicaJuridico: false },
      { ...rule, codigo: 'RUC', nombre: 'RUC', aplicaNatural: false, aplicaJuridico: true },
    ] })
    if (path === base + '/clientes/registro/requisitos') return route.fulfill({ json: { fechaActual: '2026-12-01', edadMayoria: 18 } })
    if (path === base + '/catalogos/paises') return route.fulfill({ json: [{ codigoPais: 'ECU', codigoNumerico: '218', nombrePais: 'Ecuador' }] })
    if (path === base + '/catalogos/paises/ECU/ciudades') return route.fulfill({ json: [{ idCiudad: 17, codigoPais: 'ECU', nombre: custom, provincia: 'Provincia QA ñ' }] })
    if (path === base + '/catalogos/actividades-economicas') return route.fulfill({ json: [{ idActividadEconomica: 99, descripcion: custom, areaActividad: 'Grupo QA ñ' }] })
    if (path === base + '/catalogos/tipos-antecedente') return route.fulfill({ json: [] })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  await page.goto('/registrar-cliente')
  return { blocked, documents, readChecks, parecidos }
}
const next = (page: Page) => page.getByRole('button', { name: 'Continuar', exact: true })
async function select(page: Page, id: string, label: string) {
  await page.locator('#' + id).click()
  await page.getByRole('option', { name: label, exact: true }).click()
}
async function date(page: Page, id: string, year: string) {
  await page.locator('#' + id).fill('15')
  await page.locator('#' + id + '-mes').selectOption('01')
  await page.locator('#' + id + '-anio').fill(year)
}
async function contact(page: Page) {
  await page.locator('#telefonoCelular').fill('991234567')
  await page.locator('#email').fill('qa@example.invalid')
}
async function addressAndActivity(page: Page) {
  await select(page, 'direccion-0-provincia', 'Provincia QA ñ')
  await select(page, 'direccion-0-ciudad', custom)
  await page.locator('#direccion-0-calle').fill('Dirección QA ñ')
  await page.locator('#direccion-0-referencia').fill('Referencia QA ñ')
  await switchLanguage(page, 'en')
  await expect(page.locator('#direccion-0-ciudad')).toHaveText(custom)
  await expect(page.locator('#direccion-0-calle')).toHaveValue('Dirección QA ñ')
  await switchLanguage(page, 'es')
  await next(page).click()
  await page.getByLabel('Grupo de actividad económica (sección CIIU)').selectOption('Grupo QA ñ')
  await page.getByLabel('Buscar actividad económica').fill(custom)
  const activity = page.getByRole('radio', { name: /Guardar/ })
  await page.locator('label').filter({ has: activity }).click()
  await expect(activity).toBeChecked()
  await page.getByRole('checkbox', { name: /El cliente autoriza/ }).check()
  await expect(page.locator('#consentimientoDatos')).toBeChecked()
  await switchLanguage(page, 'en')
  await expect(page.getByLabel('Search economic activities')).toHaveValue(custom)
  await expect(activity).toBeChecked()
  await expect(page.locator('#consentimientoDatos')).toBeChecked()
  await switchLanguage(page, 'es')
}
function isolated(api: Awaited<ReturnType<typeof prepare>>) {
  expect(api.blocked).toEqual([])
  expect(api.documents).toHaveLength(1)
}

test('persona natural conserva documento, validación, borrador y evaluación ES EN ES', async ({ page }, info) => {
  test.setTimeout(150_000)
  const api = await prepare(page)
  await expect(page.locator('#tipoDocumento')).toHaveText('Cédula')
  await next(page).click()
  await expect(page.getByText('Ingresa el número de documento.', { exact: true })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(page.getByText('Enter the document number.', { exact: true })).toBeVisible()
  await expect(page.locator('#tipoDocumento')).toHaveText('National ID')
  await select(page, 'tipoDocumento', custom)
  await page.locator('#identificacion').fill('QA1234567')
  await switchLanguage(page, 'es')
  await expect(page.locator('#tipoDocumento')).toHaveText(custom)
  await expect(page.locator('#identificacion')).toHaveValue('QA1234567')
  await next(page).click()
  await page.locator('#nombres').fill('María QA')
  await page.locator('#apellidos').fill('Peña')
  await date(page, 'fechaNacimiento', '1992')
  await select(page, 'genero', 'Femenino')
  await select(page, 'estadoCivil', 'Soltero/a')
  await contact(page)
  await switchLanguage(page, 'en')
  await expect(page.locator('#nombres')).toHaveValue('María QA')
  await expect(page.locator('#genero')).toHaveText('Female')
  await switchLanguage(page, 'es')
  await next(page).click()
  await addressAndActivity(page)
  await page.getByRole('button', { name: 'Continuar a antecedentes' }).click()
  await page.getByRole('radio', { name: 'No', exact: true }).check()
  await page.getByRole('checkbox', { name: /Ninguno:/ }).check()
  await page.locator('#riesgo-observaciones').fill('Observación propia ñ')
  await page.getByRole('button', { name: 'Revisar y enviar' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Confirmar la evaluación')
  await switchLanguage(page, 'en')
  await expect(dialog).toContainText('Confirm assessment')
  await switchLanguage(page, 'es')
  await dialog.getByRole('button', { name: 'Volver al formulario' }).click()
  await expect(page.locator('#riesgo-observaciones')).toHaveValue('Observación propia ñ')
  await page.screenshot({ path: info.outputPath('registro-natural.png') })
  expect(api.readChecks).toEqual([{ tipoDocumento: 'PAS', numero: 'QA1234567', codigoPaisEmision: undefined, tipoCliente: 'Natural' }])
  isolated(api)
})

test('persona jurídica conserva tipo, número y borrador al cambiar de idioma', async ({ page }) => {
  test.setTimeout(90_000)
  const api = await prepare(page)
  await select(page, 'tipo-cliente-documento', 'Persona jurídica')
  await page.locator('#identificacion').fill('1790011674001')
  await switchLanguage(page, 'en')
  await expect(page.locator('#tipo-cliente-documento')).toHaveText('Legal entity')
  await expect(page.locator('#identificacion')).toHaveValue('1790011674001')
  await switchLanguage(page, 'es')
  await next(page).click()
  await page.locator('#razonSocial').fill('Empresa QA ñ')
  await page.locator('#nombreComercial').fill('Guardar')
  await switchLanguage(page, 'en')
  await expect(page.locator('#razonSocial')).toHaveValue('Empresa QA ñ')
  await expect(page.locator('#nombreComercial')).toHaveValue('Guardar')
  await switchLanguage(page, 'es')
  await expect(page.locator('#razonSocial')).toHaveValue('Empresa QA ñ')
  expect(api.readChecks).toEqual([{ tipoDocumento: 'RUC', numero: '1790011674001', tipoCliente: 'Juridico' }])
  isolated(api)
})

// REQ asvs 14.2.1 — los datos personales de la comparación van en el cuerpo.
test('las fichas parecidas avisan antes del alta, se vuelven a comparar si cambian los datos y no impiden seguir', async ({ page }, info) => {
  test.setTimeout(90_000)
  const api = await prepare(page)
  api.parecidos.fichas = [{ idCliente: 7, nombre: 'María QA Peña', identificacion: '******4065', estado: 'Activo', idAgenciaRegistro: '001', coincidencias: ['NACIMIENTO', 'TELEFONO'] }]
  await page.locator('#identificacion').fill('1710034065')
  await next(page).click()
  await page.locator('#nombres').fill('María QA')
  await page.locator('#apellidos').fill('Peña')
  await date(page, 'fechaNacimiento', '1992')
  await select(page, 'genero', 'Femenino')
  await select(page, 'estadoCivil', 'Soltero/a')
  await contact(page)
  await next(page).click()
  await expect(page.getByText('Ya hay una ficha parecida')).toBeVisible()
  await expect(page.getByText('Coincide en: nombre, fecha de nacimiento y celular')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Abrir la ficha de María QA Peña en otra pestaña' })).toHaveAttribute('href', '/clientes-busqueda/7')
  await page.screenshot({ path: info.outputPath('fichas-parecidas.png'), fullPage: true })
  await switchLanguage(page, 'en')
  await expect(page.getByText('A similar record already exists')).toBeVisible()
  await switchLanguage(page, 'es')
  // Con otro celular, lo que se aceptó ya no vale: se compara de nuevo
  await page.locator('#telefonoCelular').fill('997654321')
  await page.getByRole('button', { name: 'Seguir con el registro' }).click()
  await expect.poll(() => api.parecidos.consultas.length).toBe(2)
  await expect(page.locator('#direccion-0-calle')).toHaveCount(0)
  await page.getByRole('button', { name: 'Seguir con el registro' }).click()
  await expect(page.locator('#direccion-0-calle')).toBeVisible()
  expect(api.parecidos.consultas).toEqual([
    { nombres: 'María QA', apellidos: 'Peña', fechaNacimiento: '1992-01-15', telefonoCelular: '+593991234567', email: 'qa@example.invalid' },
    { nombres: 'María QA', apellidos: 'Peña', fechaNacimiento: '1992-01-15', telefonoCelular: '+593997654321', email: 'qa@example.invalid' },
  ])
  isolated(api)
})
