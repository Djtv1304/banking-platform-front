import type { Page } from '@playwright/test'

import { cedulaDePrueba } from './datos-prueba'
import { expect, test } from './flujo'

const continuar = (page: Page) => page.getByRole('button', { name: 'Continuar', exact: true }).click()

/** Con nombre elige esa opción; sin él, la primera, para no depender del catálogo del ambiente */
async function elegir(page: Page, id: string, nombre?: string) {
  await page.locator(`#${id}`).click()
  await (nombre ? page.getByRole('option', { name: nombre, exact: true }) : page.getByRole('option').first()).click()
}

test('registrar un cliente y encontrarlo', async ({ page }) => {
  const cedula = cedulaDePrueba()

  await page.goto('/registrar-cliente')
  await expect(page.locator('#tipoDocumento')).toHaveText('Cédula')
  await page.locator('#identificacion').fill(cedula)
  await continuar(page)

  await page.locator('#nombres').fill('PRUEBA')
  await page.locator('#apellidos').fill('Flujo Crítico')
  await page.locator('#fechaNacimiento').fill('15')
  await page.locator('#fechaNacimiento-mes').selectOption('01')
  await page.locator('#fechaNacimiento-anio').fill('1990')
  await elegir(page, 'genero', 'Femenino')
  await elegir(page, 'estadoCivil', 'Soltero/a')
  await page.locator('#telefonoCelular').fill('990000000')
  await page.locator('#email').fill(`prueba.${cedula}@example.com`)
  await continuar(page)

  await elegir(page, 'direccion-0-provincia')
  await elegir(page, 'direccion-0-ciudad')
  await page.locator('#direccion-0-calle').fill('PRUEBA Calle 1 y Calle 2')
  await page.locator('#direccion-0-referencia').fill('PRUEBA sin ubicación real')
  await continuar(page)

  await page.getByLabel('Grupo de actividad económica (sección CIIU)').selectOption({ index: 1 })
  await page.getByRole('radiogroup', { name: 'Actividad económica' }).locator('label').first().click()
  await page.getByRole('checkbox', { name: /El cliente autoriza/ }).check()
  await page.getByRole('button', { name: 'Continuar a antecedentes' }).click()

  await page.getByRole('radio', { name: 'No', exact: true }).check()
  await page.getByRole('checkbox', { name: /Ninguno:/ }).check()
  await page.getByRole('button', { name: 'Revisar y enviar' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Registrar cliente' }).click()
  await expect(page.getByRole('heading', { name: 'Cliente registrado' })).toBeVisible()

  await page.goto('/clientes-busqueda')
  await page.locator('#clientes-identificacion').fill(cedula)
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await expect(page.getByText(/PRUEBA/).first()).toBeVisible()
})
