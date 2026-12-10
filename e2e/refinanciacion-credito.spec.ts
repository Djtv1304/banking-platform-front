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
      const propuesta = { ...plan, cuotaReferencial: 94, interesPrevioRevision: 9 }
      expect(route.request().postDataJSON().capitalizarInteres).toBe(false)
      return route.fulfill({ json: { idSituacion: 11, saldoCapital: '500.00', interesCapitalizado: '0.00',
        versionPlanVigente: 2, planVigente: plan, plan: propuesta } })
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
  await page.getByLabel('Tipo de revisión').selectOption('Reestructuracion')
  await page.getByLabel('Nuevo plazo en meses').fill('6')
  await page.getByRole('button', { name: 'Calcular propuesta' }).click()
  const comparacion = page.getByRole('table', { name: 'Comparación de condiciones' })
  await expect(comparacion.getByRole('row', { name: /Primera cuota del plan/ })).toContainText('94')
  await expect(comparacion.getByRole('row', { name: /Interés previo conservado/ })).toContainText('9')
  await expect(page.getByText(/Ese importe no genera nuevos intereses/)).toBeVisible()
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

test('permite recalcular después de un rechazo confirmado de la propuesta', async ({ page }) => {
  const referencias: string[] = []
  const plan = { plan: [{ numero: 1, vencimiento: '2027-01-09', capital: 80, interes: 2, valor: 82 }] }
  await page.route('**/api/v1/**', async route => {
    const ruta = new URL(route.request().url()).pathname
    if (ruta.endsWith('/cotizacion')) {
      return route.fulfill({ json: { saldoCapital: 80, interesCapitalizado: 0, plan, planVigente: plan } })
    }
    if (ruta.endsWith('/refinanciaciones')) {
      referencias.push(route.request().postDataJSON().referencia)
      return referencias.length === 1
        ? route.fulfill({ status: 409, json: { code: 'PLAN_REVISION_DESACTUALIZADO', detail: 'El plan vigente cambió.' } })
        : route.fulfill({ status: 202, json: { idRevision: 10, estado: 'PENDIENTE', nivelRequerido: 2, aprobacionesRequeridas: 1 } })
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
  for (const motivo of ['Ingreso ajustado', 'Propuesta actualizada']) {
    await page.getByRole('button', { name: 'Calcular propuesta' }).click()
    await page.getByLabel('Motivo de la solicitud').fill(motivo)
    await page.getByLabel('Confirmo que revisé el plan propuesto.').check()
    await page.getByRole('button', { name: 'Enviar a aprobación' }).click()
    if (motivo === 'Ingreso ajustado') {
      await expect(page.getByRole('alert')).toContainText('El plan vigente cambió.')
      await page.getByRole('button', { name: 'Volver a calcular' }).click()
    }
  }
  await expect(page.getByRole('status')).toContainText('Solicitud 10 registrada')
  expect(new Set(referencias).size).toBe(2)
})

test('la bandeja separa la decisión de la aplicación del plan', async ({ page }) => {
  let decidida = false
  let aplicada = false
  await page.route('**/api/v1/**', async route => {
    const ruta = new URL(route.request().url()).pathname
    if (ruta.endsWith('/refinanciaciones/pendientes')) {
      return route.fulfill({ json: aplicada ? [] : [{
        idCredito: 31, idRevision: 10, numeroCredito: 'QA-31', tipo: 'Refinanciacion',
        estado: decidida ? 'PENDIENTE_APLICACION' : 'PENDIENTE',
        capital: '500', plazoMeses: 6, cuotaPropuesta: '85', interesCapitalizado: '0', motivo: 'Ajuste de ingresos',
      }] })
    }
    if (ruta.endsWith('/decision')) {
      expect(route.request().postDataJSON()).toEqual({ decision: 'APROBAR', observacion: 'Evaluación conforme' })
      decidida = true
      return route.fulfill({ json: { estado: 'PENDIENTE_APLICACION' } })
    }
    if (ruta.endsWith('/aplicacion')) {
      aplicada = true
      return route.fulfill({ json: { idRevision: 10, versionPlan: 3, idAsiento: 192 } })
    }
    if (ruta.endsWith('/solicitudes')) return route.fulfill({ json: [] })
    return route.fulfill({ status: 404 })
  })
  await simularSesionCredito(page, {
    idUsuario: 'qa_aprobador', nombre: 'Aprobador QA', email: 'aprobador@example.invalid',
    roles: ['APROBADOR_CREDITO'], permisos: ['cre-solicitar:aprobar'],
  }, { idAgencia: '001', codigo: 'QA', nombre: 'Agencia QA', estado: 'A', principal: true })
  await page.goto('/creditos/aprobaciones')
  const bandeja = page.getByRole('region', { name: 'Refinanciamientos y reestructuraciones' })
  await bandeja.getByRole('button', { name: /^QA-31/ }).click()
  await bandeja.getByLabel('Observación').fill('Evaluación conforme')
  await bandeja.getByRole('button', { name: 'Aprobar revisión' }).click()
  await expect(bandeja.getByRole('status')).toContainText('decisión quedó registrada')
  await bandeja.getByRole('button', { name: /^QA-31/ }).click()
  await bandeja.getByLabel('Confirmo la aplicación del nuevo plan.').check()
  await bandeja.getByRole('button', { name: 'Aplicar plan' }).click()
  await expect(bandeja.getByRole('status')).toContainText('Plan versión 3 aplicado. Asiento 192.')
})
