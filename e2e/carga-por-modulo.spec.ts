import { expect, test, type Page } from '@playwright/test'

import { respuestaVentanilla } from './ventanilla-simulada'

const MODULO_CAJA = '**/features/caja/paginas.ts*'

async function abrirInicio(page: Page) {
  await page.route('**/api/v1/**', (route) => {
    const recurso = new URL(route.request().url()).pathname.replace('/api/v1', '')
    return route.fulfill({ json: respuestaVentanilla(recurso) ?? {} })
  })
  await page.goto('/')
  await expect(menu(page)).toBeVisible()
}
const menu = (page: Page) => page.getByRole('navigation').getByRole('link', { name: 'Mi ventanilla' })
const aviso = (page: Page) => page.getByRole('heading', { name: 'No pudimos mostrar esta pantalla' })

test('mientras baja el módulo sigue la pantalla anterior y se avisa', async ({ page }) => {
  let soltar = () => {}
  const espera = new Promise<void>((resolve) => { soltar = resolve })
  await page.route(MODULO_CAJA, async (route) => {
    await espera
    await route.continue()
  })
  await abrirInicio(page)
  await menu(page).click()
  await expect(page.getByText('Cargando información…')).toBeAttached()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('main')).not.toBeEmpty()

  soltar()
  await expect(page).toHaveURL('/caja')
  await expect(page.getByText('Cargando información…')).not.toBeAttached()
  await expect(aviso(page)).toBeHidden()
})

test('si el módulo no se puede bajar, avisa sin quitar el menú y entra al volver a cargar', async ({ page }) => {
  await page.route(MODULO_CAJA, (route) => route.abort())
  await abrirInicio(page)
  await menu(page).click()
  await expect(aviso(page)).toBeVisible()
  await expect(page.getByText('Se cortó la conexión o hay una versión nueva del sistema.')).toBeVisible()
  await expect(menu(page)).toBeVisible()
  await expect(page).toHaveURL('/caja')

  await page.unroute(MODULO_CAJA)
  await page.getByRole('button', { name: 'Volver a cargar' }).click()
  await expect(menu(page)).toBeVisible()
  await expect(page).toHaveURL('/caja')
  await expect(aviso(page)).toBeHidden()
})

test('si falla al abrir la aplicación en esa pantalla, también avisa', async ({ page }) => {
  await abrirInicio(page)
  await page.route(MODULO_CAJA, (route) => route.abort())
  await page.goto('/caja')
  await expect(aviso(page)).toBeVisible()
  await expect(menu(page)).toBeVisible()
})
