import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

const agency = { idAgencia: '001', codigo: 'QA', nombre: 'Agencia propia ñ', estado: 'A', principal: true }
const client = {
  idCliente: 42, identificacion: '******4065', tipoDocumento: 'C', tipoCliente: 'Natural',
  nombres: 'Ana QA', apellidos: 'Prueba', razonSocial: null, estado: 'Activo',
  email: 'a***@example.invalid', telefonoCelular: '******4567', telefonoConvencional: null,
  nombreComercial: null, estadoCivil: 'Soltero', idActividadEconomica: null,
  fechaNacimiento: null, fechaNacimientoEnmascarada: '2000', fechaRegistro: '2026-11-06T10:00:00Z',
  direcciones: [], emailVerificado: false, idAgenciaRegistro: '001',
}
const product = {
  idProducto: 9, codigoProducto: 'CRE-QA', nombreProducto: 'Crédito propio ñ', tipoProducto: 'Credito',
  idTipoCredito: 1, montoAperturaMinimo: null, idRed: null, tipoCuenta: null, permiteOperacionesPresenciales: true,
  subproductos: [{ idSubProducto: 41, codigoSubProducto: 'CRE-QA', nombreSubProducto: 'Consumo propio ñ', tipoTarjeta: null, estadoCatalogo: 'Activo' }],
}
const application = { idSolicitud: 7, numeroSolicitud: 'QA-0007', estado: 'APROBADA', cuotaReferencial: '100.00', idCliente: 42, nombreCliente: 'Ana QA Prueba', producto: 'Crédito propio ñ', monto: '1000.00', montoAprobado: '1000.00', tasaNominalAnual: '0.12', plazoMeses: 12, idCuentaDestino: 9 }

async function prepare(page: Page) {
  const writes: string[] = []
  const fixtures: Record<string, unknown> = {
    '/auth/me': { idUsuario: 'qa-credito', nombre: 'Operador QA', email: 'qa@example.invalid', roles: ['ADMIN', 'ASESOR', 'APROBADOR_CREDITO', 'SUPERVISOR', 'CAJERO'], permisos: ['cre-pago', 'cre-desembolsar', 'cre-refinanciar', 'cre-documento:validar', 'cre-solicitar:aprobar'], idOrganizacion: null, idAgencia: '001' },
    '/auth/agencias': { idAgencia: '001', agenciasAsignadas: [agency], agenciasPermitidas: [agency], requiereSeleccionAgencia: false, alcanceGlobal: true },
    '/aprobaciones/accesos': { puedeVer: true, puedeSolicitar: false, pendientesParaMi: 0, diasResaltar: 30 },
    '/catalogos/agencias': [agency], '/catalogos/productos': [product], '/productos': [product],
    '/catalogos/tipos-credito': [], '/creditos/garantes': [], '/clientes/42': client,
    '/creditos/solicitudes': [application],
    '/creditos/solicitudes/7/expediente-aprobacion': {
      monto: '1000.00', plazoMeses: 12, cuotaReferencial: '100.00', capacidadEvaluada: null,
      nivelRequerido: 3, ingresoMensual: null, gastoMensual: null, cuotaDeudaExterna: null,
      fechaDeclaracion: null, score: null, diasMora: null, deudaSistema: null, fechaReporte: null,
      garantes: [], historial: [],
    },
    '/creditos/solicitudes/desembolsos/pendientes': [application],
    '/creditos/solicitudes/7/desembolso': { ...application, estadoSolicitud: 'APROBADA', requisitos: [{ codigo: 'PAGARE_FIRMADO', estado: 'CUMPLIDO' }], solca: '5.00', neto: '995.00', bloqueos: [], puedeDesembolsar: true, comprobante: null },
    '/creditos/refinanciaciones/pendientes': [],
  }
  await page.addInitScript(() => { if (!localStorage.getItem('enquocoop-language')) localStorage.setItem('enquocoop-language', 'es') })
  await page.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== 'http://127.0.0.1:5176') return route.abort('blockedbyclient')
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const resource = url.pathname.replace(/^\/api\/v1/, '')
    if (request.method() === 'POST' && resource === '/auth/refresh') return route.fulfill({ status: 204 })
    if (request.method() === 'POST' && resource === '/clientes/busqueda') return route.fulfill({ json: { items: [client], total: 1, page: 1, pageSize: 10 } })
    if (request.method() === 'POST' && resource === '/cuentas/busqueda') return route.fulfill({ json: { items: [], total: 0 } })
    if (request.method() !== 'GET') {
      writes.push(request.method() + ' ' + resource)
      return route.fulfill({ status: 405, json: { code: 'ESCRITURA_PROHIBIDA_EN_PRUEBA' } })
    }
    if (resource === '/clientes/busqueda') return route.fulfill({ json: { items: [client], total: 1, page: 1, pageSize: 10 } })
    if (Object.hasOwn(fixtures, resource)) return route.fulfill({ json: fixtures[resource] })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return writes
}

async function verifyHeading(page: Page, path: string, es: string, en: string) {
  await page.goto(path)
  await expect(page.getByRole('heading', { name: es, exact: true })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: en, exact: true })).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(page.getByRole('heading', { name: es, exact: true })).toBeVisible()
}

test.use({ actionTimeout: 10_000 })
test('Crédito inicio y configuración siguen el idioma ES/EN/ES', async ({ page }) => {
  test.setTimeout(150_000)
  const writes = await prepare(page)
  await page.goto('/creditos')
  await expect(page).toHaveURL(/\/creditos\/aprobaciones$/)
  await verifyHeading(page, '/creditos/configuracion', 'Configuración de créditos', 'Credit configuration')
  expect(writes).toEqual([])
})

test('Crédito simulador y búsqueda conservan condiciones y filtro ES/EN/ES', async ({ page }) => {
  test.setTimeout(90_000)
  const writes = await prepare(page)
  await page.goto('/creditos/simulador')
  await expect(page.getByRole('heading', { name: 'Simulador de créditos' })).toBeVisible()
  await page.getByLabel('Subproducto').selectOption('41')
  await page.getByLabel('Monto (USD)').fill('500.25')
  await page.getByLabel('Plazo en meses').fill('6')
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Loan simulator' })).toBeVisible()
  await expect(page.getByLabel('Subproduct')).toHaveValue('41')
  await expect(page.getByText('Consumo propio ñ', { exact: true })).toBeAttached()
  await expect(page.getByLabel('Amount (USD)')).toHaveValue('500.25')
  await expect(page.getByLabel('Term in months')).toHaveValue('6')
  await switchLanguage(page, 'es')
  await expect(page.getByLabel('Monto (USD)')).toHaveValue('500.25')
  await page.goto('/creditos/solicitudes')
  await page.getByLabel('Nombre o razón social').fill('Ana QA')
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Loan applications', exact: true })).toBeVisible()
  await expect(page.getByLabel('Name or registered company name')).toHaveValue('Ana QA')
  await switchLanguage(page, 'es')
  await expect(page.getByLabel('Nombre o razón social')).toHaveValue('Ana QA')
  expect(writes).toEqual([])
})

test('Crédito solicitud por cliente conserva borrador ES/EN/ES', async ({ page }) => {
  test.setTimeout(90_000)
  const writes = await prepare(page)
  await page.goto('/creditos/solicitudes/42')
  await expect(page.getByRole('heading', { name: 'Solicitudes de crédito', exact: true })).toBeVisible()
  await page.getByLabel('Propósito').fill('Borrador propio ñ: inversión')
  await switchLanguage(page, 'en')
  await expect(page.getByLabel('Purpose')).toHaveValue('Borrador propio ñ: inversión')
  await switchLanguage(page, 'es')
  await expect(page.getByLabel('Propósito')).toHaveValue('Borrador propio ñ: inversión')
  expect(writes).toEqual([])
})

test('Garantías oculta el valor personal al cambiar de bien', async ({ page }) => {
  const writes = await prepare(page)
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: {
    idUsuario: 'qa-garantias', nombre: 'Asesor QA', email: 'qa@example.invalid', roles: ['ASESOR'],
    permisos: [], idOrganizacion: 'org-qa-garantias', idAgencia: '001',
  } }))
  await page.route('**/api/v1/creditos/garantes', route => route.fulfill({ json: [
    { idGarante: 42, nombres: 'Garante QA', apellidos: null, esExterno: false },
  ] }))
  await page.route('**/api/v1/creditos/garantes/42/bienes', route => route.fulfill({ json: [
    { idGaranteBien: 15, tipoBien: 'Vehiculo' }, { idGaranteBien: 16, tipoBien: 'Otro' },
  ] }))
  await page.route('**/api/v1/creditos/bienes-garantia/*/campos-adicionales', route => route.fulfill({ json: [] }))
  const personales = '**/api/v1/creditos/bienes-garantia/*/campos-adicionales/personales'
  await page.route(personales, route => route.fulfill({ json: [
    { clave: 'referencia', etiqueta: 'Referencia privada QA', valor: null, obligatorio: true, editable: true, tipo: 'TEXTO' },
  ] }))
  await page.route(`${personales}/revelacion/desafio`, route => route.fulfill({ json: {
    requiereCodigo: true, idDesafio: 'reto-qa', comprobante: 'firma-qa', expiraEn: '2027-01-01T00:00:00Z',
  } }))
  await page.route(`${personales}/revelacion`, route => {
    expect(route.request().url()).toContain('/bienes-garantia/15/')
    expect(route.request().postDataJSON()).toEqual({ clave: 'referencia', idDesafio: 'reto-qa', comprobante: 'firma-qa', codigo: '123456' })
    return route.fulfill({ json: { valor: 'Referencia sintética del primer bien' } })
  })

  await page.goto('/creditos/solicitudes/42')
  await page.getByText('Registrar garantes y bienes', { exact: true }).click()
  await page.getByLabel('Garante propietario').selectOption('42')
  const bien = page.getByLabel('Bien de garantía')
  await bien.selectOption('15')
  await page.getByText('Campos adicionales', { exact: true }).click()
  const panel = page.getByRole('region', { name: 'Campos personales adicionales' })
  const valor = page.getByText('Referencia sintética del primer bien', { exact: true })
  await expect(valor).toBeHidden()
  await panel.getByRole('button', { name: 'Mostrar valor completo: Referencia privada QA' }).click()
  await panel.getByLabel('Código de verificación').fill('123456')
  await panel.getByRole('button', { name: 'Ver valor completo', exact: true }).click()
  await expect(valor).toBeVisible()
  await bien.selectOption('16')
  await expect(valor).toBeHidden()
  await page.getByText('Campos adicionales', { exact: true }).click()
  await expect(panel.getByRole('button', { name: 'Mostrar valor completo: Referencia privada QA' })).toBeVisible()
  await expect(valor).toBeHidden()
  expect(writes).toEqual([])
})

test('Crédito operativo conserva decisión sin enviar, selección y datos propios ES/EN/ES', async ({ page }) => {
  test.setTimeout(90_000)
  const writes = await prepare(page)
  await page.goto('/creditos/aprobaciones')
  await page.getByRole('button', { name: /QA-0007/ }).click()
  await page.getByLabel('Observación').fill('Motivo propio ñ: revisión')
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Loan approvals', exact: true })).toBeVisible()
  await expect(page.getByLabel('Note')).toHaveValue('Motivo propio ñ: revisión')
  await expect(page.getByRole('button', { name: /QA-0007/ })).toHaveAttribute('aria-pressed', 'true')
  await switchLanguage(page, 'es')
  await expect(page.getByLabel('Observación')).toHaveValue('Motivo propio ñ: revisión')
  await page.goto('/creditos/desembolsos')
  await page.getByRole('button', { name: /QA-0007/ }).click()
  await expect(page.getByText('Crédito propio ñ', { exact: true }).last()).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Disbursements', exact: true })).toBeVisible()
  await expect(page.getByText('Crédito propio ñ', { exact: true }).last()).toBeVisible()
  await switchLanguage(page, 'es')
  expect(writes).toEqual([])
})

test('Crédito cobros y seguimiento ES/EN/ES', async ({ page }) => {
  test.setTimeout(90_000)
  const writes = await prepare(page)
  await verifyHeading(page, '/creditos/cobros', 'Cobrar cuota de crédito', 'Collect loan installment')
  await verifyHeading(page, '/creditos/seguimiento', 'Seguimiento y liquidación a una fecha', 'Loan tracking and payoff as of a date')
  expect(writes).toEqual([])
})

test('Crédito refinanciaciones y evidencias ES/EN/ES', async ({ page }) => {
  test.setTimeout(90_000)
  const writes = await prepare(page)
  await verifyHeading(page, '/creditos/refinanciaciones', 'Refinanciamiento y reestructuración', 'Refinancing and restructuring')
  await verifyHeading(page, '/creditos/evidencias', 'Validar evidencia de crédito', 'Validate credit evidence')
  expect(writes).toEqual([])
})
