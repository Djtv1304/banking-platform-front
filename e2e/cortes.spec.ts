import { expect, test, type Page } from '@playwright/test'

import { respuestaVentanilla } from './ventanilla-simulada'

/** `servidor.responde = false` corta la red de todas las consultas, como un servidor caído. */
async function simular(page: Page, responde: boolean) {
  const servidor = { responde }
  await page.route('**/api/v1/**', async (route) => {
    if (!servidor.responde) return route.abort('connectionrefused')
    const recurso = new URL(route.request().url()).pathname.replace('/api/v1', '')
    return route.fulfill({ json: respuestaVentanilla(recurso) ?? {} })
  })
  return servidor
}

test('si el servidor cae al abrir, avisa sin perder la ruta y entra al reintentar', async ({ page }) => {
  const servidor = await simular(page, false)
  await page.goto('/caja')
  await expect(page.getByRole('heading', { name: 'El servidor no responde' })).toBeVisible()
  await expect(page).toHaveURL('/caja')

  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(page.getByRole('heading', { name: 'El servidor no responde' })).toBeVisible()

  servidor.responde = true
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Inicio' })).toBeVisible()
  await expect(page).toHaveURL('/caja')
})

test('al volver la red entra sin pulsar nada', async ({ page }) => {
  const servidor = await simular(page, false)
  await page.goto('/caja')
  await expect(page.getByRole('heading', { name: 'El servidor no responde' })).toBeVisible()
  servidor.responde = true
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Inicio' })).toBeVisible()
})

test('con el servidor caído, el inicio de sesión lo dice', async ({ page }) => {
  await simular(page, false)
  await page.goto('/login')
  await expect(page.getByText('El servicio de acceso no está disponible en este momento.', { exact: false })).toBeVisible()
})

test('una dirección desconocida se dice y conserva el menú', async ({ page }) => {
  await simular(page, true)
  await page.goto('/no-existe')
  await expect(page.getByRole('heading', { name: 'Esta página no existe' })).toBeVisible()
  await page.getByRole('link', { name: 'Volver al inicio' }).click()
  await expect(page).toHaveURL('/')
})
