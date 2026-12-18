import { expect, test } from '@playwright/test'
import { simularSesionCredito } from './sesion-credito'

for (const modalidad of ['ReducirCuota', 'ReducirPlazo'] as const) {
  test(`compara y confirma abono ${modalidad}`, async ({ page }) => {
    const huellaPlan = 'a'.repeat(64)
    const cuota = { numero: 1, vencimiento: '2027-01-09', capital: '100.00', interes: '1.00', valor: '101.00' }
    await page.route('**/api/v1/**', async route => {
      const url = new URL(route.request().url())
      if (url.pathname.endsWith('/pagos/abono/previsualizacion')) {
        expect(url.searchParams.get('modalidad')).toBe(modalidad)
        return route.fulfill({ json: {
          huellaPlan, versionAnterior: 2, fechaCorte: '2026-12-09',
          anterior: [cuota], nuevo: [{ ...cuota, capital: '80.00', valor: '81.00' }],
        } })
      }
      if (url.pathname.endsWith('/pagos') && route.request().method() === 'POST') {
        expect(route.request().postDataJSON()).toEqual({
          idCuentaOrigen: 9, monto: '20.00', tipo: 'AbonoCapital', modalidad, huellaPlan,
        })
        expect(route.request().headers()['idempotency-key']).toMatch(/^[a-f0-9]{24}$/)
        return route.fulfill({ status: 201, json: {
          idCredito: 7, idTransaccion: 21, versionPlan: 3, numeroComprobante: 'ABO-QA',
          estado: 'Completada', monto: '20.00', repetida: false, aplicaciones: [], creditoCancelado: false,
        } })
      }
      if (url.pathname.endsWith('/pagos/abonos')) return route.fulfill({ json: [{
        idTransaccion: 21, fecha: '2026-12-09', monto: '20.00', modalidad,
        motivo: 'Abono a capital', versionPlan: 3, reversadoDesde: null,
      }] })
      if (url.pathname.endsWith('/pagos/abonos/3/plan')) {
        return route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.4\n' })
      }
      return route.fulfill({ status: 404 })
    })
    await simularSesionCredito(page, {
      idUsuario: 'user_cajero_qa', nombre: 'Cajero QA', email: 'cajero@example.invalid',
      roles: ['CAJERO'], permisos: ['cre-pago'],
    }, { idAgencia: '001', codigo: 'QA', nombre: 'Agencia QA', estado: 'A', principal: true })
    await page.goto('/creditos/cobros')
    await page.getByLabel(/^Identificador de cr/).fill('7')
    await page.getByLabel(/^Cuenta de d/).fill('9')
    await page.getByLabel('Monto USD').fill('20.00')
    await page.getByLabel('Modalidad de abono a capital').selectOption(modalidad)
    await page.getByRole('button', { name: 'Comparar planes del abono' }).click()
    await expect(page.getByRole('table', { name: 'Plan vigente v2' })).toContainText('101.00')
    await expect(page.getByRole('table', { name: 'Plan propuesto' })).toContainText('81.00')
    await page.getByRole('button', { name: 'Confirmar abono a capital' }).click()
    await expect(page.getByRole('status')).toContainText('ABO-QA')
    await expect(page.getByRole('status')).toContainText('Versión del plan')
    await page.getByRole('button', { name: 'Consultar historial de abonos' }).click()
    const historial = page.getByRole('table', { name: 'Historial de abonos' })
    await expect(historial).toContainText('Abono a capital')
    const descarga = page.waitForEvent('download')
    await historial.getByRole('button', { name: 'PDF v3' }).click()
    expect((await descarga).suggestedFilename()).toBe('plan-credito-7-v3.pdf')
  })
}

for (const { cuota, conSeries, configuracion = false, depositoApagado = false, excedente = false, rechazoSeries = false, requiereAutorizacion = false } of [
  { cuota: false, conSeries: false },
  { cuota: false, conSeries: true },
  { cuota: true, conSeries: false },
  { cuota: true, conSeries: true },
  // 503 CONFIGURACION_INCOMPLETA: el backend revierte toda la operación, así que es un rechazo definitivo
  { cuota: true, conSeries: false, configuracion: true },
  { cuota: false, conSeries: false, configuracion: true },
  // El cobro en efectivo depende de FUNCION_CAJA_DEPOSITO: apagada, la prevalidación responde 404
  { cuota: true, conSeries: false, depositoApagado: true },
  // CAJ-10 · El cobro que deja la ventanilla sobre su límite avisa la devolución a bóveda, como el depósito
  { cuota: false, conSeries: true, excedente: true },
  // CAJ-10 · Si la política cambió desde la prevalidación, el rechazo se explica sin el texto técnico
  { cuota: true, conSeries: true, rechazoSeries: true },
  { cuota: true, conSeries: true, requiereAutorizacion: true },
  { cuota: false, conSeries: false, requiereAutorizacion: true },
]) test(`reutiliza el desglose de caja para ${cuota ? 'cobrar cuota' : 'cancelar'} en efectivo${conSeries ? ' con series' : ''}${configuracion ? ' y trata CONFIGURACION_INCOMPLETA como definitivo' : ''}${depositoApagado ? ' con el depósito deshabilitado' : ''}${excedente ? ' y avisa el excedente de efectivo' : ''}${rechazoSeries ? ' y explica el rechazo de series' : ''}${requiereAutorizacion ? ' y espera una revisión monetaria' : ''}`, async ({ page }) => {
  const monto = conSeries ? '211.00' : '100.00'
  const valor = conSeries ? 100 : 10
  const cantidad = conSeries ? 2 : 10
  const creditoCancelado = !cuota || conSeries
  const desglose = [{ idDenominacion: 2, cantidad }, ...(conSeries ? [
    { idDenominacion: 7, cantidad: 1 }, { idDenominacion: 8, cantidad: 1 },
  ] : [])]
  const claves: string[] = []
  await page.route('**/api/v1/**', async route => {
    switch (new URL(route.request().url()).pathname) {
      case '/api/v1/creditos/7/pagos/cancelacion/previsualizacion':
        return route.fulfill({ json: {
          fechaCorte: '2026-12-09', totalCancelacion: monto, capitalPendiente: monto,
          interesVencido: '0.00', interesOrdinarioNoVencido: '0.00', moraPendiente: '0.00',
          segurosVencidos: '0.00', impuestosVencidos: '0.00',
        } })
      case '/api/v1/creditos/7/pagos/previsualizacion':
        return route.fulfill({ json: { fechaContable: '2026-12-09', totalExigible: monto, aplicaciones: [] } })
      case '/api/v1/caja/jornadas/actual':
        return route.fulfill({ json: {
          idJornadaCaja: 55, idUsuario: 4, idCajaFisica: 2, idAgencia: '001',
          estado: 'ABIERTA', fechaHoraApertura: '2026-12-09T08:00:00-05:00',
          fechaHoraCierre: null, dineroInicial: 100,
        } })
      case '/api/v1/cuentas/9':
        return route.fulfill({ json: {
          idCuenta: 9, numeroCuenta: '1000000009', idCliente: 8, idProducto: 1,
          idAgencia: '001', tipoCuenta: 'Ahorro', nombreTitular: 'Titular QA', estado: 'ACTIVA',
        } })
      case '/api/v1/catalogos/denominaciones':
        return route.fulfill({ json: [
          { idDenominacion: 2, tipoPieza: 'Billete', valor, descripcion: conSeries ? 'Cien dólares' : 'Diez dólares' },
          ...(conSeries ? [
            { idDenominacion: 7, tipoPieza: 'Billete', valor: 10, descripcion: 'Diez dólares' },
            { idDenominacion: 8, tipoPieza: 'Moneda', valor: 1, descripcion: 'Un dólar' },
          ] : []),
        ] })
      case '/api/v1/caja/jornadas/55/operaciones/prevalidacion':
        if (depositoApagado) return route.fulfill({ status: 404, json: { code: 'FUNCION_NO_DISPONIBLE', detail: 'La funcion no esta disponible.' } })
        return route.fulfill({ json: {
          tipo: 'Deposito', monto: Number(monto), total: Number(monto), comision: 0, requiereAutorizacion,
          activaCuenta: false, ...(conSeries && { denominacionesConSerie: [2, 7] }),
        } })
      case '/api/v1/creditos/7/certificado-cancelacion':
        return route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.4\n' })
      case '/api/v1/creditos/7/pagos/cancelacion/efectivo':
      case '/api/v1/caja/jornadas/55/pagos-credito':
        expect(route.request().postDataJSON()).toEqual({
          ...(cuota ? { idCredito: '7' } : { idJornada: 55 }),
          idCuentaOrigen: 9, monto, desglose,
          depositante: { rol: 'Titular', idCliente: 8 }, declaracionOrigenFondos: 'Ingreso sintético de QA',
          ...(conSeries && { piezas: [
            { idDenominacion: 2, cantidadDeclarada: 2, series: ['QA01', 'QA02'] },
            { idDenominacion: 7, cantidadDeclarada: 1, series: ['QA03'] },
          ] }),
        })
        claves.push(route.request().headers()['idempotency-key'])
        if (rechazoSeries) {
          return route.fulfill({ status: 409, json: { code: 'SERIES_EFECTIVO_NO_COINCIDEN', detail: 'Indique una serie distinta por cada billete que la requiera en el desglose.' } })
        }
        if (configuracion) {
          return route.fulfill({ status: 503, json: { code: 'CONFIGURACION_INCOMPLETA', detail: 'Falta configurar el tipo de transacción.' } })
        }
        if (conSeries && claves.length === 1) return route.abort()
        return route.fulfill({ status: 201, json: {
          idDepositoEfectivo: 30, idTransaccion: 31, numeroComprobante: 'CAN-EFE', creditoCancelado,
          ...(excedente && { excedenteLimiteEfectivo: 1500 }),
        } })
      default:
        return route.fulfill({ status: 404 })
    }
  })
  await simularSesionCredito(page, {
    idUsuario: 'user_cajero_qa', nombre: 'Cajero QA', email: 'cajero@example.invalid',
    roles: ['CAJERO'], permisos: ['cre-pago', 'caj-deposito'],
  }, { idAgencia: '001', codigo: 'QA', nombre: 'Agencia QA', estado: 'A', principal: true })
  await page.goto('/creditos/cobros')
  await page.getByLabel(/^Identificador de cr/).fill('7')
  await page.getByLabel(/^Cuenta de d/).fill('9')
  if (cuota) {
    await page.getByLabel('Monto USD').fill(monto)
    await page.getByRole('button', { name: 'Previsualizar pago' }).click()
  } else {
    await page.getByRole('button', { name: /Consultar cancelaci/ }).click()
  }
  await page.getByRole('button', { name: cuota ? 'Pagar cuota en efectivo' : 'Pagar en efectivo en ventanilla' }).click()
  await page.getByLabel(/^Monto del dep/).fill(monto)
  await page.locator('#cantidad-d2').fill(String(cantidad))
  if (conSeries) {
    await page.locator('#cantidad-d7').fill('1')
    await page.locator('#cantidad-d8').fill('1')
  }
  await page.locator('#deposito-declaracion').fill('Ingreso sintético de QA')
  await page.getByRole('button', { name: /^Revisar dep/ }).click()
  if (depositoApagado) {
    await expect(page.getByText('Los depósitos en ventanilla no están habilitados por ahora.')).toBeVisible()
    await expect(page.getByText('La funcion no esta disponible.')).toHaveCount(0)
    expect(claves).toHaveLength(0)
    return
  }
  const confirmar = page.getByRole('button', { name: cuota ? 'Confirmar pago de cuota en efectivo' : 'Confirmar cancelación en efectivo' })
  if (requiereAutorizacion) {
    await expect(page.getByRole('alert')).toContainText('El depósito requiere revisión por comisión o autorización monetaria.')
    await expect(confirmar).toBeDisabled()
    await expect(page.getByRole('textbox', { name: /serie/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Revisar efectivo' })).toBeEnabled()
    await expect(page.getByText('Comprobante CAN-EFE.')).toHaveCount(0)
    expect(claves).toHaveLength(0)
    return
  }
  const series = page.getByRole('textbox', { name: /2 series$/ })
  if (conSeries) {
    const otraDenominacion = page.getByRole('textbox', { name: /1 serie$/ })
    await expect(otraDenominacion).toHaveCount(1)
    await expect(confirmar).toBeDisabled()
    await series.fill('qa01 QA01')
    await expect(confirmar).toBeDisabled()
    await expect(page.getByText(/Ingresa 2 series distintas/)).toBeVisible()
    await series.fill('qa01\nQa02')
    await otraDenominacion.fill('qA01')
    await expect(confirmar).toBeDisabled()
    await expect(page.getByRole('alert')).toContainText('distintas denominaciones')
    await otraDenominacion.fill('qa03')
  }
  await confirmar.click()
  if (rechazoSeries) {
    await expect(page.getByRole('alert')).toHaveText(
      'Registra una serie distinta por cada billete que la requiere; la operación no se registró. Pulsa «Revisar efectivo» para revisarla de nuevo.',
    )
    await expect(page.getByText(/Indique una serie distinta/)).toHaveCount(0)
    await expect(page.getByText(/Reintenta el mismo envío/)).toHaveCount(0)
    await expect(page.getByRole('status')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Revisar efectivo' })).toBeEnabled()
    expect(claves).toHaveLength(1)
    return
  }
  if (configuracion) {
    // Muestra el rechazo, no la recuperación de un envío incierto, y devuelve el control al cajero
    await expect(page.getByRole('alert')).toHaveText('Falta configurar el tipo de transacción.')
    await expect(page.getByText(/Reintenta el mismo envío/)).toHaveCount(0)
    await expect(page.getByLabel(/^Identificador de cr/)).toBeEnabled()
    await expect(confirmar).toBeEnabled()
    await expect(page.getByRole('status')).toHaveCount(0)
    // El error solo se muestra cuando la mutación terminó: un único envío prueba que no hubo reintentos
    expect(claves).toHaveLength(1)
    return
  }
  if (conSeries) {
    await expect(page.getByRole('alert')).toContainText('Reintenta el mismo envío')
    await expect(series).toBeDisabled()
    await expect(page.getByLabel(/^Identificador de cr/)).toBeDisabled()
    await expect(page.getByLabel('Monto USD')).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Revisar efectivo' })).toBeDisabled()
    await confirmar.click()
  }
  await expect(page.getByRole('status').filter({ hasText: 'CAN-EFE' })).toBeVisible()
  const avisoExcedente = page.getByRole('status').filter({ hasText: 'sobre su límite de efectivo' })
  if (excedente) await expect(avisoExcedente).toContainText(/\$\s?1\.500,00 sobre su límite de efectivo/)
  else await expect(avisoExcedente).toHaveCount(0)
  await expect(page.getByLabel(/^Identificador de cr/)).toBeEnabled()
  const certificado = page.getByRole('button', { name: 'Descargar certificado de cancelación' })
  if (creditoCancelado) {
    const descarga = page.waitForEvent('download')
    await certificado.click()
    expect((await descarga).suggestedFilename()).toBe('certificado-cancelacion-7.pdf')
  } else await expect(certificado).toHaveCount(0)
  if (conSeries) {
    expect(claves).toEqual([claves[0], claves[0]])
    expect(claves[0]).toMatch(/^[a-f0-9]{24}$/)
  }
})

test('previsualiza el reparto y reintenta el débito con la misma clave', async ({ page }) => {
  const claves: string[] = []
  let cancelaciones = 0
  const aplicacion = {
    idCuota: 3, numeroCuota: 1, mora: '3.00', interes: '20.00',
    seguros: '1.00', impuestos: '0.00', capital: '26.00', total: '50.00',
  }
  const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Agencia QA', estado: 'A', principal: true }
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/v1/creditos/7/pagos/cancelacion/previsualizacion') {
      expect(route.request().method()).toBe('GET')
      expect(url.searchParams.get('idCuentaOrigen')).toBe('9')
      expect(url.searchParams.has('monto')).toBe(false)
      return route.fulfill({ json: {
        fechaCorte: '2026-12-07', totalCancelacion: '804.50', capitalPendiente: '800.00',
        interesVencido: '2.00', interesOrdinarioNoVencido: '1.00', moraPendiente: '1.00',
        segurosVencidos: '0.50', impuestosVencidos: '0.00',
      } })
    }
    if (url.pathname === '/api/v1/creditos/7/pagos/previsualizacion') {
      expect(route.request().method()).toBe('GET')
      expect(url.searchParams.get('idCuentaOrigen')).toBe('9')
      expect(url.searchParams.get('monto')).toBe('50.00')
      return route.fulfill({ json: {
        fechaContable: '2026-12-07', totalExigible: '124.00', aplicaciones: [aplicacion],
      } })
    }
    if (url.pathname === '/api/v1/creditos/7/pagos' && route.request().method() === 'POST') {
      if (route.request().postDataJSON().tipo === 'Cancelacion') {
        cancelaciones++
        expect(route.request().postDataJSON()).toEqual({ idCuentaOrigen: 9, monto: '804.50', tipo: 'Cancelacion' })
        return route.fulfill({ json: {
          idCredito: 7, idTransaccion: 12, numeroComprobante: 'CAN-QA-1', estado: 'Completada',
          monto: '804.50', repetida: false, aplicaciones: [], creditoCancelado: true,
        } })
      }
      expect(route.request().postDataJSON()).toEqual({ idCuentaOrigen: 9, monto: '50.00' })
      claves.push(route.request().headers()['idempotency-key'])
      if (claves.length === 1) return route.abort()
      return route.fulfill({ json: {
        idCredito: 7, idTransaccion: 11, numeroComprobante: 'PAG-QA-1',
        estado: 'Completada', monto: '50.00', repetida: true, aplicaciones: [aplicacion],
        creditoCancelado: false,
      } })
    }
    return route.fulfill({ status: 404 })
  })
  await simularSesionCredito(page, {
    idUsuario: 'user_cajero_qa', nombre: 'Cajero QA', email: 'cajero@example.invalid',
    roles: ['CAJERO'], permisos: ['cre-pago'],
  }, agencia)

  await page.goto('/creditos/cobros')
  await page.getByLabel('Identificador de crédito').fill('7')
  await page.getByLabel('Cuenta de débito del titular').fill('9')
  await page.getByRole('button', { name: /Consultar cancelaci.n anticipada/ }).click()
  const cotizacion = page.getByRole('region', { name: /Cotizaci.n de cancelaci.n/ })
  await expect(cotizacion).toContainText('USD 804.50')
  // B26: la cancelación en efectivo solo exige el rol CAJERO; la cuota en efectivo, además caj-deposito
  await expect(cotizacion.getByRole('button', { name: 'Pagar en efectivo en ventanilla' })).toBeVisible()
  expect(claves).toHaveLength(0)
  await cotizacion.getByRole('button', { name: /Confirmar d.bito de cancelaci.n/ }).click()
  await expect(page.getByText('CAN-QA-1')).toBeVisible()
  expect(cancelaciones).toBe(1)
  await page.getByLabel('Monto USD').fill('50.00')
  await page.getByRole('button', { name: 'Previsualizar pago' }).click()
  await expect(page.getByText('USD 124.00', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pagar cuota en efectivo' })).toHaveCount(0)
  expect(claves).toHaveLength(0)
  const confirmar = page.getByRole('button', { name: 'Confirmar débito' })
  await confirmar.click()
  await expect(page.getByRole('alert')).toBeVisible()
  await confirmar.click()
  await expect(page.getByText('PAG-QA-1')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Descargar certificado de cancelación' })).toHaveCount(0)
  expect(claves).toEqual([claves[0], claves[0]])
  expect(claves[0]).toMatch(/^[a-f0-9]{24}$/)
})
