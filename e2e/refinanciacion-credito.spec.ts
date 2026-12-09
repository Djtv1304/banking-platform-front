import { expect, test } from '@playwright/test'
import { simularSesionCredito } from './sesion-credito'

test('compara planes y conserva la referencia después de un resultado incierto', async ({ page }) => {
  const referencias: string[] = []
  const plan = {
    tasaNominalAnual: '0.12', totalIntereses: '10.00', cuotaReferencial: '85.00',
    plan: [{ numero: 1, vencimiento: '2027-01-09', capital: '83.33', interes: '1.67', valor: '85.00' }],
  }
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/refinanciaciones/cotizacion')) {
      return route.fulfill({ json: { idSituacion: 11, saldoCapital: '500.00', interesCapitalizado: '0.00',
        versionPlanVigente: 2, planVigente: plan, plan } })
    }
    if (url.pathname.endsWith('/refinanciaciones')) {
      referencias.push(route.request().postDataJSON().referencia)
      return referencias.length === 1
        ? route.fulfill({ status: 503, json: { code: 'NO_DISPONIBLE', message: 'Vuelve a consultar.' } })
        : route.fulfill({ status: 202, json: { idRevision: 10, estado: 'PENDIENTE', nivelRequerido: 2, aprobacionesRequeridas: 2 } })
    }
    return route.fulfill({ status: 404 })
  })
  await simularSesionCredito(page, {
    idUsuario: 'qa', nombre: 'Asesor QA', email: 'asesor@example.invalid',
    roles: ['ASESOR'], permisos: ['cre-refinanciar'],
  }, { idAgencia: '001', codigo: 'QA', nombre: 'Agencia QA', estado: 'A', principal: true })

  await page.goto('/creditos/refinanciaciones')
  await page.getByLabel('Número interno del crédito').fill('31')
  await page.getByLabel('Nuevo plazo en meses').fill('6')
  await page.getByRole('button', { name: 'Calcular propuesta' }).click()
  await expect(page.getByRole('table', { name: 'Plan vigente · versión 2' })).toBeVisible()
  await expect(page.getByRole('table', { name: 'Plan propuesto' })).toBeVisible()
  await page.getByLabel('Motivo de la solicitud').fill('Ingreso ajustado')
  await page.getByLabel('Confirmo que revisé el plan propuesto.').check()
  await page.getByRole('button', { name: 'Enviar a aprobación' }).click()
  await expect(page.getByRole('alert')).toContainText('misma referencia')
  await page.getByRole('button', { name: 'Reintentar la misma solicitud' }).click()
  await expect(page.getByRole('status')).toContainText('Solicitud 10 registrada')
  expect(referencias).toHaveLength(2)
  expect(referencias[0]).toBe(referencias[1])
})
