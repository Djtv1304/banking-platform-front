import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { switchLanguage } from './helpers/idioma-simulado'

test.use({ locale: 'es-EC' })
const agenciasQA = Array.from({ length: 21 }, (_, i) => ({ idAgencia: String(i + 1).padStart(3, '0'), codigo: `SUC-${i + 1}`, tipoAgencia: i === 0 ? 'Matriz' : 'Sucursal', estado: i === 20 ? 'E' : 'A', idCiudad: 17, telefono: null, direccion: null, fechaCreacion: '2026-12-15T10:00:00Z' }))
const csv = 'idUsuario,estado\n32,Activo\n'
async function directorios(page: Page, modo: 'normal' | 'auditor' | 'vacio' = 'normal') {
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  const consultas: { url: string; body: Record<string, unknown> }[] = []
  const writes: { path: string; body: unknown }[] = []
  const blocked: string[] = []
  const documents: string[] = []
  let csvAttempts = 0
  page.on('request', request => { if (request.isNavigationRequest() && request.resourceType() === 'document' && request.frame() === page.mainFrame()) documents.push(request.url()) })
  await page.route('**/*', route => {
    const req = route.request()
    if (new URL(req.url()).origin === 'http://127.0.0.1:5176' && ['GET', 'HEAD'].includes(req.method())) return route.continue()
    blocked.push(req.method() + ' ' + req.url())
    return route.abort()
  })
  await page.route('**/api/v1/**', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (path === '/api/v1/auth/refresh' && req.method() === 'POST') return route.fulfill({ status: 204 })
    if (path === '/api/v1/auth/me') return route.fulfill({ json: { idUsuario: 'qa-directorios', nombre: 'Personal QA', email: 'qa@example.invalid', roles: [modo === 'auditor' ? 'AUDITOR' : 'ADMIN'], permisos: modo === 'auditor' ? [] : ['org-exportar'], idOrganizacion: null, idAgencia: '001' } })
    if (path === '/api/v1/auth/agencias') {
      const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
      return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: true, agenciaEsMatriz: true } })
    }
    if (path === '/api/v1/aprobaciones') return route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 100, pendientesParaMi: 0, diasResaltar: 12 } })
    if (path === '/api/v1/seguridad/directorio-agencias' && req.method() === 'GET') return route.fulfill({ json: modo === 'vacio' ? [] : agenciasQA.filter(a => !url.searchParams.get('q') || a.codigo.includes(url.searchParams.get('q')!)) })
    if (path === '/api/v1/seguridad/directorio-usuarios/busqueda' && req.method() === 'POST') {
      const body = req.postDataJSON()
      consultas.push({ url: req.url(), body })
      if (body.formato === 'csv') {
        if (++csvAttempts === 1) return route.fulfill({ json: { mensaje: 'Formato de prueba inválido' } })
        return route.fulfill({ contentType: 'text/csv; charset=utf-8', body: csv })
      }
      return route.fulfill({ json: { page: body.page, pageSize: 20, total: 41, items: [
        { idUsuario: 32, username: 'Activo', nombres: 'Persona QA', apellidos: 'Ñandú', email: '', rol: 'ADMIN', roles: ['ADMIN'], estado: 'Activo', idAgencia: '001', vinculado: true, fechaCreacion: '2026-12-15' },
        { idUsuario: 33, username: 'Guardar', nombres: 'Nombre personalizado', apellidos: 'QA', email: '', rol: 'ROL_PERSONALIZADO', estado: 'Guardar', idAgencia: null, vinculado: false, fechaCreacion: '2026-12-15' },
      ] } })
    }
    if (path === '/api/v1/organizacion/agencias/021/restauracion' && req.method() === 'POST') {
      writes.push({ path, body: req.postDataJSON() })
      return route.fulfill({ json: { idAgencia: '021', estado: 'I' } })
    }
    if (req.method() !== 'GET') { blocked.push(req.method() + ' ' + path); return route.fulfill({ status: 405, json: { code: 'ESCRITURA_BLOQUEADA' } }) }
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return { consultas, writes, blocked, documents }
}

test('agencias conserva página, filtro y motivo con restauración abierta ES EN ES', async ({ page }) => {
  const api = await directorios(page)
  await page.goto('/organizacion/directorios')
  const main = page.getByRole('main')
  await main.getByRole('button', { name: 'Siguiente', exact: true }).click()
  await expect(main.getByRole('cell', { name: 'SUC-21', exact: true })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(main.getByRole('heading', { name: 'Directories', exact: true })).toBeVisible()
  await expect(main.getByRole('cell', { name: 'SUC-21', exact: true })).toBeVisible()
  await expect(main.getByRole('cell', { name: 'Removed', exact: true })).toBeVisible()
  await expect(main.getByRole('button', { name: 'Next', exact: true })).toBeDisabled()
  await switchLanguage(page, 'es')
  await main.locator('#buscar-directorio').fill('SUC-21')
  await main.getByRole('button', { name: 'Aplicar filtro', exact: true }).click()
  await main.getByRole('button', { name: 'Restaurar SUC-21' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Motivo', { exact: true }).fill('Restauración ficticia ñ / 123')
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('heading')).toContainText('Restore branch SUC-21')
  await expect(dialog.getByLabel('Reason', { exact: true })).toHaveValue('Restauración ficticia ñ / 123')
  await switchLanguage(page, 'es')
  await dialog.getByRole('button', { name: 'Restaurar', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(main.locator('#buscar-directorio')).toHaveValue('SUC-21')
  await switchLanguage(page, 'en')
  await expect(main.getByText('Branch SUC-21 restored.', { exact: true })).toBeVisible()
  expect(api.writes).toEqual([{ path: '/api/v1/organizacion/agencias/021/restauracion', body: { motivo: 'Restauración ficticia ñ / 123' } }])
  expect(api.blocked).toEqual([])
  expect(api.documents).toHaveLength(1)
})

test('usuarios conserva filtros aplicados y borrador, orden, página y datos personalizados', async ({ page }, testInfo) => {
  const api = await directorios(page)
  await page.goto('/organizacion/directorios')
  const main = page.getByRole('main')
  await main.getByRole('button', { name: 'Usuarios', exact: true }).click()
  await main.locator('#directorio-nombre').fill('Persona ñ QA')
  await main.locator('#directorio-id').fill('32')
  await main.locator('#directorio-agencia').selectOption('001')
  await main.getByRole('button', { name: 'Aplicar filtros', exact: true }).click()
  await main.getByRole('columnheader', { name: 'Nombres', exact: true }).getByRole('button').click()
  await main.getByRole('button', { name: 'Siguiente', exact: true }).click()
  await expect.poll(() => api.consultas.at(-1)?.body.page).toBe(2)
  await main.locator('#directorio-nombre').fill('Borrador no aplicado ñ')
  await switchLanguage(page, 'en')
  await expect(main.locator('#directorio-nombre')).toHaveValue('Borrador no aplicado ñ')
  await expect(main.locator('#directorio-id')).toHaveValue('32')
  await expect(main.locator('#directorio-agencia')).toHaveValue('001')
  await expect(main.locator('th[aria-sort="ascending"]')).toContainText('Given names')
  await expect(main.getByRole('cell', { name: 'Activo', exact: true })).toBeVisible()
  await expect(main.getByRole('cell', { name: 'Guardar', exact: true })).toHaveCount(2)
  await expect(main.getByRole('cell', { name: 'Active', exact: true })).toBeVisible()
  await expect(main.getByRole('cell', { name: 'Administrator', exact: true })).toBeVisible()
  await expect(main.getByRole('cell', { name: 'ROL_PERSONALIZADO', exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('usuarios-directorio-english.png'), fullPage: true })
  await switchLanguage(page, 'es')
  await expect(main.locator('th[aria-sort="ascending"]')).toContainText('Nombres')
  await expect(main.locator('#directorio-nombre')).toHaveValue('Borrador no aplicado ñ')
  const ultima = api.consultas.at(-1)!
  expect(ultima.body).toMatchObject({ nombre: 'Persona ñ QA', idUsuario: 32, idAgencia: '001', sort: 'nombres,asc', page: 2, pageSize: 20 })
  expect(new URL(ultima.url).search).toBe('')
  expect(api.writes).toEqual([])
  expect(api.blocked).toEqual([])
  expect(api.documents).toHaveLength(1)
})

test('CSV conserva consulta y contenido; aviso propio cambia sin perder filtros', async ({ page }) => {
  const api = await directorios(page)
  await page.goto('/organizacion/directorios')
  const main = page.getByRole('main')
  await main.getByRole('button', { name: 'Usuarios', exact: true }).click()
  await main.locator('#directorio-nombre').fill('Persona de prueba')
  await main.getByRole('button', { name: 'Aplicar filtros', exact: true }).click()
  await main.getByRole('button', { name: 'Exportar página CSV', exact: true }).click()
  await expect(main.getByText('El servidor no devolvió un archivo CSV.', { exact: true })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(main.getByText('The server did not return a CSV file.', { exact: true })).toBeVisible()
  const descargando = page.waitForEvent('download')
  await main.getByRole('button', { name: 'Export page as CSV', exact: true }).click()
  const descarga = await descargando
  expect(descarga.suggestedFilename()).toBe('usuarios.csv')
  expect(await readFile((await descarga.path())!, 'utf8')).toBe(csv)
  expect(api.consultas.filter(c => c.body.formato === 'csv')).toHaveLength(2)
  for (const consulta of api.consultas.filter(c => c.body.formato === 'csv')) {
    expect(consulta.body).toMatchObject({ nombre: 'Persona de prueba', page: 1, pageSize: 20, formato: 'csv' })
    expect(new URL(consulta.url).search).toBe('')
  }
  await switchLanguage(page, 'es')
  await expect(main.locator('#directorio-nombre')).toHaveValue('Persona de prueba')
  expect(api.writes).toEqual([])
  expect(api.blocked).toEqual([])
  expect(api.documents).toHaveLength(1)
})

test('auditor conserva consulta sin ofrecer restauración ni exportación', async ({ page }) => {
  const api = await directorios(page, 'auditor')
  await page.goto('/organizacion/directorios')
  const main = page.getByRole('main')
  await main.getByRole('button', { name: 'Siguiente', exact: true }).click()
  await switchLanguage(page, 'en')
  await expect(main.getByRole('cell', { name: 'SUC-21', exact: true })).toBeVisible()
  await expect(main.getByRole('button', { name: /Restore|Export/ })).toHaveCount(0)
  await switchLanguage(page, 'es')
  await expect(main.getByRole('button', { name: /Restaurar|Exportar/ })).toHaveCount(0)
  expect(api.writes).toEqual([])
  expect(api.blocked).toEqual([])
  expect(api.documents).toHaveLength(1)
})
