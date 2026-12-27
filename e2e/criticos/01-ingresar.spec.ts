import { expect, test } from './flujo'

test('ingresar: sin sesión lleva al acceso seguro', async ({ browser, baseURL }) => {
  const anonimo = await browser.newContext({ baseURL, locale: 'es-EC' })
  const page = await anonimo.newPage()
  await page.goto('/registrar-cliente')
  await expect(page).toHaveURL(/\/login/)
  const enlace = await page.getByRole('link', { name: 'Iniciar sesión' }).getAttribute('href')
  const respuesta = await anonimo.request.get(enlace ?? '', { maxRedirects: 0 })
  expect(respuesta.status()).toBe(302)
  expect(new URL(respuesta.headers().location).protocol).toBe('https:')
  await anonimo.close()
})

test('ingresar: con sesión abre el inicio y el menú', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Menú de usuario' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Secciones' }).getByRole('link').first()).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})
