import { expect, test, type Page } from '@playwright/test'

import { buscarCuenta, comprobante, cuentaQa, respuestaVentanilla } from './ventanilla-simulada'

const documento = {
  tipo: 'CERTIFICADO_APORTACION', nombre: 'Certificado de aportación', entidad: 'Cooperativa QA', fecha: '2026-12-29',
  estado: 'VIGENTE', valido: true,
  campos: [
    { codigo: 'numero', etiqueta: 'Número', valor: 'CA-00000001' },
    { codigo: 'monto', etiqueta: 'Valor del aporte', valor: 'USD 20.00' },
    { codigo: 'identificacion', etiqueta: 'Identificación del titular', valor: '******0008' },
  ],
}

/** Sin sesión: /auth/me responde 401, como a quien recibe el documento */
async function abrir(page: Page, status: number, json: unknown) {
  const cuerpos: unknown[] = []
  await page.route('**/api/v1/**', (route) => {
    if (!route.request().url().endsWith('/verificacion/documentos')) return route.fulfill({ status: 401, json: { code: 'NO_AUTENTICADO' } })
    cuerpos.push(route.request().postDataJSON())
    return route.fulfill({ status, json })
  })
  await page.goto('/verificar')
  await page.getByLabel('Código de verificación').fill(' ABCD 1234 ')
  await page.getByRole('button', { name: 'Verificar', exact: true }).click()
  return cuerpos
}

test('sin sesión, un código válido muestra los datos del certificado y no pasa por la dirección', async ({ page }) => {
  const cuerpos = await abrir(page, 200, documento)
  await expect(page.getByText('El documento es auténtico y está vigente.')).toBeVisible()
  for (const texto of ['Cooperativa QA', '29 de diciembre de 2026', 'CA-00000001', 'USD 20.00', '******0008']) {
    await expect(page.getByText(texto)).toBeVisible()
  }
  expect(cuerpos).toEqual([{ codigo: 'ABCD 1234' }])
  expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe('/verificar')
  await page.screenshot({ path: 'test-results/enquo/verificar.png', fullPage: true, animations: 'disabled' })
  // Al escribir otro código desaparece el resultado anterior
  await page.getByLabel('Código de verificación').fill('OTRO')
  await expect(page.getByText('CA-00000001')).toHaveCount(0)
})

test('un certificado anulado es auténtico, pero no vale', async ({ page }) => {
  await abrir(page, 200, { ...documento, estado: 'ANULADO', valido: false })
  await expect(page.getByText('El documento es auténtico, pero ya no tiene validez.')).toBeVisible()
  await expect(page.getByText('Anulado')).toBeVisible()
})

for (const [status, code, texto] of [
  [404, 'CODIGO_NO_VALIDO', /El código no es válido/],
  [429, 'LIMITE', /demasiadas consultas/],
  [503, 'VERIFICACION_NO_DISPONIBLE', /No se pudo verificar el documento/],
] as const) {
  test(`explica el rechazo ${status}`, async ({ page }) => {
    await abrir(page, status, { code })
    await expect(page.getByText(texto)).toBeVisible()
    await expect(page.getByText('Emitido por')).toHaveCount(0)
  })
}

test('el cajero registra el aporte con su motivo y entrega el certificado', async ({ page, context }) => {
  const cuenta = { ...cuentaQa, estado: 'PendienteDeposito', tipoCuenta: 'CERTIFICADO_APORTACION', codigoTipoProducto: 'CERTIFICADO_APORTACION' }
  const envios: Record<string, unknown>[] = []
  const prevalidados: Record<string, unknown>[] = []
  let copias = 0
  await page.route('**/api/v1/**', (route) => {
    const recurso = new URL(route.request().url()).pathname.replace('/api/v1', '')
    const comun = respuestaVentanilla(recurso)
    if (comun) return route.fulfill({ json: comun })
    switch (recurso) {
      case '/caja/jornadas/55/dotaciones':
        return route.fulfill({ json: [{ idDotacionCaja: 1, idJornadaCaja: 55, tipoDotacion: 'INICIAL' }] })
      case '/cuentas/busqueda':
        return route.fulfill({ json: { items: [cuenta], total: 1 } })
      case '/cuentas/501':
        return route.fulfill({ json: cuenta })
      case '/cuentas/501/autorizados':
        return route.fulfill({ json: [] })
      case '/caja/cuentas/501/certificados':
        return route.fulfill({ json: {
          estado: 'PendienteDeposito', minimoPrimerAporte: 20, montoAdicionalPermitido: 80, redencionPorPagar: null,
          motivo: { codigo: 'NS', nombre: 'Nombre oficial' },
        } })
      case '/caja/jornadas/55/operaciones/prevalidacion': {
        const datos = route.request().postDataJSON()
        prevalidados.push(datos)
        return route.fulfill({ json: { tipo: 'Aporte_Certificado', monto: datos.monto, comision: 0, total: datos.monto, requiereAutorizacion: false, activaCuenta: true } })
      }
      case '/caja/jornadas/55/aportes':
        envios.push(route.request().postDataJSON())
        return route.fulfill({ status: 201, json: { ...comprobante, certificado: { idCertificado: 3, numero: 'CA-00000003' } } })
      case '/cuentas/501/certificados-aportacion/3/copias':
        copias += route.request().method() === 'POST' ? 1 : 0
        return route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.4' })
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })
  await buscarCuenta(page, 'aporte')
  await expect(page.getByText('Cliente nuevo')).toBeVisible()
  await page.getByLabel('Monto del aporte').fill('20')
  await page.locator('#cantidad-d2').fill('2')
  await page.getByRole('button', { name: 'Revisar aporte' }).click()
  await expect(page.getByRole('region', { name: 'Confirmar aporte' }).getByText('Cliente nuevo')).toBeVisible()
  await page.getByRole('button', { name: 'Confirmar aporte' }).click()
  await expect(page.getByText('CA-00000003')).toBeVisible()
  await page.screenshot({ path: 'test-results/enquo/aporte-certificado.png', fullPage: true, animations: 'disabled' })
  const pestana = context.waitForEvent('page')
  await page.getByRole('button', { name: 'Imprimir certificado CA-00000003' }).click()
  await pestana
  await expect.poll(() => copias).toBe(1)
  expect(envios).toHaveLength(1)
  expect(envios[0]).toMatchObject({ idCuenta: 501, monto: 20, motivo: 'NS' })
  // La prevalidación no lo conoce
  expect(prevalidados[0]).not.toHaveProperty('motivo')
})
