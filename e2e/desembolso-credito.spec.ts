import { expect, test } from '@playwright/test'
import { simularSesionCredito } from './sesion-credito'

const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Agencia QA', estado: 'A', principal: true }
const supervisor = {
  idUsuario: 'user_supervisor_qa', nombre: 'Supervisor QA', email: 'supervisor@example.invalid',
  roles: ['SUPERVISOR'], permisos: ['cre-desembolsar'],
}
const solicitud = {
  idSolicitud: 7, numeroSolicitud: 'SOL-QA-7', idCliente: 5, nombreCliente: 'Cliente QA',
  producto: 'Crédito QA', montoAprobado: '2500.00', tasaNominalAnual: '0.12', plazoMeses: 12, idCuentaDestino: 9,
}
const comprobanteSIS = {
  idCredito: 1, idTransaccion: 2, comprobante: 'DES-QA-1',
  principal: '2500.00', solca: '12.50', neto: '2487.50',
}

test('abre la bandeja desde Desembolsos y confirma la operación con comprobante SIS', async ({ page }) => {
  let pagos = 0
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url())
    const ruta = url.pathname
    if (ruta === '/api/v1/creditos/solicitudes/desembolsos/pendientes') {
      expect(url.searchParams.get('pagina')).toBe('1')
      expect(url.searchParams.get('limite')).toBe('25')
      return route.fulfill({ json: pagos ? [] : [solicitud] })
    }
    if (ruta === '/api/v1/creditos/solicitudes/7/desembolso' && route.request().method() === 'GET') {
      return route.fulfill({ json: {
        ...solicitud, estadoSolicitud: pagos ? 'DESEMBOLSADA' : 'APROBADA',
        requisitos: [{ codigo: 'PAGARE_FIRMADO', estado: 'CUMPLIDO' }, { codigo: 'CONTRATO_FIRMADO', estado: 'CUMPLIDO' }],
        solca: '12.50', neto: '2487.50', bloqueos: [], puedeDesembolsar: !pagos, comprobante: pagos ? comprobanteSIS : null,
      } })
    }
    if (ruta === '/api/v1/creditos/solicitudes/7/desembolso' && route.request().method() === 'POST') {
      pagos += 1
      return route.fulfill({ status: 201, json: comprobanteSIS })
    }
    if (ruta === '/api/v1/creditos/solicitudes/7/desembolso/reverso' && route.request().method() === 'POST') {
      return route.fulfill({ status: 202, json: { idSolicitudAprobacion: 10 } })
    }
    return route.fulfill({ status: 404 })
  })
  await simularSesionCredito(page, supervisor, agencia)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Hola, Supervisor' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Solicitudes aprobadas pendientes de desembolso' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Desembolsos', exact: true }).click()
  await expect(page).toHaveURL(/\/creditos\/desembolsos$/)
  await page.getByRole('button', { name: /SOL-QA-7.*Cliente QA/ }).click()
  await expect(page.getByText('Pagaré firmado')).toBeVisible()
  await expect(page.getByText('USD 2487.50')).toBeVisible()
  await expect(page.getByText('Cuenta destino aprobada', { exact: true })).toBeVisible()
  await expect(page.getByText(/12\s*%/)).toBeVisible()
  await page.getByRole('button', { name: 'Desembolsar', exact: true }).click()
  expect(pagos).toBe(0)
  await page.getByLabel('Confirmo el desembolso', { exact: false }).check()
  await page.getByRole('button', { name: 'Desembolsar', exact: true }).click()
  const comprobante = page.getByRole('status').filter({ hasText: 'DES-QA-1' })
  await expect(comprobante).toContainText('USD 2487.50')
  await expect(comprobante).toContainText('USD 12.50')
  expect(pagos).toBe(1)
  await expect(page.getByRole('button', { name: 'Desembolsar', exact: true })).toHaveCount(0)
  await page.getByLabel('Confirmo que solicito el reverso', { exact: false }).check()
  await page.getByRole('button', { name: 'Solicitar reverso' }).click()
  await expect(page.getByText('Solicitud de aprobación 10')).toBeVisible()
})

test('muestra requisitos pendientes sin habilitar el desembolso y recupera el comprobante por identificador', async ({ page }) => {
  await page.route('**/api/v1/**', async route => {
    const ruta = new URL(route.request().url()).pathname
    if (ruta.endsWith('/desembolsos/pendientes')) return route.fulfill({ json: [solicitud] })
    if (ruta.endsWith('/7/desembolso')) {
      expect(route.request().method()).toBe('GET')
      return route.fulfill({ json: {
        ...solicitud, estadoSolicitud: 'APROBADA',
        requisitos: [{ codigo: 'GARANTIA_CONSTITUIDA', estado: 'PENDIENTE_VALIDACION' }],
        solca: null, neto: null, bloqueos: ['GARANTIA_CONSTITUIDA'], puedeDesembolsar: false, comprobante: null,
      } })
    }
    if (ruta.endsWith('/8/desembolso')) {
      expect(route.request().method()).toBe('GET')
      return route.fulfill({ json: {
        ...solicitud, idSolicitud: 8, numeroSolicitud: 'SOL-QA-8', estadoSolicitud: 'DESEMBOLSADA',
        requisitos: [], solca: '12.50', neto: '2487.50', bloqueos: [], puedeDesembolsar: false, comprobante: comprobanteSIS,
      } })
    }
    return route.fulfill({ status: 404 })
  })
  await simularSesionCredito(page, supervisor, agencia)
  await page.goto('/creditos/desembolsos')
  await page.getByRole('button', { name: /SOL-QA-7/ }).click()
  await expect(page.getByText('Pendiente de validación')).toBeVisible()
  await expect(page.getByText('Esta solicitud no está lista para desembolsar')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Desembolsar', exact: true })).toHaveCount(0)
  await page.getByLabel('Identificador de la solicitud').fill('8')
  await page.getByRole('button', { name: 'Consultar solicitud' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'DES-QA-1' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Solicitar reverso' })).toBeVisible()
})

test('PAR-006: en una oficina que no permite desembolsos se rechaza con el motivo', async ({ page }) => {
  const motivo = 'La oficina AGENCIA-NORTE (Ventanilla) no tiene permitida la transacción Desembolso_Credito.'
  await page.route('**/api/v1/**', async route => {
    const ruta = new URL(route.request().url()).pathname
    if (ruta.endsWith('/desembolsos/pendientes')) return route.fulfill({ json: [solicitud] })
    if (ruta.endsWith('/7/desembolso') && route.request().method() === 'GET') {
      return route.fulfill({ json: { ...solicitud, estadoSolicitud: 'APROBADA', requisitos: [], solca: '12.50', neto: '2487.50', bloqueos: [], puedeDesembolsar: true, comprobante: null } })
    }
    if (ruta.endsWith('/7/desembolso')) {
      return route.fulfill({ status: 409, json: { codigo: 'ACTIVIDAD_NO_PERMITIDA_EN_OFICINA', detail: motivo } })
    }
    return route.fulfill({ status: 404 })
  })
  await simularSesionCredito(page, supervisor, agencia)
  await page.goto('/creditos/desembolsos')
  await page.getByRole('button', { name: /SOL-QA-7/ }).click()
  await page.getByLabel('Confirmo el desembolso', { exact: false }).check()
  await page.getByRole('button', { name: 'Desembolsar', exact: true }).click()
  await expect(page.getByRole('alert').filter({ hasText: motivo })).toBeVisible()
})
