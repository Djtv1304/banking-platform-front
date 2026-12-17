import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

test.use({ locale: 'es-EC' })

async function seguridad(page: Page, activa = false) {
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  const writes: string[] = []
  await page.route('**/api/v1/**', async route => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (path === '/api/v1/auth/refresh' && req.method() === 'POST') return route.fulfill({ status: 204 })
    if (req.method() !== 'GET') { writes.push(req.method() + ' ' + path); return route.fulfill({ status: 405, json: { code: 'ESCRITURA_PROHIBIDA_EN_PRUEBA' } }) }
    if (path === '/api/v1/auth/me') return route.fulfill({ json: { idUsuario: 'qa-seguridad', nombre: 'Admin QA', email: 'qa@example.invalid', roles: ['ADMIN'], permisos: [], autorizacion: activa ? { activa: true, version: 'a'.repeat(64), funciones: ['clientes.consultar', 'clientes.editar', 'usuarios.administrar'], rutas: [] } : undefined, idOrganizacion: null, idAgencia: '001' } })
    if (path === '/api/v1/auth/agencias') return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [{ idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }], agenciasPermitidas: [], requiereSeleccionAgencia: false, alcanceGlobal: true, accesoTodasAgencias: true, agenciaEsMatriz: true } })
    if (path === '/api/v1/seguridad/pestanas/configuracion') return route.fulfill({ json: { version: 'a'.repeat(64), activa: false, pestanas: [], secciones: [] } })
    if (path === '/api/v1/seguridad/accesos/configuracion') return route.fulfill({ json: {
      modelo: 'FUNCIONES_POR_ROL', version: 'a'.repeat(64), activa: true, roles: ['ADMIN', 'ASESOR'], ajustes: [],
      funciones: [
        { id: 'clientes.consultar', nombre: 'Consultar clientes', modulo: 'Clientes', rutas: [], rolesIniciales: ['ADMIN', 'ASESOR'], delegable: true, motivoProteccion: null, dependencias: [] },
        { id: 'clientes.editar', nombre: 'Editar cliente', modulo: 'Clientes', rutas: [], rolesIniciales: ['ADMIN'], delegable: true, motivoProteccion: null, dependencias: ['clientes.consultar'] },
        { id: 'usuarios.administrar', nombre: 'Administrar usuarios, roles y agencias', modulo: 'Seguridad', rutas: [], rolesIniciales: ['ADMIN'], delegable: false, motivoProteccion: 'La asignación inicial de esta función está protegida.', dependencias: [] },
        { id: 'qa.personalizada', nombre: 'Guardar', modulo: 'Módulo QA ñ', rutas: [], rolesIniciales: [], delegable: true, motivoProteccion: null, dependencias: [] },
      ],
    } })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return writes
}

for (const activa of [false, true]) test('roles y accesos cambia de idioma sin alterar rol ni contenido: activa=' + activa, async ({ page }) => {
  const writes = await seguridad(page, activa)
  await page.goto('/seguridad/roles')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Roles y accesos' })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(main.getByRole('heading', { name: 'Roles and access' })).toBeVisible()
  await expect(main.getByRole('heading', { name: 'Administrator' })).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(main.getByRole('heading', { name: 'Roles y accesos' })).toBeVisible()
  expect(writes).toEqual([])
})

test('editor conserva rol, filtros, permisos y motivo al cambiar idioma', async ({ page }, testInfo) => {
  const writes = await seguridad(page)
  await page.goto('/seguridad/pestanas')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Accesos por función' })).toBeVisible()
  await main.getByRole('button', { name: /^Administrador/ }).click()
  await main.getByRole('checkbox', { name: 'Editar cliente: Administrador' }).uncheck()
  await main.getByLabel('Motivo del cambio').fill('Borrador QA ñ / 123')
  await switchLanguage(page, 'en')
  await expect(main.getByRole('heading', { name: 'Access by function' })).toBeVisible()
  await expect(main.getByLabel('Reason for the change')).toHaveValue('Borrador QA ñ / 123')
  await expect(main.getByRole('checkbox', { name: 'Find clients: Administrator' })).toBeChecked()
  await expect(main.getByRole('checkbox', { name: 'Manage users, roles and branches: Administrator' })).toBeDisabled()
  await expect(main.getByRole('checkbox', { name: 'Guardar: Administrator' })).not.toBeChecked()
  await expect(main.getByText('Módulo QA ñ', { exact: true })).toBeVisible()
  await main.getByLabel('Search by function or module').fill('Security')
  await expect(main.getByRole('checkbox', { name: 'Manage users, roles and branches: Administrator' })).toBeVisible()
  await main.getByLabel('Search by function or module').fill('Edit client')
  await expect(main.getByRole('checkbox', { name: 'Find clients: Administrator' })).toHaveCount(0)
  await expect(main.getByRole('checkbox', { name: 'Edit client: Administrator' })).not.toBeChecked()
  await page.screenshot({ path: testInfo.outputPath('seguridad-en.png'), fullPage: true })
  await switchLanguage(page, 'es')
  await expect(main.getByLabel('Buscar función o módulo')).toHaveValue('Edit client')
  await expect(main.getByLabel('Motivo del cambio')).toHaveValue('Borrador QA ñ / 123')
  await main.getByRole('button', { name: 'Revisar y guardar' }).click()
  await expect(page.getByRole('dialog', { name: 'Confirmar cambios de acceso' })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(page.getByRole('dialog', { name: 'Confirm access changes' })).toBeVisible()
  await expect(page.getByRole('dialog').getByText('Borrador QA ñ / 123', { exact: false })).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(page.getByRole('dialog', { name: 'Confirmar cambios de acceso' })).toBeVisible()
  await page.getByRole('button', { name: 'Volver al borrador' }).click()
  await expect(main.getByLabel('Motivo del cambio')).toHaveValue('Borrador QA ñ / 123')
  expect(writes).toEqual([])
})
