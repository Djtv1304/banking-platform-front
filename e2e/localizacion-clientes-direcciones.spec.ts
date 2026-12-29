import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

test.use({ locale: 'es-EC' })
const calle1 = '****** CASA-A', calle2 = '****** CASA-B'
async function direcciones(page: Page, modo: 'editar' | 'alta' | 'principal' | 'baja' | 'lectura') {
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  let lista = [
    { idDireccion: 1, tipoDireccion: 'Domicilio', codigoPais: 'ECU', idCiudad: 17, sector: '****** SECTOR-A', calleDireccion: calle1, referenciaUbicacion: '****** REF-A', codigoPostal: null, esPrincipal: true, estado: 'Activo' },
    { idDireccion: 2, tipoDireccion: 'Trabajo', codigoPais: 'ECU', idCiudad: 17, sector: '****** SECTOR-B', calleDireccion: calle2, referenciaUbicacion: '****** REF-B', codigoPostal: null, esPrincipal: false, estado: 'Activo' },
    { idDireccion: 3, tipoDireccion: 'PERSONAL', codigoPais: 'ECU', idCiudad: 17, sector: null, calleDireccion: '****** ARCHIVO-C', referenciaUbicacion: '****** REF-C', codigoPostal: null, esPrincipal: false, estado: 'Inactivo' },
  ]
  const writes: { method: string; path: string; body?: unknown }[] = [], blocked: string[] = [], documents: string[] = []
  page.on('request', req => { if (req.isNavigationRequest() && req.resourceType() === 'document' && req.frame() === page.mainFrame()) documents.push(req.url()) })
  await page.route('**/*', route => { const req = route.request(); if (new URL(req.url()).origin === 'http://127.0.0.1:5176' && ['GET', 'HEAD'].includes(req.method())) return route.continue(); blocked.push(req.method() + ' ' + req.url()); return route.abort() })
  await page.route('**/api/v1/**', async route => {
    const req = route.request(), path = new URL(req.url()).pathname
    if (path === '/api/v1/auth/refresh' && req.method() === 'POST') return route.fulfill({ status: 204 })
    if (path === '/api/v1/auth/me') return route.fulfill({ json: { idUsuario: 'qa-direcciones', nombre: 'Personal QA', email: 'qa@example.invalid', roles: ['ASESOR'], permisos: [], autorizacion: { activa: true, version: 'a'.repeat(64), funciones: ['clientes.consultar', 'clientes.direcciones.consultar', ...(modo === 'lectura' ? [] : ['clientes.direcciones.gestionar'])], rutas: [] }, idOrganizacion: null, idAgencia: '001' } })
    if (path === '/api/v1/auth/agencias') { const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }; return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, agenciaEsMatriz: true } }) }
    if (path === '/api/v1/catalogos/agencias') return route.fulfill({ json: [] })
    if (path === '/api/v1/catalogos/paises') return route.fulfill({ json: [{ codigoPais: 'ECU', codigoNumerico: '218', nombrePais: 'Ecuador' }] })
    if (path === '/api/v1/catalogos/paises/ECU/ciudades') return route.fulfill({ json: [{ idCiudad: 17, codigoPais: 'ECU', nombre: 'Quito', provincia: 'Pichincha' }] })
    if (path === '/api/v1/catalogos/tipos-direccion') return route.fulfill({ json: [{ codigo: 'Domicilio', nombre: 'Activo', descripcion: null, estado: 'A' }, { codigo: 'Trabajo', nombre: 'Tipo personalizado ñ', descripcion: null, estado: 'A' }] })
    const base = '/api/v1/clientes/42/direcciones'
    if (path === base && req.method() === 'POST' && modo === 'alta') {
      const body = req.postDataJSON(); writes.push({ method: 'POST', path, body })
      const nueva = { ...body, idDireccion: 4, calleDireccion: '****** NUEVA-4', referenciaUbicacion: '****** REF-4', sector: '****** SECTOR-4', estado: 'Activo' }
      lista.push(nueva); return route.fulfill({ status: 201, json: nueva })
    }
    if (path === base + '/2' && req.method() === 'PATCH') {
      const body = req.postDataJSON(); writes.push({ method: 'PATCH', path, body })
      if (modo === 'editar' && writes.length === 1) return route.fulfill({ status: 400, json: { codigo: 'EXTERNO_QA', detail: 'Activo' } })
      if (body.esPrincipal === true) lista = lista.map(d => ({ ...d, esPrincipal: d.idDireccion === 2 }))
      else lista = lista.map(d => d.idDireccion === 2 ? { ...d, sector: '****** NUEVO-SECTOR', calleDireccion: '****** NUEVA-B' } : d)
      return route.fulfill({ json: lista.find(d => d.idDireccion === 2) })
    }
    if (path === base + '/2' && req.method() === 'DELETE' && modo === 'baja') { writes.push({ method: 'DELETE', path }); lista = lista.map(d => d.idDireccion === 2 ? { ...d, estado: 'Eliminado' } : d); return route.fulfill({ status: 204 }) }
    if (req.method() !== 'GET') { blocked.push(req.method() + ' ' + path); return route.fulfill({ status: 405, json: { code: 'ESCRITURA_BLOQUEADA' } }) }
    if (path === base) return route.fulfill({ json: lista })
    if (path === '/api/v1/clientes/42') return route.fulfill({ json: { idCliente: 42, identificacion: '******4065', tipoDocumento: 'C', tipoCliente: 'Natural', nombres: 'Ana QA', apellidos: 'Prueba', razonSocial: null, estado: 'Activo', email: 'a***@example.invalid', telefonoCelular: '******4567', telefonoConvencional: null, nombreComercial: null, estadoCivil: 'Soltero', idActividadEconomica: null, fechaNacimiento: null, fechaNacimientoEnmascarada: '2000', fechaRegistro: '2026-11-06T10:00:00Z', direcciones: [], emailVerificado: false, idAgenciaRegistro: '001' } })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return { writes, blocked, documents }
}
const panel = (page: Page) => page.getByRole('tabpanel')
const tarjeta = (page: Page, calle: string) => panel(page).getByRole('listitem').filter({ hasText: calle })

test('una ficha abierta incorpora un tipo cuando cambia su vigencia', async ({ page }) => {
  await page.clock.install()
  await direcciones(page, 'alta')
  let vigente = false
  await page.route('**/api/v1/catalogos/tipos-direccion', route => route.fulfill({ json: [
    { codigo: 'Domicilio', nombre: 'Domicilio', estado: 'A' },
    { codigo: 'Temporal', nombre: 'Alojamiento temporal', estado: vigente ? 'A' : 'I' },
  ] }))
  await page.goto('/clientes-busqueda/42#ficha-direcciones')
  await panel(page).getByRole('button', { name: 'Agregar dirección', exact: true }).click()
  const selector = page.getByRole('dialog').locator('#gestion-direccion-tipo')
  await expect(selector).toHaveText('Domicilio')
  await selector.click()
  await expect(page.getByRole('option', { name: 'Alojamiento temporal' })).toHaveCount(0)
  await page.keyboard.press('Escape')

  vigente = true
  const consulta = page.waitForResponse(respuesta => respuesta.url().endsWith('/catalogos/tipos-direccion'))
  await page.clock.fastForward(60_001)
  await consulta
  await selector.click()
  await expect(page.getByRole('option', { name: 'Alojamiento temporal' })).toBeVisible()
})

test('edición conserva dirección, borrador y ubicación; envía solo campos modificados', async ({ page }, testInfo) => {
  const api = await direcciones(page, 'editar')
  await page.goto('/clientes-busqueda/42#ficha-direcciones')
  await tarjeta(page, calle2).getByRole('button', { name: /^Editar dirección/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('#gestion-direccion-calle')).toHaveValue('')
  await expect(dialog.locator('#gestion-direccion-calle')).toHaveAttribute('placeholder', new RegExp(calle2.replaceAll('*', '\\*')))
  await dialog.locator('#gestion-direccion-sector').fill('Sector propio ñ')
  await dialog.locator('#gestion-direccion-calle').fill('Av. Nueva Ñ 12')
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('heading', { name: 'Edit address', exact: true })).toBeVisible()
  await expect(dialog.locator('#gestion-direccion-sector')).toHaveValue('Sector propio ñ')
  await expect(dialog.locator('#gestion-direccion-calle')).toHaveValue('Av. Nueva Ñ 12')
  await expect(dialog.locator('#gestion-direccion-pais')).toHaveText('Ecuador')
  await expect(dialog.locator('#gestion-direccion-provincia')).toHaveText('Pichincha')
  await expect(dialog.locator('#gestion-direccion-ciudad')).toHaveText('Quito')
  await expect(dialog.locator('#gestion-direccion-tipo')).toHaveText('Tipo personalizado ñ')
  await switchLanguage(page, 'es')
  await dialog.getByRole('button', { name: 'Guardar dirección', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Activo')
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('alert')).toHaveText('Activo')
  await page.screenshot({ path: testInfo.outputPath('direccion-edicion-english.png'), fullPage: true })
  await dialog.getByRole('button', { name: 'Save address', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(panel(page).getByRole('status')).toHaveText('Address saved successfully.')
  await switchLanguage(page, 'es')
  await expect(panel(page).getByRole('status')).toHaveText('Dirección guardada correctamente.')
  expect(api.writes).toEqual([{ method: 'PATCH', path: '/api/v1/clientes/42/direcciones/2', body: { sector: 'Sector propio ñ', calleDireccion: 'Av. Nueva Ñ 12' } }, { method: 'PATCH', path: '/api/v1/clientes/42/direcciones/2', body: { sector: 'Sector propio ñ', calleDireccion: 'Av. Nueva Ñ 12' } }])
  expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

test('alta conserva tipo, ciudad, borrador y validación ES EN ES', async ({ page }) => {
  const api = await direcciones(page, 'alta')
  await page.goto('/clientes-busqueda/42#ficha-direcciones')
  await panel(page).getByRole('button', { name: 'Agregar dirección', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('#gestion-direccion-provincia').click()
  await page.getByRole('option', { name: 'Pichincha', exact: true }).click()
  await dialog.locator('#gestion-direccion-ciudad').click()
  await page.getByRole('option', { name: 'Quito', exact: true }).click()
  await dialog.getByRole('button', { name: 'Guardar dirección', exact: true }).click()
  await expect(dialog.locator('#gestion-direccion-calle-error')).toHaveText('Ingresa la calle y número')
  await switchLanguage(page, 'en')
  await expect(dialog.locator('#gestion-direccion-calle-error')).toHaveText('Enter the street and number')
  await expect(dialog.locator('#gestion-direccion-tipo')).toHaveText('Activo')
  await dialog.locator('#gestion-direccion-calle').fill('Calle nueva QA ñ')
  await dialog.locator('#gestion-direccion-referencia').fill('Referencia propia ñ')
  await dialog.locator('#gestion-direccion-sector').fill('Sector propio QA')
  await dialog.locator('#gestion-direccion-postal').fill('170101')
  await switchLanguage(page, 'es')
  await expect(dialog.locator('#gestion-direccion-calle')).toHaveValue('Calle nueva QA ñ')
  await expect(dialog.locator('#gestion-direccion-ciudad')).toHaveText('Quito')
  await expect(dialog.locator('#gestion-direccion-provincia')).toHaveText('Pichincha')
  await dialog.getByRole('button', { name: 'Guardar dirección', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(api.writes).toEqual([{ method: 'POST', path: '/api/v1/clientes/42/direcciones', body: { tipoDireccion: 'Domicilio', codigoPais: 'ECU', idCiudad: 17, sector: 'Sector propio QA', calleDireccion: 'Calle nueva QA ñ', referenciaUbicacion: 'Referencia propia ñ', codigoPostal: '170101', esPrincipal: false } }])
  expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

for (const modo of ['principal', 'baja'] as const) test(`confirmación ${modo} conserva dirección y restricciones al alternar`, async ({ page }) => {
  const api = await direcciones(page, modo)
  await page.goto('/clientes-busqueda/42#ficha-direcciones')
  await tarjeta(page, calle2).getByRole('button', { name: modo === 'principal' ? /^Hacer principal la dirección/ : /^Eliminar dirección/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText(calle2, { exact: true })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('heading', { name: modo === 'principal' ? 'Change primary address' : 'Remove address', exact: true })).toBeVisible()
  await expect(dialog.getByText(calle2, { exact: true })).toBeVisible()
  await switchLanguage(page, 'es')
  await dialog.getByRole('button', { name: modo === 'principal' ? 'Confirmar' : 'Eliminar dirección', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await switchLanguage(page, 'en')
  await expect(panel(page).getByRole('status')).toHaveText(modo === 'principal' ? 'Primary address updated successfully.' : 'Address removed from the active list.')
  if (modo === 'principal') {
    await expect(tarjeta(page, calle2).getByRole('button', { name: /^Remove address/ })).toHaveCount(0)
    expect(api.writes).toEqual([{ method: 'PATCH', path: '/api/v1/clientes/42/direcciones/2', body: { esPrincipal: true } }])
  } else {
    await expect(tarjeta(page, calle2)).toHaveCount(0)
    await panel(page).locator('details summary').click()
    await expect(tarjeta(page, calle2)).toBeVisible()
    expect(api.writes).toEqual([{ method: 'DELETE', path: '/api/v1/clientes/42/direcciones/2' }])
  }
  expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})

test('consulta conserva máscaras y etiquetas propias sin habilitar modificaciones', async ({ page }) => {
  const api = await direcciones(page, 'lectura')
  await page.goto('/clientes-busqueda/42#ficha-direcciones')
  await expect(tarjeta(page, calle1)).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(tarjeta(page, calle1)).toContainText('Activo')
  await expect(panel(page).getByRole('button', { name: /Add address|Edit address|Remove address|Make primary|Show full/ })).toHaveCount(0)
  await expect(tarjeta(page, calle2)).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(panel(page).getByRole('button', { name: /Agregar dirección|Editar dirección|Eliminar dirección|Hacer principal/ })).toHaveCount(0)
  await expect(page).toHaveURL(/clientes-busqueda\/42#ficha-direcciones$/)
  expect(api.writes).toEqual([]); expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1)
})
