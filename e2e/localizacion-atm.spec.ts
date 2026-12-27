import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

test.use({ locale: 'es-EC', actionTimeout: 10_000, serviceWorkers: 'block' })

async function instalar(page: Page, baseURL?: string) {
  const escrituras: string[] = [], documentos: string[] = []
  const terminal = { idATM: 1, codigoATM: 'ATM00001', tipoTerminal: 'ATM', idCanal: 2, idAgencia: '001', ubicacion: 'Activo', codigoAdquirente: '12345', numeroSerieATM: 'SERIE-QA', estado: 'A' }
  const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Estado', estado: 'A', principal: true }
  const pagina = { items: [], page: 1, pageSize: 20, total: 0 }
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url())
    if (url.origin !== baseURL) return route.abort()
    if (request.resourceType() === 'document') documentos.push(url.pathname)
    if (url.pathname === '/api/v1/auth/refresh' && request.method() === 'POST') return route.fulfill({ status: 204 })
    if (request.method() !== 'GET') { escrituras.push(request.method() + ' ' + url.pathname); return route.abort() }
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const recurso = url.pathname.replace('/api/v1', '')
    const fixtures: Record<string, unknown> = {
      '/institucion': { nombre: 'EnquoCoop', logoUrl: null, sitioWeb: null, origen: 'ENTORNO' },
      '/auth/me': { idUsuario: 'qa', nombre: 'Operador QA', email: 'qa@example.invalid', roles: ['ADMIN'], permisos: ['atm-consultar', 'atm-administrar', 'atm-operar', 'atm-simular'], idOrganizacion: null, idAgencia: '001' },
      '/auth/agencias': { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false, agenciaEsMatriz: true },
      '/catalogos/agencias': [{ ...agencia, tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito' }],
      '/catalogos/canales': [{ idCanal: 2, codigoCanal: 'ATM', nombreCanal: 'Estado', estado: 'A' }],
      '/atm/terminales': { ...pagina, items: [terminal], total: 1 },
      '/atm/terminales/1/gavetas': [{ idGaveta: 10, numeroGaveta: 1, idDenominacion: 1, valor: 20, capacidad: 100, cantidadActual: 5, monto: 100, estado: 'A', minimoPiezas: 2, efectivoBajo: false }],
      '/atm/terminales/1/historial-estados': [],
      '/atm/solicitudes-efectivo': [], '/atm/cuadres': pagina, '/contabilidad/cuentas-contables': [],
      '/atm/terminales/1/transacciones': pagina, '/atm/redes/partidas': { ...pagina, abiertasPorRed: [] },
    }
    if (Object.hasOwn(fixtures, recurso)) return route.fulfill({ json: fixtures[recurso] })
    if (recurso.startsWith('/catalogos/')) return route.fulfill({ json: [] })
    return route.fulfill({ status: 404, json: {} })
  })
  return { escrituras, documentos }
}

test('ATM · edición, motivo abierto, gavetas y cinco secciones ES/EN sin escritura', async ({ page, baseURL }) => {
  test.setTimeout(150_000)
  test.skip(process.env.E104_SIMULADO !== '1', 'Solo servicios simulados')
  const control = await instalar(page, baseURL)
  await page.goto('/atm', { timeout: 150_000 })
  const fila = page.getByRole('listitem').filter({ hasText: 'ATM00001' })
  await expect(fila.getByText('Activo · Agencia 001', { exact: true })).toBeVisible()
  await fila.getByRole('button', { name: 'Editar', exact: true }).click()
  const ubicacion = fila.getByRole('textbox', { name: /^(Ubicación|Location)$/ })
  await expect(ubicacion).toHaveAccessibleName('Ubicación')
  const borrador = '  Estado personalizado ñ 007  '
  await ubicacion.fill(borrador)
  await switchLanguage(page, 'en')
  await expect(fila.getByRole('textbox', { name: 'Location', exact: true })).toHaveValue(borrador)
  await switchLanguage(page, 'es')
  await expect(ubicacion).toHaveValue(borrador)
  await fila.getByRole('combobox', { name: 'Estado del ATM ATM00001' }).selectOption('M')
  const dialogo = page.getByRole('dialog')
  await dialogo.getByRole('button', { name: 'Cambiar estado', exact: true }).click()
  await expect(dialogo.getByRole('alert')).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(dialogo.getByRole('button', { name: 'Change status', exact: true })).toBeVisible()
  await expect(dialogo.getByRole('alert')).toHaveText('Enter the reason.')
  const motivo = dialogo.getByRole('textbox')
  await motivo.fill(borrador)
  for (const idioma of ['es', 'en', 'es'] as const) {
    await switchLanguage(page, idioma)
    await expect(motivo).toHaveValue(borrador)
    // El portal oculta el fondo al árbol accesible; sólo inspeccionamos su valor, sin interactuar.
    await expect(page.locator('li').filter({ hasText: 'ATM00001' }).locator('form input').nth(1)).toHaveValue(borrador)
  }
  await dialogo.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await fila.getByRole('button', { name: 'Ver gavetas', exact: true }).click()
  await expect(page.getByRole('table', { name: 'Gavetas del ATM', exact: true })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(fila.getByRole('button', { name: 'Hide cassettes', exact: true })).toBeVisible()
  await expect(fila.getByRole('textbox', { name: 'Location', exact: true })).toHaveValue(borrador)
  await page.getByRole('tab', { name: 'Cash requests', exact: true }).click()
  await expect(page.getByText('No cash loading or unloading requests. Use “Request cash” in the ATM list to create one.', { exact: true })).toBeVisible()
  await page.getByRole('tab', { name: 'Reconciliation and cash counts', exact: true }).click()
  await expect(page.getByText('There are no ATM reconciliations yet.', { exact: true })).toBeVisible()
  await page.getByRole('tab', { name: 'Payment networks', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Open items by network', exact: true })).toBeVisible()
  await page.getByRole('tab', { name: 'Movements', exact: true }).click()
  await expect(page.getByText('Choose an ATM to see its transactions.', { exact: true })).toBeVisible()
  await page.getByRole('combobox', { name: 'ATM', exact: true }).selectOption('1')
  const estado = page.getByRole('textbox', { name: 'Status', exact: true })
  await estado.fill('Mi estado ñ')
  await switchLanguage(page, 'es')
  await expect(page.getByRole('textbox', { name: 'Estado', exact: true })).toHaveValue('Mi estado ñ')
  await expect(page.getByRole('combobox', { name: 'ATM', exact: true })).toHaveValue('1')
  await expect(page.getByText('No hay movimientos con esos filtros.', { exact: true })).toBeVisible()
  expect(control.escrituras).toEqual([])
  expect(control.documentos).toEqual(['/atm'])
})

test('ATM simulador · idioma heredado y borradores ficticios sin autenticación ni operaciones', async ({ page, baseURL }) => {
  test.setTimeout(150_000)
  test.skip(process.env.E104_SIMULADO !== '1', 'Solo servicios simulados')
  const control = await instalar(page, baseURL)
  await page.goto('/atm', { timeout: 150_000 })
  await switchLanguage(page, 'en')
  await page.getByRole('link', { name: 'ATM simulator', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'ATM simulator', exact: true })).toBeVisible()
  const entradas = page.locator('form input')
  await entradas.nth(0).fill('ATM00001')
  await entradas.nth(1).fill('credencial-ficticia-ñ')
  await entradas.nth(2).fill('5000001234567896')
  for (const idioma of ['es', 'en', 'es'] as const) {
    await test.step('SIMULACIÓN: idioma por estado en simulador sin encabezado; no añade selector', async () => {
      await page.evaluate(async language => {
        const ruta = '/src/shared/i18n/language-store.ts'
        const { useLanguageStore } = await import(/* @vite-ignore */ ruta)
        useLanguageStore.getState().setPreference(language)
      }, idioma)
    })
    await expect(page.getByRole('heading', { name: idioma === 'en' ? 'ATM simulator' : 'Simulador de ATM', exact: true })).toBeVisible()
    await expect(entradas.nth(0)).toHaveValue('ATM00001')
    await expect(entradas.nth(1)).toHaveValue('credencial-ficticia-ñ')
    await expect(entradas.nth(2)).toHaveValue('5000001234567896')
    await expect(entradas.nth(1)).toHaveAttribute('type', 'password')
    await expect(entradas.nth(2)).toHaveAttribute('type', 'password')
  }
  await page.getByRole('link', { name: 'Volver al panel de ATM', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'ATM', exact: true })).toBeVisible()
  expect(control.escrituras).toEqual([])
  expect(control.documentos).toEqual(['/atm'])
})
