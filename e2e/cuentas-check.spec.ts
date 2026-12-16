import { expect, test } from '@playwright/test'
import { createHash } from 'node:crypto'

test('busca cuentas y autorizados sin enviar números o cédulas en URLs', async ({ page }) => {
  const numeroCuenta = '1000000501'
  const cedula = '1724016660'
  const cuenta = {
    idCuenta: 501, idCliente: 8, idProducto: 1, idAgencia: '001',
    numeroCuenta, tipoCuenta: 'Ahorro', estado: 'PendienteDeposito',
  }
  const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
  const autorizado = { idCuentaAutorizado: 1, idClienteAutorizado: 32, nombreAutorizado: 'Persona QA', rol: 'Firmante', fechaInicio: '2026-11-30', fechaFin: null, vigente: true }
  let agregado = false
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const recurso = url.pathname.replace('/api/v1', '')
    expect(url.search).not.toContain(numeroCuenta)
    expect(url.search).not.toContain(cedula)
    switch (recurso) {
      case '/auth/me':
        return route.fulfill({ json: { idUsuario: 'user_fixture_cuentas', nombre: 'Persona QA', email: 'persona@example.invalid', roles: ['ADMIN'], permisos: [], idOrganizacion: null, idAgencia: '001' } })
      case '/auth/agencias':
        return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: true, accesoTodasAgencias: true } })
      case '/catalogos/agencias':
        return route.fulfill({ json: [agencia] })
      case '/cuentas':
        return route.fulfill({ status: 400, json: { code: 'RUTA_NO_ESPERADA' } })
      case '/cuentas/busqueda':
        expect(request.method()).toBe('POST')
        return route.fulfill({ json: request.postDataJSON().numeroCuenta === numeroCuenta ? { items: [cuenta], total: 1 } : { items: [], total: 0 } })
      case '/cuentas/501':
        return route.fulfill({ json: cuenta })
      case '/cuentas/501/saldo':
        return route.fulfill({ json: { idCuenta: 501, saldo: 0, saldoRetenido: 0, saldoDisponible: 0, fechaConsulta: '2026-11-30T12:00:00Z' } })
      case '/clientes/busqueda':
        expect(request.method()).toBe('POST')
        expect(request.postDataJSON()).toEqual({ identificacion: cedula, pageSize: 1 })
        return route.fulfill({ json: { items: [{ idCliente: 32 }], total: 1 } })
      case '/cuentas/501/autorizados':
        if (request.method() === 'POST') {
          expect(request.postDataJSON()).toEqual({ idClienteAutorizado: 32, rol: 'Firmante' })
          agregado = true
          return route.fulfill({ json: autorizado })
        }
        return route.fulfill({ json: agregado ? [autorizado] : [] })
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })

  await page.goto('/cuentas')
  await page.getByLabel('Número de cuenta').fill(numeroCuenta)
  await page.getByRole('link', { name: numeroCuenta }).click()
  await page.getByRole('tab', { name: 'Autorizados' }).click()
  await page.getByLabel('Cédula del autorizado').fill(cedula)
  await page.getByRole('button', { name: 'Buscar cliente' }).click()
  await page.getByRole('button', { name: 'Agregar autorizado' }).click()
  await expect(page.getByRole('region', { name: 'Autorizados de la cuenta' }).getByText('Persona QA', { exact: false })).toBeVisible()
})

test('muestra los impedimentos del cierre, tramita una lista apta y descarga el certificado', async ({ page }) => {
  const idCuenta = 501
  const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
  let apta = false
  let solicitud = false
  let cerrada = false
  await page.route('**/api/v1/**', async route => {
    const request = route.request()
    switch (new URL(request.url()).pathname.replace('/api/v1', '')) {
      case '/auth/me':
        return route.fulfill({ json: { idUsuario: 'user_fixture_cierre', nombre: 'Persona QA', email: 'cierre@example.invalid', roles: ['ADMIN'], permisos: [], idOrganizacion: null, idAgencia: '001' } })
      case '/auth/agencias':
        return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: true, accesoTodasAgencias: true } })
      case '/catalogos/agencias':
        return route.fulfill({ json: [agencia] })
      case '/cuentas/501':
        return route.fulfill({ json: { idCuenta, idCliente: 8, idProducto: 1, idAgencia: '001', numeroCuenta: '1000000501', tipoCuenta: 'Ahorro', estado: cerrada ? 'CERRADA' : 'ACTIVA' } })
      case '/cuentas/501/saldo':
        return route.fulfill({ json: { idCuenta, saldo: 0, saldoRetenido: 0, saldoDisponible: 0, fechaConsulta: '2026-11-30T12:00:00Z' } })
      case '/cuentas/501/cierre':
        if (request.method() === 'POST') {
          expect(apta && !solicitud).toBe(true)
          expect(request.postDataJSON()).toEqual({ motivo: 'Petición del titular' })
          solicitud = true
          return route.fulfill({ status: 202, json: { idSolicitud: 12, estado: 'Pendiente', requiereAprobacion: true } })
        }
        return route.fulfill({ json: { idCuenta, puedeCerrar: apta && !solicitud, verificaciones: [
          { codigo: 'sinTarjetasVivas', resultado: apta ? 'Cumple' : 'Impide', detalle: apta ? 'Sin tarjetas activas.' : 'Hay tarjetas activas o pendientes.' },
          { codigo: 'sinInteresDevengadoImpago', resultado: apta ? 'Cumple' : 'NoVerificable', detalle: apta ? 'Sin interés pendiente.' : 'No se pudo verificar el interés pendiente.' },
          { codigo: 'sinSolicitudesPendientes', resultado: solicitud ? 'Impide' : 'Cumple', detalle: solicitud ? 'Hay una solicitud pendiente.' : 'Sin solicitudes pendientes.' },
        ] } })
      case '/cuentas/501/certificado-cierre':
        expect(cerrada).toBe(true)
        return route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.5' })
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })

  await page.goto('/cuentas/501')
  await page.getByRole('tab', { name: 'Cierre', exact: true }).click()
  await expect(page.getByText('Hay tarjetas activas o pendientes.')).toBeVisible()
  await expect(page.getByText('Por verificar', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Solicitar cierre' })).toHaveCount(0)
  apta = true
  await page.getByRole('button', { name: 'Actualizar requisitos' }).click()
  await page.getByLabel('Motivo de cierre').fill(' Petición del titular ')
  await page.getByRole('button', { name: 'Solicitar cierre' }).click()
  await expect(page.getByRole('link', { name: '#12' })).toHaveAttribute('href', '/aprobaciones/12')
  await expect(page.getByRole('button', { name: 'Solicitar cierre' })).toHaveCount(0)

  cerrada = true
  await page.reload()
  await page.getByRole('tab', { name: 'Cierre', exact: true }).click()
  const descarga = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Descargar certificado de cierre' }).click()
  expect((await descarga).suggestedFilename()).toBe('certificado-cierre-501.pdf')
})

test.describe('E7-16 · pago por orden judicial desde las retenciones', () => {
  const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
  const cuenta = { idCuenta: 501, idCliente: 8, idProducto: 1, idAgencia: '001', numeroCuenta: '1000000501', tipoCuenta: 'Ahorro', estado: 'ACTIVA' }
  const destino = { idCuenta: 777, idCliente: 9, idProducto: 1, idAgencia: '001', numeroCuenta: '1000000777', tipoCuenta: 'Ahorro', estado: 'ACTIVA', nombreTitular: 'Beneficiaria QA' }
  const retencion = (idRetencion: number, tipoRetencion: string) => ({
    idRetencion, tipoRetencion, monto: '250.00', motivo: 'Embargo', documentoReferencia: 'OJ-2026-15', origen: 'Manual',
    montoSolicitado: '300.00', montoPagado: '25.00', remanente: '225.00', pendienteOrden: '275.00',
    fechaInicio: '2026-12-01', fechaFin: null, estado: 'Activa', motivoLiberacion: null,
  })
  const documento = 'PDF ficticio de prueba judicial'
  const evidenciaSha256 = createHash('sha256').update(documento).digest('hex')
  const archivo = {
    nombreOriginal: 'instruccion.pdf', tipoContenido: 'application/pdf', tamanoBytes: 31,
    estadoAnalisis: 'Limpio', version: 1, reemplazado: false, idArchivoAnterior: null,
    fechaSubida: '2026-12-15T12:00:00Z',
  }

  async function escenario(page: import('@playwright/test').Page, permisos: string[], respuestas: { status: number; json: unknown }[]) {
    const cuerpos: unknown[] = []
    await page.route('**/api/v1/**', async route => {
      const request = route.request()
      switch (new URL(request.url()).pathname.replace('/api/v1', '')) {
        case '/auth/me':
          return route.fulfill({ json: { idUsuario: 'user_fixture_pago_judicial', nombre: 'Persona QA', email: 'pago@example.invalid', roles: ['CUMPLIMIENTO'], permisos: [...permisos, 'cli-archivo-ver'], idOrganizacion: null, idAgencia: '001' } })
        case '/auth/agencias':
          return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false } })
        case '/catalogos/agencias':
          return route.fulfill({ json: [agencia] })
        case '/cuentas/501':
          return route.fulfill({ json: cuenta })
        case '/cuentas/501/saldo':
          return route.fulfill({ json: { idCuenta: 501, saldo: 900, saldoRetenido: 250, saldoDisponible: 650, fechaConsulta: '2026-12-15T12:00:00Z' } })
        case '/cuentas/501/retenciones':
          return route.fulfill({ json: [retencion(7, 'OrdenJudicial'), retencion(8, 'Administrativa')] })
        case '/clientes/8/archivos':
          return route.fulfill({ json: { clases: [], maxBytes: 1000, archivos: [
            { ...archivo, idArchivo: 5, claseDocumento: 'ORDEN_PAGO_JUDICIAL' },
            { ...archivo, idArchivo: 6, claseDocumento: 'LEVANTAMIENTO_JUDICIAL', nombreOriginal: 'levantamiento.pdf' },
          ] } })
        case '/clientes/8/archivos/5/contenido':
        case '/clientes/8/archivos/6/contenido':
          return route.fulfill({ contentType: 'application/pdf', headers: { 'content-disposition': 'attachment; filename="judicial.pdf"' }, body: documento })
        case '/cuentas/busqueda':
          expect(request.postDataJSON()).toMatchObject({ numeroCuenta: destino.numeroCuenta })
          return route.fulfill({ json: { items: [destino], total: 1 } })
        case '/cuentas/501/retenciones/7/ejecucion':
          expect(request.method()).toBe('POST')
          cuerpos.push(request.postDataJSON())
          return route.fulfill(respuestas.shift() ?? { status: 500, json: { code: 'SIN_RESPUESTA' } })
        case '/cuentas/501/retenciones/7/liberacion':
          cuerpos.push(request.postDataJSON())
          return route.fulfill({ status: 202, json: { idSolicitud: 92, estado: 'Pendiente', requiereAprobacion: true } })
        default:
          return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
      }
    })
    await page.goto('/cuentas/501')
    await page.getByRole('tab', { name: 'Retenciones' }).click()
    return cuerpos
  }

  test('verifica el destino, explica el rechazo de la referencia y envía la solicitud a aprobación', async ({ page }) => {
    const cuerpos = await escenario(page, ['cta-retencion', 'ret-ejecutar'], [
      { status: 422, json: { code: 'REFERENCIA_JUDICIAL_INVALIDA', detail: 'La referencia no coincide con la orden.' } },
      { status: 202, json: { idSolicitud: 91, estado: 'Pendiente', requiereAprobacion: true } },
    ])
    await expect(page.getByRole('button', { name: 'Solicitar pago judicial' })).toHaveCount(1)
    await expect(page.getByText(/Orden original:.*300,00/)).toBeVisible()
    await page.getByRole('button', { name: 'Solicitar pago judicial' }).click()
    await page.getByLabel('Cuenta de destino').fill(destino.numeroCuenta)
    await page.getByLabel('Referencia de la orden judicial').fill('OJ-OTRA')
    await page.getByRole('button', { name: 'Verificar cuenta de destino' }).click()
    await expect(page.getByText('Destino: 1000000777 · Beneficiaria QA')).toBeVisible()
    await page.getByLabel('Monto del abono (USD)').fill('40.25')
    await page.getByLabel('ID del beneficiario indicado en la orden').fill('9')
    await page.getByLabel('Instrucción de pago judicial').selectOption('5')
    await page.getByRole('button', { name: 'Enviar a aprobación' }).click()
    await expect(page.getByText('La referencia no coincide con el documento de la orden judicial.')).toBeVisible()
    await page.getByLabel('Referencia de la orden judicial').fill('OJ-2026-15')
    await page.getByRole('button', { name: 'Enviar a aprobación' }).click()
    await expect(page.getByText('Solicitud #91 enviada a aprobación.')).toBeVisible()
    expect(cuerpos).toEqual([
      { medio: 'Interna', idCuentaDestino: 777, referenciaJudicial: 'OJ-OTRA', monto: '40.25', idClienteBeneficiario: 9, evidenciaSha256 },
      { medio: 'Interna', idCuentaDestino: 777, referenciaJudicial: 'OJ-2026-15', monto: '40.25', idClienteBeneficiario: 9, evidenciaSha256 },
    ])
  })

  test('avisa que la función no está habilitada mientras el backend responda 503', async ({ page }) => {
    await escenario(page, ['cta-retencion', 'ret-ejecutar'], [
      { status: 503, json: { code: 'PAGO_JUDICIAL_NO_CONFIGURADO', detail: 'Falta configurar el pago judicial.' } },
    ])
    await page.getByRole('button', { name: 'Solicitar pago judicial' }).click()
    await page.getByLabel('Cuenta de destino').fill(destino.numeroCuenta)
    await page.getByLabel('Referencia de la orden judicial').fill('OJ-2026-15')
    await page.getByRole('button', { name: 'Verificar cuenta de destino' }).click()
    await page.getByLabel('Monto del abono (USD)').fill('10')
    await page.getByLabel('ID del beneficiario indicado en la orden').fill('9')
    await page.getByLabel('Instrucción de pago judicial').selectOption('5')
    await page.getByRole('button', { name: 'Enviar a aprobación' }).click()
    await expect(page.getByText(/todavía no está habilitado en la institución/)).toBeVisible()
  })

  test('sin ret-ejecutar no se ofrece el pago', async ({ page }) => {
    await escenario(page, ['cta-retencion'], [])
    await expect(page.getByRole('button', { name: 'Solicitar liberación' })).toHaveCount(2)
    await expect(page.getByRole('button', { name: 'Solicitar pago judicial' })).toHaveCount(0)
  })

  test('rechaza un abono superior al remanente y orienta a consultar si el envío queda incierto', async ({ page }) => {
    const cuerpos = await escenario(page, ['cta-retencion', 'ret-ejecutar'], [
      { status: 500, json: { code: 'SIN_RESPUESTA' } },
    ])
    await page.getByRole('button', { name: 'Solicitar pago judicial' }).click()
    await page.getByLabel('Cuenta de destino').fill(destino.numeroCuenta)
    await page.getByLabel('Referencia de la orden judicial').fill('OJ-2026-15')
    await page.getByRole('button', { name: 'Verificar cuenta de destino' }).click()
    await page.getByLabel('Monto del abono (USD)').fill('225.01')
    await page.getByLabel('ID del beneficiario indicado en la orden').fill('9')
    await page.getByLabel('Instrucción de pago judicial').selectOption('5')
    const enviar = page.getByRole('button', { name: 'Enviar a aprobación' })
    await enviar.click()
    await expect(page.getByText('El abono supera el remanente retenido.')).toBeVisible()
    expect(cuerpos).toHaveLength(0)
    await page.getByLabel('Monto del abono (USD)').fill('225')
    await enviar.click()
    await expect(page.getByRole('link', { name: 'Consultar solicitudes antes de reintentar' })).toHaveAttribute('href', '/aprobaciones')
    await expect(enviar).toBeDisabled()
    expect(cuerpos).toHaveLength(1)
  })

  test('el levantamiento judicial exige y envía la huella de su clase documental', async ({ page }) => {
    const cuerpos = await escenario(page, ['cta-retencion'], [])
    await page.getByRole('article').filter({ hasText: 'Orden judicial' }).getByRole('button', { name: 'Solicitar liberación' }).click()
    await page.getByLabel('Motivo').fill('Orden de levantamiento verificada')
    const enviar = page.getByRole('button', { name: 'Enviar a aprobación' })
    await expect(enviar).toBeDisabled()
    await page.getByLabel('Levantamiento judicial').selectOption('6')
    await enviar.click()
    await expect(page.getByText('Solicitud #92 enviada a aprobación.')).toBeVisible()
    expect(cuerpos).toEqual([{ motivo: 'Orden de levantamiento verificada', evidenciaSha256 }])
  })
})
