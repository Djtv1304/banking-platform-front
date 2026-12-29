import { expect, test, type Page } from '@playwright/test'

export async function revisarPanel(page: Page, nombre: string) {
  const raiz = page.locator('html')
  await expect(raiz).toHaveCSS('color-scheme', await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
  expect(await raiz.evaluate(elemento => elemento.scrollWidth - elemento.clientWidth)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: test.info().outputPath(nombre + '.png'), fullPage: true })
}
