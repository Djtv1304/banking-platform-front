import { expect, test } from '@playwright/test'
import { simularSesionCredito } from './sesion-credito'

test('muestra periodos de mora por cuota con su estado y trazabilidad temporal', async ({ page }) => {
  const llamadas: string[] = []
  const cortes: (string | null)[] = []
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url())
    llamadas.push(url.pathname)
    if (url.pathname === '/api/v1/creditos/7/seguimiento') {
      return route.fulfill({ json: {
        idCredito: 7, numeroCredito: 'CR-QA-7', idSolicitud: 4, idCliente: 9, idAgencia: '002',
        montoOriginal: '100.00', capitalPendiente: '80.00', tasaNominalAnual: '0.12',
        estado: 'Vigente', estadoCartera: 'PorVencer', condicion: 'NUEVA',
        fechaDesembolso: '2026-11-01', fechaCancelacion: null,
        cuotas: [{
          idCuota: 3, numero: 2, vencimiento: '2026-12-07', estado: 'PARCIAL',
          capital: '115.00', capitalAbonado: '70.00', interes: '10.00', interesPagado: '10.00',
          seguros: '0.00', segurosPagados: '0.00', impuestos: '0.00', impuestosPagados: '0.00',
          importeOriginal: '125.00', totalAbonado: '80.00', importePendiente: '45.00',
        }], pagos: [], historial: [
          { tipo: 'APROBAR', fechaUtc: '2026-12-01T12:00:00Z', referencia: 'decision:19',
            usuarioId: 42, nivel: 2, motivo: 'Evaluación aprobada' },
          { tipo: 'CAMBIO_ESTADO_SOLICITUD', fechaUtc: '2026-12-01T12:00:00Z', referencia: 'estado-solicitud:42',
            usuarioId: 42, estadoAnterior: 'REVISION_MANUAL', estadoNuevo: 'APROBADA',
            auditoria: [{ idEvento: 'bb46f40d-d0a7-4fd9-bb61-a9364bd109de', traceId: 'traza-estado-qa' }] },
        ],
      } })
    }
    if (url.pathname === '/api/v1/creditos/7/liquidacion') {
      cortes.push(url.searchParams.get('fechaCorte'))
      return route.fulfill({ json: {
        idCredito: 7, fechaCorte: '2026-12-07', capitalPendiente: '80.00', principalVencido: '80.00',
        interesVencido: '2.00', segurosVencidos: '0.00', impuestosVencidos: '0.00',
        moraPendiente: '0.03', totalExigibleVencido: '82.03', incluyeInteresFuturo: false,
        interesOrdinarioNoVencido: '0.82', totalCancelacion: '922.85',
      } })
    }
    if (url.pathname === '/api/v1/creditos/7/mora') {
      return route.fulfill({ json: [{
        idMora: 17, numeroCuota: 2, fechaCalculo: '2026-12-07',
        capitalVencido: '80.00', tasaMoraAnual: '0.144', diasMora: 1,
        recargoMora: '0.03', estado: 'PENDIENTE', fechaInicioMora: '2026-12-07',
        fechaFinMora: '2026-12-07', fechaLiquidacion: null,
      }] })
    }
    if (url.pathname === '/api/v1/creditos/7/operaciones') {
      const base = {
        usuarioId: 42, idAgencia: '002', monto: '80.00',
        fechaHora: '2026-12-07T09:00:00-05:00', fechaContable: '2026-12-07',
      }
      return route.fulfill({ json: [
        { ...base, idTransaccion: '9007199254740993', idTransaccionOriginal: null, tipo: 'PAGO', auditoria: [] },
        { ...base, idTransaccion: '9007199254740994', idTransaccionOriginal: '9007199254740993',
          tipo: 'REVERSO_PAGO', auditoria: [{
            idEvento: '5ca48a28-7e8c-4629-83c5-909b15a18eef',
            fechaUtc: '2026-12-07T14:00:00Z', traceId: 'traza-qa', motivo: 'Reverso QA', nivel: 3,
          }] },
      ] })
    }
    if (url.pathname === '/api/v1/creditos/7/expediente') {
      return route.fulfill({ json: {
        planes: [{ version: 2, fecha: '2026-12-06', vigente: true }, { version: 1, fecha: '2026-11-01', vigente: false }],
        garantes: [{ idGarante: 18, nombre: 'Garante QA', estado: 'Activo' }],
        retencion: { monto: '20.00', estado: 'Activa', fechaInicio: '2026-11-01', fechaFin: null },
        firmas: [{ tipo: 'PAGARE', version: 2, soporte: 'PDF' }],
      } })
    }
    return route.fulfill({ status: 404 })
  })
  await simularSesionCredito(page, {
    idUsuario: 'user_contador_qa', nombre: 'Contador QA', email: 'contador@example.invalid',
    roles: ['CONTADOR'], permisos: ['cre-consultar'],
  }, { idAgencia: '002', codigo: 'QA', nombre: 'Agencia QA', estado: 'A', principal: true })

  await page.goto('/creditos/seguimiento')
  await page.getByLabel('Identificador de crédito').fill('7')
  await page.getByLabel('Fecha de corte').fill('2026-12-07')
  await page.getByRole('button', { name: 'Consultar' }).click()
  await expect(page).toHaveURL(/credito=7&fechaCorte=2026-12-07$/)
  await page.reload()
  await expect(page.getByLabel('Fecha de corte')).toHaveValue('2026-12-07')

  await page.getByRole('tab', { name: 'Cuotas y pagos' }).click()
  const cuota = page.getByRole('table', { name: 'Plan de cuotas y valores pagados' }).getByRole('row').nth(1)
  for (const dato of ['PARCIAL', '125.00', '80.00', '45.00']) {
    await expect(cuota.getByRole('cell', { name: dato, exact: true })).toBeVisible()
  }

  await page.getByRole('tab', { name: 'Mora', exact: true }).click()
  const tabla = page.getByRole('table', { name: 'Historial de mora calculada' })
  await expect(tabla).toBeVisible()
  await expect(tabla).toContainText('2026-12-07')
  await expect(tabla).toContainText('USD 80.00')
  await expect(tabla).toContainText('USD 0.03')
  await expect(tabla).toContainText('PENDIENTE')
  expect(llamadas).toContain('/api/v1/creditos/7/mora')
  await page.getByRole('tab', { name: 'Liquidación' }).click()
  await expect(page.getByRole('heading', { name: /Cancelación total al/ })).toBeVisible()
  await expect(page.getByText('USD 922.85', { exact: true })).toBeVisible()
  expect(cortes).toContain('2026-12-07')
  await page.getByRole('tab', { name: 'Historial' }).click()
  const historial = page.getByRole('list', { name: 'Historial del crédito' })
  await expect(historial).toContainText('Operador 42')
  await expect(historial).toContainText('Nivel 2')
  await expect(historial).toContainText('Evaluación aprobada')
  await expect(historial).toContainText('REVISION_MANUAL → APROBADA')
  await expect(historial).toContainText('Trace ID traza-estado-qa')
  const operaciones = page.getByRole('region', { name: 'Operaciones y auditoría' })
  await expect(operaciones).toContainText('9007199254740993')
  await expect(operaciones).toContainText('Sin evidencia vinculada')
  await expect(operaciones).toContainText('Trace ID traza-qa')
  await expect(operaciones).toContainText('Reverso QA')
  await expect(operaciones).toContainText('Nivel 3')
  await page.getByRole('tab', { name: 'Plan de amortización' }).click()
  const expediente = page.getByRole('region', { name: 'Expediente del crédito' })
  await expect(expediente.getByRole('button', { name: 'Descargar versión 1' })).toBeVisible()
  await page.getByRole('tab', { name: 'Garantías' }).click()
  await expect(expediente).toContainText('Garante QA')
  await expect(expediente).toContainText('Retención de USD 20.00')
  await page.getByRole('tab', { name: 'Documentos' }).click()
  await expect(expediente).toContainText('PAGARE · Versión 2 · PDF')
})
