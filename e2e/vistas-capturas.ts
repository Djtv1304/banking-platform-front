import type { Page, TestInfo } from '@playwright/test'
import path from 'node:path'

/** Vistas de la revisión visual: serie, tema, ancho y alto */
export const VISTAS = [
  ['escritorio-claro', 'light', 1440, 1000],
  ['escritorio-oscuro', 'dark', 1440, 1000],
  ['movil-claro', 'light', 390, 844],
  ['movil-oscuro', 'dark', 390, 844],
] as const

export type Tema = (typeof VISTAS)[number][1]

/** Ajusta el tamaño y deja el tema guardado antes de cargar la aplicación */
export async function prepararVista(page: Page, tema: Tema, width: number, height: number) {
  await page.setViewportSize({ width, height })
  await page.addInitScript(tema => localStorage.setItem('enquocoop-theme', JSON.stringify({ state: { theme: tema }, version: 0 })), tema)
}

/** Guarda la página completa en `test-results/<carpeta>/<nombre>.png` */
export async function captura(page: Page, info: TestInfo, carpeta: string, nombre: string) {
  const archivo = path.join(info.config.rootDir, '..', 'test-results', carpeta, `${nombre}.png`)
  await page.screenshot({ path: archivo, animations: 'disabled', fullPage: true })
}
