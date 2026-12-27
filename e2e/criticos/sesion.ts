import { chromium, type FullConfig } from '@playwright/test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

const ESPERA_INGRESO_MS = 5 * 60_000

/**
 * El ingreso pide segundo factor, así que lo hace una persona en la ventana que se abre.
 * La sesión se guarda en una carpeta temporal solo mientras corren los flujos y se borra al terminar.
 */
export default async function prepararSesion(config: FullConfig) {
  const { baseURL, channel, locale, timezoneId } = config.projects[0].use
  const carpeta = await mkdtemp(path.join(tmpdir(), 'enquo-criticos-'))
  const borrar = () => rm(carpeta, { recursive: true, force: true })
  const navegador = await chromium.launch({ channel, headless: false })
  try {
    const contexto = await navegador.newContext({ baseURL, locale, timezoneId })
    const pagina = await contexto.newPage()
    const ingreso = pagina.waitForResponse(
      (respuesta) => new URL(respuesta.url()).pathname === '/api/v1/auth/me' && respuesta.ok(),
      { timeout: ESPERA_INGRESO_MS },
    )
    await Promise.all([ingreso, pagina.goto('/')])
    const archivo = path.join(carpeta, 'sesion.json')
    await writeFile(archivo, JSON.stringify(await contexto.storageState()), { mode: 0o600 })
    process.env.E2E_SESION = archivo
  } catch (error) {
    await borrar()
    throw new Error('No se completó el ingreso en la ventana abierta: no se ejecutó ningún flujo.', { cause: error })
  } finally {
    await navegador.close()
  }
  return borrar
}
