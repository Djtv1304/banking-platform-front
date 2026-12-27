import { expect, test } from '@playwright/test'

import { respuestaVentanilla } from './ventanilla-simulada'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/**', (route) => {
    const recurso = new URL(route.request().url()).pathname.replace('/api/v1', '')
    if (recurso === '/aprobaciones/accesos') return route.fulfill({ json: { puedeVer: true, puedeSolicitar: true, pendientesParaMi: 3, diasResaltar: 5 } })
    return route.fulfill({ json: respuestaVentanilla(recurso) ?? {} })
  })
})

test('cada pantalla tiene su título en la pestaña', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle('Inicio · Sistema de gestión')
  await page.getByRole('navigation').getByRole('link', { name: 'Mi ventanilla' }).click()
  await expect(page).toHaveTitle('Mi ventanilla · Sistema de gestión')
})

test('la primera tecla Tab ofrece saltar el menú y lleva al contenido sin cambiar la dirección', async ({ page }) => {
  await page.goto('/caja')
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Inicio' })).toBeVisible()
  await page.keyboard.press('Tab')
  const salto = page.getByRole('link', { name: 'Saltar al contenido' })
  await expect(salto).toBeFocused()
  await expect(salto).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
  await expect(page).toHaveURL('/caja')
})

test('el menú dice cuántas aprobaciones esperan, abierto y plegado', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Aprobaciones 3 pendientes para mí', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Contraer menú' }).click()
  await expect(page.getByRole('link', { name: 'Aprobaciones: 3 pendientes para mí', exact: true })).toBeVisible()
})
