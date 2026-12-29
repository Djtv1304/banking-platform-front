import { revisarPanel } from './helpers/revision-seg'
import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

const agency = { idAgencia: '001', codigo: 'QA', nombre: 'Agencia propia ñ', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
const account = { idCuenta: 501, idCliente: 8, idProducto: 1, idAgencia: '001', numeroCuenta: '1000000501', tipoCuenta: 'Ahorro', estado: 'ACTIVA', nombreTitular: 'Persona propia ñ' }
const channel = { idCanal: 1, codigoCanal: 'QA', nombreCanal: 'Canal propio ñ', requiereTarjeta: false, requierePin: false, requiereTerminal: false, requiereJornadaCaja: false, modo: 'Presencial' }
const limit = { idCanal: 1, origen: 'Personalizado', cupoDiario: 100, cupoMensual: 1000, montoMaxTransaccion: 50, maxTransaccionesDia: 5, fechaVigencia: null, consumidoHoy: 10, consumidoMes: 20 }
const movement = { idMovimiento: 1, idTransaccion: 1, numeroComprobante: 'QA-001', tipoTransaccion: 'Deposito', tipoMovimiento: 'C', rolCuenta: 'Destino', monto: 10, saldoAnterior: 0, saldoPosterior: 10, fechaContable: '2026-11-30', fechaHoraSistema: '2026-11-30T12:00:00Z', idCanal: 1 }
const product = { idProducto: 1, codigoProducto: 'AHO-QA', nombreProducto: 'Producto propio ñ', descripcion: 'Descripción propia ñ', tipoProducto: 'Cuenta', tipoCuenta: 'Ahorro', idGrupoProducto: 1, codigoGrupo: 'CTA', nombreGrupo: 'Cuentas', permiteOperacionesPresenciales: true, estado: 'A', estadoCatalogo: 'Activo', subproductos: [] }

async function prepare(page: Page, roles = ['ADMIN']) {
  const writes: string[] = []
  const fixtures: Record<string, unknown> = {
    '/auth/me': { idUsuario: 'qa-cuentas', nombre: 'Operador QA', email: 'qa@example.invalid', roles, permisos: ['cta-retencion', 'ret-ejecutar'], idOrganizacion: null, idAgencia: '001' },
    '/auth/agencias': { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agency], agenciasPermitidas: [agency], requiereSeleccionAgencia: false, alcanceGlobal: true },
    '/aprobaciones/accesos': { puedeVer: true, puedeSolicitar: false, pendientesParaMi: 0, diasResaltar: 30 },
    '/catalogos/agencias': [agency], '/catalogos/canales': [channel], '/productos': [product],
    '/cuentas/501': account,
    '/cuentas/501/saldo': { idCuenta: 501, saldo: 10, saldoRetenido: 0, saldoDisponible: 10, fechaConsulta: '2026-11-30T12:00:00Z' },
    '/cuentas/501/cupos': [limit],
    '/cuentas/501/movimientos': { items: [movement], page: 1, pageSize: 20, total: 1 },
    '/cuentas/501/cupos/1/historial': { items: [{ idCupoModHis: 1, cupoDiarioAnterior: 80, cupoDiarioNuevo: 100, cupoMensualAnterior: 800, cupoMensualNuevo: 1000, montoMaxTxAnterior: 40, montoMaxTxNuevo: 50, modificadoPor: 5, fechaModificacion: '2026-11-30T12:00:00Z' }], total: 1 },
    '/cuentas/501/autorizados': [],
    '/cuentas/501/eventos': [],
    '/cuentas/501/retenciones': [],
    '/cuentas/catalogos/motivos-bloqueo': [{ codigo: 'QA', nombre: 'Motivo personalizado ñ' }],
  }
  await page.addInitScript(() => { if (!localStorage.getItem('enquocoop-language')) localStorage.setItem('enquocoop-language', 'es') })
  await page.route('**/*', async route => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.origin !== 'http://127.0.0.1:5176') return route.abort('blockedbyclient')
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const resource = url.pathname.replace(/^\/api\/v1/, '')
    if (req.method() === 'POST' && resource === '/auth/refresh') return route.fulfill({ status: 204 })
    // CTA-02 is read-only despite POST; no mutation is allowed.
    if (req.method() === 'POST' && resource === '/cuentas/busqueda') return route.fulfill({ json: { items: [account], total: 1 } })
    if (req.method() !== 'GET') {
      writes.push(req.method() + ' ' + resource)
      return route.fulfill({ status: 405, json: { code: 'ESCRITURA_PROHIBIDA_EN_PRUEBA' } })
    }
    if (Object.hasOwn(fixtures, resource)) return route.fulfill({ json: fixtures[resource] })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return writes
}

test.use({ actionTimeout: 10_000 })
test('Cuentas: cinco pantallas ES/EN/ES, filtro y borrador de cupo', async ({ page }) => {
  test.setTimeout(90_000)
  const writes = await prepare(page)
  await page.goto('/cuentas')
  const heading = page.getByRole('main').getByRole('heading', { level: 1 })
  await expect(heading).toHaveText('Consultar cuentas')
  const accountFilter = page.getByLabel('Número de cuenta')
  await accountFilter.fill('1000000501')
  await switchLanguage(page, 'en')
  await expect(heading).toHaveText('Find accounts')
  await expect(page.getByLabel('Account number')).toHaveValue('1000000501')
  await expect(page.getByRole('link', { name: '****0501' })).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(accountFilter).toHaveValue('1000000501')
  await page.getByRole('link', { name: '****0501' }).click()
  await expect(heading).toContainText('Cuenta')
  await switchLanguage(page, 'en')
  await expect(heading).toContainText('Account')
  await expect(page.getByText(account.nombreTitular, { exact: true })).toBeVisible()
  await switchLanguage(page, 'es')
  await page.getByRole('link', { name: 'Cupos por canal' }).click()
  await expect(heading).toHaveText('Cupos por canal')
  await page.getByRole('button', { name: 'Editar cupo' }).click()
  const dialog = page.getByRole('dialog')
  const dailyLimit = dialog.getByLabel('Cupo diario (USD)')
  await dailyLimit.fill('123,45')
  await dialog.getByRole('button', { name: 'Guardar cupo' }).click()
  await expect(dialog.getByText('Confirma el pedido del cliente.')).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('heading')).toContainText('Custom limit')
  await expect(dialog.getByLabel('Daily limit (USD)')).toHaveValue('123,45')
  await expect(dialog.getByText("Confirm the client's request.")).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(dailyLimit).toHaveValue('123,45')
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await switchLanguage(page, 'en')
  await expect(heading).toHaveText('Channel limits')
  await expect(page.getByText(channel.nombreCanal, { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: 'View history' }).click()
  await expect(page.getByRole('columnheader', { name: 'Daily limit' })).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(page.getByRole('columnheader', { name: 'Cupo diario' })).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click()
  await switchLanguage(page, 'en')
  await switchLanguage(page, 'es')
  await page.goto('/cuentas/501/movimientos')
  await expect(heading).toHaveText('Movimientos')
  await switchLanguage(page, 'en')
  await expect(heading).toHaveText('Movements')
  await expect(page.getByRole('columnheader', { name: 'Receipt' })).toBeVisible()
  await expect(page.getByText('QA-001', { exact: true })).toBeVisible()
  await switchLanguage(page, 'es')
  await page.goto('/cuentas/abrir')
  await expect(heading).toHaveText('Abrir cuenta')
  await switchLanguage(page, 'en')
  await expect(heading).toHaveText('Open account')
  await expect(page.getByLabel('Client identification')).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(page.getByLabel('Identificación del cliente')).toBeVisible()
  expect(writes).toEqual([])
})

async function prepararRevelacion(page: Page) {
  await prepare(page)
  await page.route('**/auth/me', route => route.fulfill({ json: {
    idUsuario: 'qa-cuentas', nombre: 'QA', email: 'qa@example.invalid', roles: ['SUPERVISOR'],
    permisos: ['cuentas-ver-numero'], idOrganizacion: 'qa', idAgencia: '001',
    autorizacion: { version: 'a'.repeat(64), activa: true, funciones: ['cuentas.consultar', 'cuentas.verNumero'], rutas: ['/cuentas', '/cuentas/:idCuenta'] },
  } }))
  await page.route('**/cuentas/501/revelacion/desafio', route => route.fulfill({ json: {
    requiereCodigo: true, idDesafio: 'qa', comprobante: 'prueba', expiraEn: new Date(Date.now() + 120000).toISOString(),
  } }))
}

test('SEG-I07 · revela solo con MFA y vuelve a la máscara', async ({ page }) => {
  await prepararRevelacion(page)
  let intentos = 0
  await page.route('**/cuentas/501/revelacion', route => {
    expect(route.request().headers()['x-request-id']).toMatch(/^[a-f0-9-]{36}$/)
    expect(route.request().postDataJSON()).toEqual({ idDesafio: 'qa', comprobante: 'prueba', codigo: '012345' })
    if (++intentos === 1) return route.fulfill({ status: 403, contentType: 'application/problem+json', json: { code: 'MFA_INVALIDO', traceId: 'qa-traza-1083' } })
    return route.fulfill({ json: { idCuenta: 501, numeroCuenta: account.numeroCuenta } })
  })
  await page.goto('/cuentas/501')
  await page.getByRole('button', { name: 'Mostrar valor completo' }).click()
  await expect(page.locator('body')).not.toContainText(account.numeroCuenta)
  await revisarPanel(page, 'cuentas')
  await page.getByLabel('Código de verificación').fill('012345')
  await page.getByRole('button', { name: 'Ver valor completo' }).click()
  await expect(page.getByText('qa-traza-1083')).toBeVisible()
  const copiado: string[] = []
  await page.exposeFunction('registrarCopia', (texto: string) => copiado.push(texto))
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: Reflect.get(window, 'registrarCopia') } })
  })
  await page.getByRole('button', { name: 'Copiar', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Copiado', exact: true })).toBeVisible()
  expect(copiado).toEqual(['qa-traza-1083'])
  await expect(page.locator('body')).not.toContainText(account.numeroCuenta)
  await page.getByRole('button', { name: 'Pedir un código nuevo' }).click()
  await page.getByLabel('Código de verificación').fill('012345')
  await page.getByRole('button', { name: 'Ver valor completo' }).click()
  await expect(page.locator('body')).toContainText(account.numeroCuenta)
  expect(JSON.stringify(await page.context().storageState({ indexedDB: true }))).not.toContain(account.numeroCuenta)
  expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain(account.numeroCuenta)
  await page.getByRole('button', { name: 'Ocultar', exact: true }).click()
  await expect(page.locator('body')).not.toContainText(account.numeroCuenta)
})

test('SEG-I07 · sin permiso efectivo mantiene la máscara', async ({ page }) => {
  await prepare(page, ['SUPERVISOR'])
  await page.goto('/cuentas/501')
  await expect(page.getByText('****0501', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mostrar valor completo' })).toHaveCount(0)
})

test('SEG-I07 · caduca el reto y limpia el número al cambiar de entidad', async ({ page }) => {
  await prepararRevelacion(page)
  await page.clock.install()
  await page.route('**/cuentas/501/revelacion', route => route.fulfill({ json: { idCuenta: 501, numeroCuenta: account.numeroCuenta } }))
  await page.goto('/cuentas/501')
  const abrir = page.getByRole('button', { name: 'Mostrar valor completo' })
  await abrir.click()
  const codigo = page.getByLabel('Código de verificación')
  await expect(codigo).toBeVisible()
  await page.clock.fastForward(121000)
  await expect(codigo).toHaveCount(0)
  await page.route('**/cuentas/501/revelacion/desafio', route => route.fulfill({ json: {
    requiereCodigo: true, idDesafio: 'nuevo', comprobante: 'nuevo', expiraEn: new Date(Date.now() + 240000).toISOString(),
  } }))
  await abrir.click()
  await codigo.fill('012345')
  await page.getByRole('button', { name: 'Ver valor completo' }).click()
  await expect(page.locator('body')).toContainText(account.numeroCuenta)
  await page.evaluate(async () => {
    const modulo = '/src/features/auth/store/auth.store.ts'
    const { useAuthStore } = await import(/* @vite-ignore */ modulo)
    const sesion = useAuthStore.getState()
    sesion.setSession({ ...sesion.user, idOrganizacion: 'qa-otra' })
  })
  await expect(page.locator('body')).not.toContainText(account.numeroCuenta)
})

test('SEG-I07 · retira la acción al denegar el desafío', async ({ page }) => {
  await prepararRevelacion(page)
  await page.route('**/cuentas/501/revelacion/desafio', route => route.fulfill({
    status: 403, headers: { 'X-Request-Id': 'qa-denegado-1083' }, json: { code: 'SIN_PERMISO' },
  }))
  await page.goto('/cuentas/501')
  const abrir = page.getByRole('button', { name: 'Mostrar valor completo' })
  await abrir.click()
  await expect(page.getByText('qa-denegado-1083')).toBeVisible()
  await expect(abrir).toHaveCount(0)
  await expect(page.getByLabel('Código de verificación')).toHaveCount(0)
  await expect(page.locator('body')).not.toContainText(account.numeroCuenta)
})
