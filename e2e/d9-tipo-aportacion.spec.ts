import { expect, test } from '@playwright/test'

import { respuestaVentanilla } from './ventanilla-simulada'

test('D9 muestra Certificados de aportación y envía el identificador del catálogo', async ({ page }) => {
  let solicitud: unknown
  await page.route('**/api/v1/**', async route => {
    const peticion = route.request()
    const ruta = new URL(peticion.url()).pathname.replace('/api/v1', '')
    switch (ruta) {
      case '/auth/me':
        return route.fulfill({ json: {
          idUsuario: 'd9_qa', nombre: 'Persona QA', email: 'd9@example.invalid', idOrganizacion: null, idAgencia: '001',
          roles: ['ADMIN'], permisos: ['prd-consultar', 'prd-editar'],
        } })
      case '/productos/grupos':
        return route.fulfill({ json: [{ idGrupoProducto: 1, codigo: 'APO', nombre: 'Aportaciones', naturaleza: 'Cuenta', orden: 1, estado: 'A' }] })
      case '/productos/tipos':
        return route.fulfill({ json: [{ idTipoProducto: 19, codigo: 'CERTIFICADO_APORTACION', nombre: 'CERTIFICADO_APORTACION', tipoProducto: 'Cuenta', tipoCuenta: 'CERTIFICADO_APORTACION' }] })
      case '/productos':
        if (peticion.method() === 'GET') return route.fulfill({ json: [] })
        solicitud = peticion.postDataJSON()
        return route.fulfill({ status: 201, json: {
          idProducto: 42, codigoProducto: 'APOQA', nombreProducto: 'Aportaciones QA', tipoProducto: 'Cuenta',
          idGrupoProducto: 1, idTipoProducto: 19, tipoCuenta: 'CERTIFICADO_APORTACION', codigoTipoProducto: 'CERTIFICADO_APORTACION',
          permiteOperacionesPresenciales: true, estado: 'I', estadoCatalogo: 'Borrador', subproductos: [],
        } })
      default:
        return route.fulfill({ json: respuestaVentanilla(ruta) ?? [] })
    }
  })

  await page.goto('/productos')
  await page.getByRole('button', { name: 'Nuevo subproducto', exact: true }).click()
  await page.getByRole('combobox', { name: 'Tipo de cuenta' }).click()
  await expect(page.getByRole('option', { name: 'CERTIFICADO_APORTACION', exact: true })).toHaveCount(0)
  await page.getByRole('option', { name: 'Certificados de aportación', exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Tipo de cuenta' })).toHaveText('Certificados de aportación')
  await page.getByLabel('Código', { exact: true }).fill('APOQA')
  await page.getByLabel('Nombre', { exact: true }).fill('Aportaciones QA')
  await page.getByRole('button', { name: 'Crear en Borrador' }).click()
  await expect(page.getByText(/Creamos Aportaciones QA en Borrador/)).toBeVisible()
  expect(solicitud).toMatchObject({ idGrupoProducto: 1, tipoProducto: 'Cuenta', idTipoProducto: 19 })
  expect(solicitud).not.toHaveProperty('tipoCuenta')
})
