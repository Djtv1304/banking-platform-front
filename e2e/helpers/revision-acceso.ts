import type { Locator, Page, TestInfo } from '@playwright/test'

export async function revisarAcceso(page: Page, info: TestInfo, nombre: string, panelMovil?: Locator) {
  if (!process.env.REVISION_ACCESO) return

  await page.setViewportSize({ width: 1366, height: 920 })
  await page.screenshot({ path: info.outputPath(nombre + '.png') })

  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Contraer menú' }).click()
  await page.evaluate(() => {
    document.documentElement.classList.add('dark')
    document.documentElement.style.colorScheme = 'dark'
  })
  await page.setViewportSize({ width: 390, height: 1550 })
  const path = info.outputPath(nombre + '-movil.png')
  if (panelMovil) await panelMovil.screenshot({ path })
  else await page.screenshot({ path, fullPage: true })
}
