import { expect, test, type BrowserContext, type Page } from '@playwright/test'

import { respuestaVentanilla } from './ventanilla-simulada'

const agencias = [
  { idAgencia: '001', codigo: 'Matriz QA', estado: 'A', principal: true },
  { idAgencia: '002', codigo: 'Norte QA', estado: 'A', principal: false },
]

/** Una sesión compartida por las pestañas del navegador, como la cookie real */
async function simularSesion(context: BrowserContext) {
  let idAgencia = '001'
  const contexto = () => ({
    idAgencia, idAgenciaPrincipal: '001', agenciasAsignadas: agencias, agenciasPermitidas: agencias,
    requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false,
  })
  await context.route('**/api/v1/**', (route) => {
    const peticion = route.request()
    const recurso = new URL(peticion.url()).pathname.replace('/api/v1', '')
    if (recurso === '/auth/agencia-activa') {
      idAgencia = (peticion.postDataJSON() as { idAgencia: string }).idAgencia
      return route.fulfill({ json: contexto() })
    }
    if (recurso === '/auth/agencias') return route.fulfill({ json: contexto() })
    if (recurso === '/auth/me') return route.fulfill({ json: { ...respuestaVentanilla(recurso) as object, idAgencia } })
    return route.fulfill({ json: respuestaVentanilla(recurso) ?? {} })
  })
}

async function elegirAgencia(page: Page, idAgencia: string, nombre: string) {
  await page.getByLabel('Seleccionar agencia operativa').selectOption(idAgencia)
  await page.getByRole('button', { name: 'Cambiar', exact: true }).click()
  await expect(page.getByText(`Agencia operativa: ${nombre}`)).toBeVisible()
}

const aviso = (page: Page) => page.getByRole('alert').filter({ hasText: 'Cambió tu agencia de trabajo.' })

test('al cambiar de agencia en una pestaña, la otra avisa y conserva lo escrito', async ({ context, page: trabajo }) => {
  await simularSesion(context)
  await trabajo.goto('/caja')
  await trabajo.getByRole('link', { name: 'Registrar depósito' }).click()
  const cuenta = trabajo.getByLabel('Número de cuenta')
  await cuenta.fill('1000000501')

  const otra = await context.newPage()
  await otra.goto('/')
  await elegirAgencia(otra, '002', 'Norte QA')
  await expect(aviso(otra)).toBeHidden()

  await expect(aviso(trabajo)).toBeVisible()
  await expect(cuenta).toHaveValue('1000000501')
  await expect(trabajo.getByText('Agencia operativa: Matriz QA')).toBeVisible()

  // Si vuelve a la agencia de esta pestaña, el aviso ya no hace falta
  await elegirAgencia(otra, '001', 'Matriz QA')
  await expect(aviso(trabajo)).toBeHidden()
  await elegirAgencia(otra, '002', 'Norte QA')

  await trabajo.getByRole('button', { name: 'Recargar página' }).click()
  await expect(trabajo.getByText('Agencia operativa: Norte QA')).toBeVisible()
  await expect(aviso(trabajo)).toBeHidden()
})
