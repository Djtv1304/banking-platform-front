import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

test.use({ locale: 'es-EC' })
const activa = { idAgencia: '002', codigo: 'SUC-QA', tipoAgencia: 'Sucursal', estado: 'A', idCiudad: 17, telefono: '022345678', direccion: 'Av. Personalizada ñ 10', fechaCreacion: '2026-12-15T10:00:00Z' }
const inactiva = { ...activa, idAgencia: '003', codigo: 'SUC-INACTIVA', estado: 'I' }
const matriz = { ...activa, idAgencia: '001', codigo: 'MATRIZ-QA', tipoAgencia: 'Matriz' }

async function agencias(page: Page, respuesta: 'duplicado' | 'activar' | 'restaurar' | null = null) {
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  const mutations: { method: string; path: string; body: unknown }[] = []
  const unexpected: string[] = []
  await page.route('**/api/v1/**', async route => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (path === '/api/v1/auth/refresh' && req.method() === 'POST') return route.fulfill({ status: 204 })
    if (req.method() !== 'GET') {
      mutations.push({ method: req.method(), path, body: req.postDataJSON() })
      if (respuesta === 'duplicado' && path === '/api/v1/organizacion/agencias/002' && req.method() === 'PATCH') return route.fulfill({ status: 409, json: { codigo: 'CODIGO_DUPLICADO', detail: 'Mensaje externo no usado para esta clave' } })
      if (respuesta === 'activar' && path === '/api/v1/organizacion/agencias/003/estado' && req.method() === 'PATCH') return route.fulfill({ json: { idAgencia: '003', estado: 'A' } })
      if (respuesta === 'restaurar' && path === '/api/v1/organizacion/agencias/004/restauracion' && req.method() === 'POST') return route.fulfill({ json: { idAgencia: '004', estado: 'I' } })
      unexpected.push(req.method() + ' ' + path)
      return route.fulfill({ status: 405, json: { code: 'ESCRITURA_BLOQUEADA_EN_PRUEBA' } })
    }
    if (path === '/api/v1/auth/me') return route.fulfill({ json: { idUsuario: 'qa-agencias', nombre: 'Admin QA', email: 'qa@example.invalid', roles: ['ADMIN'], permisos: [], idOrganizacion: null, idAgencia: '001' } })
    if (path === '/api/v1/auth/agencias') {
      const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
      return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: true, agenciaEsMatriz: true } })
    }
    if (path === '/api/v1/seguridad/directorio-agencias') return route.fulfill({ json: [{ ...inactiva, idAgencia: '004', codigo: 'SUC-RESTAURAR', estado: 'E' }] })
    if (path === '/api/v1/organizacion/agencias') return route.fulfill({ json: [matriz, activa, inactiva] })
    if (path === '/api/v1/organizacion/agencias/002') return route.fulfill({ json: activa })
    if (path === '/api/v1/catalogos/paises/ECU/ciudades') return route.fulfill({ json: [{ idCiudad: 17, codigoPais: 'ECU', nombre: 'Quito', provincia: 'Pichincha' }] })
    if (path === '/api/v1/organizacion/agencias/002/bovedas') return route.fulfill({ json: {
      bovedas: [{ idBoveda: 2, codigoBoveda: 'MAY-QA', tipoBoveda: 'Mayor', idAgencia: '002', idBovedaSuperior: 1, estado: 'A' }],
      superioresMayor: [{ idBoveda: 1, codigoBoveda: 'GEN-QA', tipoBoveda: 'General', idAgencia: '001', idBovedaSuperior: null, estado: 'A' }], bloqueosActivacion: ['Requisito externo QA ñ'],
    } })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return { mutations, unexpected }
}

test('listado y edición conservan filtros, borrador y validación en ambos idiomas', async ({ page }, testInfo) => {
  const api = await agencias(page, 'duplicado')
  await page.goto('/organizacion/agencias')
  const main = page.getByRole('main')
  await main.getByLabel('Código o ID').fill('SUC-QA')
  await main.getByLabel('Estado', { exact: true }).selectOption('A')
  await switchLanguage(page, 'en')
  await expect(main.getByRole('heading', { name: 'Branches', exact: true })).toBeVisible()
  await expect(main.getByLabel('Code or ID')).toHaveValue('SUC-QA')
  await expect(main.getByLabel('Status', { exact: true })).toHaveValue('A')
  await main.getByRole('button', { name: 'Edit SUC-QA', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('#agencia-codigo').fill('SUC-BORRADOR')
  await dialog.getByLabel('Phone', { exact: true }).fill('0991234567')
  await dialog.locator('#agencia-direccion').fill('Av. Ñandú 12 / QA')
  await switchLanguage(page, 'es')
  await expect(dialog.getByRole('heading', { name: 'Editar agencia SUC-QA' })).toBeVisible()
  await expect(dialog.locator('#agencia-codigo')).toHaveValue('SUC-BORRADOR')
  await expect(dialog.getByLabel('Teléfono', { exact: true })).toHaveValue('0991234567')
  await expect(dialog.locator('#agencia-direccion')).toHaveValue('Av. Ñandú 12 / QA')
  await dialog.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(dialog.getByText('Ya existe una agencia con ese código.')).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(dialog.getByText('A branch with that code already exists.')).toBeVisible()
  await expect(dialog.locator('#agencia-direccion')).toHaveValue('Av. Ñandú 12 / QA')
  await page.screenshot({ path: testInfo.outputPath('agencia-edicion-english.png'), fullPage: true })
  await switchLanguage(page, 'es')
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(main.getByLabel('Código o ID')).toHaveValue('SUC-QA')
  expect(api.mutations).toEqual([{ method: 'PATCH', path: '/api/v1/organizacion/agencias/002', body: { codigo: 'SUC-BORRADOR', telefono: '0991234567', direccion: 'Av. Ñandú 12 / QA' } }])
  expect(api.unexpected).toEqual([])
})

test('alta conserva ciudad, tipo y validación visible sin enviar', async ({ page }) => {
  const api = await agencias(page)
  await page.goto('/organizacion/agencias')
  await page.getByRole('button', { name: 'Nueva agencia', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Crear agencia' }).click()
  await expect(dialog.getByText('Ingresa el código.')).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(dialog.getByText('Enter the code.')).toBeVisible()
  await dialog.locator('#agencia-codigo').fill('SUC-NUEVA')
  await dialog.locator('#agencia-ciudad').click()
  await page.getByRole('option', { name: 'Quito (Pichincha)' }).click()
  await expect(dialog.locator('#agencia-tipo')).toContainText('Branch')
  await switchLanguage(page, 'es')
  await expect(dialog.locator('#agencia-ciudad')).toContainText('Quito (Pichincha)')
  await expect(dialog.locator('#agencia-tipo')).toContainText('Sucursal')
  await expect(dialog.locator('#agencia-codigo')).toHaveValue('SUC-NUEVA')
  expect(api.mutations).toEqual([])
})

test('cambio de estado conserva motivo y el aviso sigue el idioma', async ({ page }) => {
  const api = await agencias(page, 'activar')
  await page.goto('/organizacion/agencias')
  await page.getByRole('main').getByRole('button', { name: 'Activar SUC-INACTIVA', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Motivo', { exact: true }).fill('Motivo exacto QA ñ / 123')
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('heading')).toContainText('Activate branch')
  await expect(dialog.getByLabel('Reason', { exact: true })).toHaveValue('Motivo exacto QA ñ / 123')
  await switchLanguage(page, 'es')
  await expect(dialog.getByLabel('Motivo', { exact: true })).toHaveValue('Motivo exacto QA ñ / 123')
  await dialog.getByRole('button', { name: 'Activar', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('Activamos la agencia SUC-INACTIVA.', { exact: true })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(page.getByText('Branch SUC-INACTIVA activated.', { exact: true })).toBeVisible()
  expect(api.mutations).toEqual([{ method: 'PATCH', path: '/api/v1/organizacion/agencias/003/estado', body: { estado: 'A', motivo: 'Motivo exacto QA ñ / 123' } }])
  expect(api.unexpected).toEqual([])
})

test('bóvedas conserva tipo, superior, límites y confirmación sin guardar', async ({ page }) => {
  const api = await agencias(page)
  await page.goto('/organizacion/agencias')
  await page.getByRole('button', { name: 'Configurar bóvedas de SUC-QA' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Tipo de bóveda').selectOption('Menor')
  await dialog.getByLabel('Bóveda superior').selectOption('2')
  await dialog.getByLabel('Código', { exact: true }).fill('PUL-QA')
  await dialog.getByLabel('Límite mínimo (USD)', { exact: true }).fill('10.50')
  await dialog.getByLabel('Límite máximo (USD)', { exact: true }).fill('500.75')
  await dialog.getByRole('button', { name: 'Desactivar bóveda MAY-QA' }).click()
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('heading', { name: 'Vaults for SUC-QA' })).toBeVisible()
  await expect(dialog.getByRole('group')).toContainText('MAY-QA')
  await expect(dialog.getByLabel('Vault type')).toHaveValue('Menor')
  await expect(dialog.getByLabel('Parent vault')).toHaveValue('2')
  await expect(dialog.getByLabel('Minimum limit (USD)', { exact: true })).toHaveValue('10.50')
  await expect(dialog.getByText('Requisito externo QA ñ', { exact: true })).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(dialog.getByLabel('Código', { exact: true })).toHaveValue('PUL-QA')
  await expect(dialog.getByLabel('Límite máximo (USD)', { exact: true })).toHaveValue('500.75')
  await expect(dialog.getByRole('group')).toContainText('MAY-QA')
  expect(api.mutations).toEqual([])
})

// Regresión del consumidor compartido: conserva la presentación actual de Directorios.
test('restauración conserva el aviso del diálogo compartido', async ({ page }) => {
  const api = await agencias(page, 'restaurar')
  await page.goto('/organizacion/directorios')
  await page.getByRole('button', { name: 'Restaurar SUC-RESTAURAR' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Motivo', { exact: true }).fill('Restauración simulada QA')
  await dialog.getByRole('button', { name: 'Restaurar', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('Restauramos la agencia SUC-RESTAURAR.', { exact: true })).toBeVisible()
  expect(api.mutations).toEqual([{ method: 'POST', path: '/api/v1/organizacion/agencias/004/restauracion', body: { motivo: 'Restauración simulada QA' } }])
  expect(api.unexpected).toEqual([])
})
