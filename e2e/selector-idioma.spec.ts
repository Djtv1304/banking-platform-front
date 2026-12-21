import { expect, test, type Page } from '@playwright/test'

async function preparar(page: Page, login = false) {
  const writes: string[] = []
  const agency = { idAgencia: '001', codigo: '001', nombre: 'Matriz QA', estado: 'A', tipoAgencia: 'Matriz', provincia: 'Guayas', ciudad: 'Guayaquil' }
  await page.addInitScript(() => { if (!localStorage.getItem('enquocoop-language')) localStorage.setItem('enquocoop-language', 'es') })
  await page.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== 'http://127.0.0.1:5176') return route.abort('blockedbyclient')
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const path = url.pathname.replace('/api/v1', '')
    if (path === '/auth/refresh') return route.fulfill({ status: login ? 401 : 204 })
    if (request.method() !== 'GET' && path !== '/usuarios/busqueda') {
      writes.push(path)
      return route.fulfill({ status: 405 })
    }
    const fixtures: Record<string, unknown> = {
      '/auth/me': { idUsuario: 'qa', nombre: 'Operador QA', email: 'qa@example.invalid', idOrganizacion: null, idAgencia: '001', roles: ['ADMIN'], permisos: ['usuariosEditar'] },
      '/auth/agencias': { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agency], agenciasPermitidas: [agency], requiereSeleccionAgencia: false, alcanceGlobal: true },
      '/catalogos/agencias': [agency],
      '/usuarios/busqueda': { items: [], page: 1, pageSize: 20, total: 0 },
      '/aprobaciones/accesos': { puedeVer: true, puedeSolicitar: false, pendientesParaMi: 0, diasResaltar: 3 },
      '/aprobaciones/notificaciones': { items: [], total: 0 },
      '/institucion': { nombre: 'Cooperativa QA', sitioWeb: null, logoUrl: null, origen: 'ENTIDAD' },
    }
    if (login && path === '/auth/me') return route.fulfill({ status: 401 })
    return Object.hasOwn(fixtures, path) ? route.fulfill({ json: fixtures[path] }) : route.fulfill({ status: 404, json: { code: 'RUTA_SIMULADA_DESCONOCIDA' } })
  })
  return writes
}

test('selector aprobado junto al perfil y ausente de diálogos', async ({ page }) => {
  const writes = await preparar(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/usuarios')
  const header = page.getByRole('banner')
  const language = header.getByRole('button', { name: 'Idioma', exact: true })
  await expect(language).toBeVisible()
  const button = (await language.boundingBox())!
  const label = (await header.getByText('Operador QA', { exact: true }).boundingBox())!
  const avatar = (await header.getByRole('button', { name: 'Menú de usuario', exact: true }).boundingBox())!
  expect(button.width).toBe(36)
  expect(button.height).toBe(36)
  expect(button.x - label.x - label.width).toBe(16)
  expect(avatar.x).toBeGreaterThan(button.x)
  await language.focus()
  await page.keyboard.press('Enter')
  await page.getByRole('menuitemradio', { name: 'English', exact: true }).click()
  await page.getByRole('button', { name: 'New user', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: /^(Idioma|Language)$/ })).toHaveCount(0)
  await page.keyboard.press('Tab')
  expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  expect(writes).toEqual([])
})

test('inicio de sesión conserva su selector y opciones de idioma', async ({ page }) => {
  const writes = await preparar(page, true)
  await page.goto('/login')
  const language = page.getByRole('button', { name: 'Idioma', exact: true })
  await expect(language).toBeVisible()
  expect((await language.boundingBox())!.height).toBe(44)
  await language.click()
  await page.getByRole('menuitemradio', { name: 'English', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'System sign-in', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Language', exact: true })).toBeVisible()
  expect(writes).toEqual([])
})
