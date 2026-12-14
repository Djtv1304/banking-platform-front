import { expect, test, type Page } from '@playwright/test'

const cuenta = {
  idCuenta: 501, numeroCuenta: '1000000501', idCliente: 8, idProducto: 1,
  idAgencia: '001', tipoCuenta: 'CERTIFICADO_APORTACION', nombreTitular: 'Titular QA',
}
const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
const jornada = {
  idJornadaCaja: 55, idUsuario: 4, idCajaFisica: 2, idAgencia: '001', estado: 'ABIERTA',
  fechaHoraApertura: '2026-12-14T08:00:00-05:00', fechaHoraCierre: null, dineroInicial: 0,
}
const tipoDocumento = {
  codigo: 'CED', nombre: 'Cédula', algoritmo: 'EC_CEDULA', patronCaracteres: 'DIGITOS',
  longitudMinima: 10, longitudMaxima: 10, aplicaNatural: true, aplicaJuridico: false,
  digitoVerificadorBloquea: true, requierePais: false, requiereVencimiento: false, permitePrincipal: true,
  accionAlVencer: 'Avisar', activo: true, version: '1',
}
const comprobante = { idTransaccion: 90, numeroComprobante: 'VEN-001-0000001', monto: 20, estado: 'Completada' }

interface Certificados {
  estado: string
  minimoPrimerAporte: number
  montoAdicionalPermitido: number | null
  redencionPorPagar: { idRedencion: number; montoAutorizado: number } | null
}

async function simularCaja(page: Page, certificados: Certificados, responder: (envio: number) => { status: number; json: unknown }) {
  const envios: { ruta: string; cuerpo: Record<string, unknown> }[] = []
  const prevalidaciones: unknown[] = []
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const recurso = new URL(request.url()).pathname.replace('/api/v1', '')
    switch (recurso) {
      case '/auth/me':
        return route.fulfill({ json: { idUsuario: 'cajero_qa', nombre: 'Cajero QA', email: 'cajero@example.invalid', roles: ['CAJERO'], permisos: [], idOrganizacion: null, idAgencia: '001' } })
      case '/auth/agencias':
        return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false } })
      case '/caja/jornadas/actual':
        return route.fulfill({ json: jornada })
      case '/catalogos/denominaciones':
        return route.fulfill({ json: [{ idDenominacion: 2, tipoPieza: 'Billete', valor: 10, descripcion: 'Diez dólares' }] })
      case '/catalogos/tipos-documento':
        return route.fulfill({ json: [tipoDocumento] })
      case '/cuentas/busqueda':
        return route.fulfill({ json: { items: [{ ...cuenta, estado: certificados.estado }], total: 1 } })
      case '/cuentas/501':
        return route.fulfill({ json: { ...cuenta, estado: certificados.estado } })
      case '/cuentas/501/autorizados':
        return route.fulfill({ json: [] })
      case '/caja/cuentas/501/certificados':
        return route.fulfill({ json: certificados })
      case '/caja/jornadas/55/operaciones/prevalidacion':
        prevalidaciones.push(request.postDataJSON())
        return route.fulfill({ status: 422, json: { code: 'NO_SE_PREVALIDA' } })
      case '/caja/jornadas/55/aportes':
      case '/caja/jornadas/55/retiros':
        envios.push({ ruta: recurso, cuerpo: request.postDataJSON() })
        return route.fulfill(responder(envios.length))
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })
  return { envios, prevalidaciones }
}

async function abrir(page: Page, operacion: 'depósito' | 'retiro') {
  await page.goto('/caja')
  await page.getByRole('link', { name: `Registrar ${operacion}` }).click()
  await page.getByLabel('Número de cuenta').fill(cuenta.numeroCuenta)
  await page.getByRole('button', { name: 'Buscar cuenta' }).click()
  await expect(page.getByText(cuenta.nombreTitular).first()).toBeVisible()
}

test('el primer aporte respeta el tope y el mínimo, y conserva lo escrito al volver a editar', async ({ page }) => {
  const { envios, prevalidaciones } = await simularCaja(
    page,
    { estado: 'PendienteDeposito', minimoPrimerAporte: 20, montoAdicionalPermitido: 80, redencionPorPagar: null },
    (envio) => envio === 1
      ? { status: 422, json: { code: 'TOPE_APORTES_EXCEDIDO', bloqueos: ['Monto permitido: USD 20.00'] } }
      : { status: 201, json: comprobante },
  )
  await abrir(page, 'depósito')
  await expect(page.getByText('Puede aportar hasta')).toBeVisible()
  await page.getByLabel('Monto del aporte').fill('90')
  await page.locator('#cantidad-d2').fill('9')
  await page.getByRole('button', { name: 'Revisar aporte' }).click()
  await expect(page.getByText(/El aporte supera el tope/)).toBeVisible()
  await page.getByLabel('Monto del aporte').fill('10')
  await page.locator('#cantidad-d2').fill('1')
  await page.getByRole('button', { name: 'Revisar aporte' }).click()
  await expect(page.getByText(/El primer aporte es de al menos/)).toBeVisible()

  await page.getByLabel('Monto del aporte').fill('30')
  await page.locator('#cantidad-d2').fill('3')
  await page.getByRole('button', { name: 'Revisar aporte' }).click()
  await expect(page.getByText('Este aporte activa la cuenta.')).toBeVisible()
  await expect(page.getByText('Comisión')).toHaveCount(0)
  await page.getByRole('button', { name: 'Confirmar aporte' }).click()
  await expect(page.getByText(/Monto permitido: USD 20\.00/)).toBeVisible()
  await page.getByRole('button', { name: 'Volver a editar' }).click()
  await expect(page.getByLabel('Monto del aporte')).toHaveValue('30,00')

  await page.getByLabel('Monto del aporte').fill('20')
  await page.locator('#cantidad-d2').fill('2')
  await page.getByRole('button', { name: 'Revisar aporte' }).click()
  await page.getByRole('button', { name: 'Confirmar aporte' }).click()
  await expect(page.getByText('Aporte registrado')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Nuevo depósito' })).toBeVisible()
  expect(prevalidaciones).toHaveLength(0)
  expect(envios.map(({ ruta }) => ruta)).toEqual(['/caja/jornadas/55/aportes', '/caja/jornadas/55/aportes'])
  expect(envios[1].cuerpo).toMatchObject({ idCuenta: 501, monto: 20, depositante: { rol: 'Titular', idCliente: 8 } })
})

test('paga la redención por el monto autorizado y toma el vigente si cambió', async ({ page }) => {
  const certificados: Certificados = { estado: 'ACTIVA', minimoPrimerAporte: 20, montoAdicionalPermitido: 0, redencionPorPagar: { idRedencion: 12, montoAutorizado: 30 } }
  const { envios, prevalidaciones } = await simularCaja(page, certificados, (envio) => {
    if (envio > 1) return { status: 201, json: comprobante }
    certificados.redencionPorPagar = { idRedencion: 12, montoAutorizado: 20 }
    return { status: 422, json: { code: 'MONTO_REDENCION_DISTINTO' } }
  })
  await abrir(page, 'retiro')
  await expect(page.getByText('Monto autorizado')).toBeVisible()
  await expect(page.locator('#retiro-monto')).toHaveCount(0)
  const llenar = async (billetes: string) => {
    await expect(page.getByLabel('Quién cobra')).toHaveValue('8')
    await page.getByLabel('Documento revisado').selectOption('CED')
    await page.getByLabel('Número de documento').fill('TEST000123')
    await page.locator('#cantidad-d2').fill(billetes)
    await page.getByRole('button', { name: 'Revisar pago' }).click()
    await page.getByRole('button', { name: 'Confirmar pago de redención' }).click()
  }
  await llenar('3')
  await expect(page.getByText(/El monto autorizado de la redención cambió/)).toBeVisible()
  await page.getByRole('button', { name: 'Volver a editar' }).click()
  await expect(page.locator('dd', { hasText: '$20,00' })).toBeVisible()
  await llenar('2')
  await expect(page.getByText('Pago de redención registrado')).toBeVisible()
  expect(prevalidaciones).toHaveLength(0)
  expect(envios).toHaveLength(2)
  expect(envios[1].ruta).toBe('/caja/jornadas/55/retiros')
  expect(envios[1].cuerpo).toMatchObject({ idCuenta: 501, monto: 20, idRedencion: 12, idClientePresentante: 8 })
})

test('no deja aportar con una redención por pagar ni retirar sin ella', async ({ page }) => {
  const certificados: Certificados = { estado: 'ACTIVA', minimoPrimerAporte: 20, montoAdicionalPermitido: 0, redencionPorPagar: { idRedencion: 12, montoAutorizado: 20 } }
  await simularCaja(page, certificados, () => ({ status: 500, json: {} }))
  await abrir(page, 'depósito')
  await expect(page.getByText(/tiene una redención por pagar/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Revisar aporte' })).toHaveCount(0)

  certificados.redencionPorPagar = null
  await abrir(page, 'retiro')
  await expect(page.getByText(/no tiene una redención aprobada/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Revisar pago' })).toHaveCount(0)
})
