import { expect, test } from '@playwright/test'
import { simularSesionCredito } from './sesion-credito'

const agencia = { idAgencia: '002', codigo: 'QA', nombre: 'Agencia QA', estado: 'A', principal: true }
const supervisor = { idUsuario: 'supervisor-qa', nombre: 'Supervisor QA', email: 'sup@example.invalid', roles: ['SUPERVISOR'], permisos: ['cre-documento:validar'] }

test('la solicitud aprobada permite descargar un PDF generado al momento y avisa que debe guardarse', async ({ page }) => {
  const raiz = '/api/v1/creditos/solicitudes'
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === raiz) return route.fulfill({ json: [
      { idSolicitud: 24, numeroSolicitud: 'QA-0024', estado: 'REVISION_MANUAL', cuotaReferencial: '10' },
      { idSolicitud: 25, numeroSolicitud: 'QA-0025', estado: 'APROBADA', cuotaReferencial: '10' },
    ] })
    if (path === raiz + '/25/planes') return route.fulfill({ json: [
      { versionPlan: 2, fechaPlan: '2026-12-16', modoDescarga: 'GENERADO' },
      { versionPlan: 1, fechaPlan: '2026-12-01', modoDescarga: 'NO_DISPONIBLE' },
    ] })
    if (path === raiz + '/25/planes/2') return route.fulfill({
      contentType: 'application/pdf',
      headers: { 'Content-Disposition': 'attachment; filename="plan-25-v2.pdf"' },
      body: '%PDF-1.4\n%%EOF',
    })
    if (path.endsWith('/historial')) return route.fulfill({ json: [] })
    return route.fulfill({ status: 404 })
  })
  await simularSesionCredito(page, { ...supervisor, roles: ['ASESOR'], permisos: [] }, agencia)
  await page.goto('/creditos/solicitudes/1')
  await page.getByRole('button', { name: /QA-0024/ }).click()
  await expect(page.getByRole('heading', { name: 'Plan de amortización' })).toHaveCount(0)
  await page.getByRole('button', { name: /QA-0025/ }).click()
  await expect(page.getByText('Descarga y guarda una copia del PDF.', { exact: false })).toBeVisible()
  await expect(page.getByText('Versión 1 (PDF no disponible)')).toBeVisible()
  const descarga = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Generar y descargar versión 2' }).click()
  expect((await descarga).suggestedFilename()).toBe('plan-25-v2.pdf')
})

test('el asesor genera y descarga ambos borradores de la versión aprobada', async ({ page }) => {
  const raiz = '/api/v1/creditos/solicitudes'
  const solicitudes: string[] = []
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/v1/clientes/1') return route.fulfill({ json: {
      idCliente: 1, identificacion: '******0001', tipoCliente: 'Natural', nombres: 'Cliente',
      apellidos: 'QA', estado: 'Activo', tipoDocumento: 'C', email: 'qa@example.invalid',
      telefonoCelular: '******0001', nombreComercial: null, estadoCivil: null, idActividadEconomica: null,
      fechaNacimiento: '1990-01-01', fechaRegistro: '2026-01-01', direcciones: [], idAgenciaRegistro: '002',
    } })
    if (path === raiz) return route.fulfill({ json: [{ idSolicitud: 25, numeroSolicitud: 'QA-0025', estado: 'APROBADA', cuotaReferencial: '10' }] })
    if (path === raiz + '/25/planes') return route.fulfill({ json: [{ versionPlan: 3, fechaPlan: '2026-12-01', tamano: 100 }] })
    if (path.startsWith(raiz + '/25/planes/3/instrumentos-demo/')) {
      const tipo = path.split('/').at(-1)
      solicitudes.push(route.request().method() + ' ' + tipo)
      if (route.request().method() === 'POST') return route.fulfill({ json: { tipo, versionPlan: 3, versionPlantilla: 'QA-1', sha256: 'a'.repeat(64) } })
      return route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.4\n%%EOF' })
    }
    if ([raiz + '/25/historial', raiz + '/25/firmas', raiz + '/25/requisitos-desembolso'].includes(path)) return route.fulfill({ json: [] })
    return route.fulfill({ status: 404 })
  })
  await simularSesionCredito(page, { ...supervisor, roles: ['ASESOR'], permisos: ['cre-documento'] }, agencia)
  await page.goto('/creditos/solicitudes/1')
  await page.getByRole('button', { name: /QA-0025/ }).click()
  for (const nombre of ['pagaré', 'contrato']) {
    await page.getByRole('button', { name: 'Generar borrador de ' + nombre }).click()
    const descarga = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Descargar borrador de ' + nombre }).click()
    const archivo = await descarga
    expect(await archivo.failure()).toBeNull()
    expect(archivo.suggestedFilename()).toBe(nombre === 'pagaré' ? 'borrador-qa-pagare.pdf' : 'borrador-qa-contrato.pdf')
  }
  expect(solicitudes).toEqual(['POST PAGARE', 'GET PAGARE', 'POST CONTRATO', 'GET CONTRATO'])
})

test('valida la referencia en la versión indicada y diferencia una denegación', async ({ page }) => {
  await page.route('**/api/v1/**', route => route.fulfill({ json: [] }))
  await simularSesionCredito(page, supervisor, agencia)
  const referencia = 'ec24a455-f46a-4bff-8d69-013aa5188b29'
  const destino = '**/api/v1/creditos/solicitudes/25/planes/3/evidencias-desembolso/SEGURO_ACEPTADO/validacion'
  let intentos = 0
  await page.route(destino, route => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({ referencia })
    return ++intentos === 1
      ? route.fulfill({ status: 409, json: { detail: 'La evidencia no se puede validar.' } })
      : route.fulfill({ status: 204 })
  })
  await page.goto('/creditos/evidencias')
  await page.getByLabel('Número interno de solicitud').fill('25')
  await page.getByLabel('Versión del plan', { exact: true }).fill('3')
  await page.getByLabel('Tipo de evidencia').selectOption('SEGURO_ACEPTADO')
  await page.getByLabel('Referencia UUID del respaldo').fill(referencia)
  await page.getByLabel('Verifiqué el respaldo', { exact: false }).check()
  const enviar = page.getByRole('button', { name: 'Validar evidencia', exact: true })
  await enviar.click()
  await expect(page.getByRole('alert').filter({ hasText: 'La evidencia no se puede validar.' })).toBeVisible()
  await enviar.click()
  await expect(page.getByText('Evidencia validada.', { exact: true })).toBeVisible()
  await expect(enviar).toBeDisabled()
})

for (const [caso, sesion] of [
  ['supervisor sin permiso', { ...supervisor, permisos: [] }],
  ['asesor con permiso', { ...supervisor, roles: ['ASESOR'] }],
] as const) {
  test('protege la URL directa para ' + caso, async ({ page }) => {
    await page.route('**/api/v1/**', route => route.fulfill({ json: [] }))
    await simularSesionCredito(page, { ...sesion, roles: [...sesion.roles], permisos: [...sesion.permisos] }, agencia)
    await page.goto('/creditos/evidencias')
    await expect(page).not.toHaveURL(/\/creditos\/evidencias$/)
    await expect(page.getByLabel('Referencia UUID del respaldo')).toHaveCount(0)
  })
}
