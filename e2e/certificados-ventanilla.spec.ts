import { expect, test, type Page } from '@playwright/test'

import {
  autorizadosQa, buscarCuenta, comprobante, cuentaQa, rechazoDepositante, respuestaVentanilla, type ReglasDepositante,
} from './ventanilla-simulada'

const cuenta = { ...cuentaQa, tipoCuenta: 'CERTIFICADO_APORTACION', codigoTipoProducto: 'CERTIFICADO_APORTACION' }

interface Certificados {
  estado: string
  minimoPrimerAporte: number
  montoAdicionalPermitido: number | null
  redencionPorPagar: { idRedencion: number; montoAutorizado: number } | null
}

interface Politica {
  /** denominacionesConSerie de la prevalidación del aporte (CAJ-10); sin valor, ninguna */
  politica?: number[]
  requiereAutorizacion?: boolean
  /** Estado de la solicitud 7 tras la primera consulta */
  solicitud?: { estado: string; codigoError?: string }
  /** Umbral de la declaración de origen de fondos, independiente de `requiereAutorizacion` */
  reglas?: ReglasDepositante
  /** La cuenta tiene autorizados vigentes (E6-01) */
  conAutorizados?: boolean
}

/** Ningún monto de estas pruebas llega al umbral de origen de fondos, salvo que la prueba lo fije */
const SIN_DECLARACION: ReglasDepositante = { umbralOrigenFondos: 1_000_000 }

async function simularCaja(
  page: Page,
  certificados: Certificados,
  responder: (envio: number, cuerpo: Record<string, unknown>) => { status: number; json: unknown },
  { politica, requiereAutorizacion = false, solicitud = { estado: 'Ejecutada' }, reglas = SIN_DECLARACION, conAutorizados = false }: Politica = {},
) {
  const envios: { ruta: string; cuerpo: Record<string, unknown> }[] = []
  const prevalidaciones: Record<string, unknown>[] = []
  let consultas = 0
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const recurso = new URL(request.url()).pathname.replace('/api/v1', '')
    if (recurso === '/catalogos/denominaciones') {
      return route.fulfill({ json: [
        { idDenominacion: 12, tipoPieza: 'Billete', valor: 100, descripcion: 'Cien dólares' },
        { idDenominacion: 2, tipoPieza: 'Billete', valor: 10, descripcion: 'Diez dólares' },
      ] })
    }
    const comun = respuestaVentanilla(recurso)
    if (comun) return route.fulfill({ json: comun })
    switch (recurso) {
      case '/transacciones/90/comprobante':
        return route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.4' })
      case '/caja/jornadas/55/dotaciones':
        return route.fulfill({ json: [{ idDotacionCaja: 1, idJornadaCaja: 55, tipoDotacion: 'INICIAL' }] })
      case '/cuentas/busqueda':
        return route.fulfill({ json: { items: [{ ...cuenta, estado: certificados.estado }], total: 1 } })
      case '/cuentas/501':
        return route.fulfill({ json: { ...cuenta, estado: certificados.estado } })
      case '/cuentas/501/autorizados':
        return route.fulfill({ json: conAutorizados ? autorizadosQa : [] })
      case '/caja/cuentas/501/certificados':
        return route.fulfill({ json: certificados })
      case '/caja/jornadas/55/operaciones/prevalidacion': {
        const datos = request.postDataJSON()
        prevalidaciones.push(datos)
        // E7-10 · Solo el aporte se prevalida; el pago de la redención no
        if (datos.tipo !== 'Aporte_Certificado') return route.fulfill({ status: 422, json: { code: 'NO_SE_PREVALIDA' } })
        const rechazo = rechazoDepositante(datos, reglas)
        if (rechazo) return route.fulfill(rechazo)
        return route.fulfill({ json: {
          tipo: 'Aporte_Certificado', monto: datos.monto, comision: 0, total: datos.monto, requiereAutorizacion,
          activaCuenta: certificados.estado === 'PendienteDeposito', ...(politica && { denominacionesConSerie: politica }),
        } })
      }
      case '/caja/solicitudes/7':
        consultas += 1
        return route.fulfill({ json: { idSolicitud: 7, comentario: null, ...(consultas === 1 ? { estado: 'Pendiente' } : solicitud) } })
      case '/caja/jornadas/55/aportes':
      case '/caja/jornadas/55/retiros': {
        envios.push({ ruta: recurso, cuerpo: request.postDataJSON() })
        const rechazo = recurso.endsWith('/aportes') ? rechazoDepositante(request.postDataJSON(), reglas) : null
        return route.fulfill(rechazo ?? responder(envios.length, request.postDataJSON()))
      }
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })
  return { envios, prevalidaciones }
}

test('el primer aporte respeta el tope y el mínimo, y conserva lo escrito al volver a editar', async ({ page }) => {
  const { envios, prevalidaciones } = await simularCaja(
    page,
    { estado: 'PendienteDeposito', minimoPrimerAporte: 20, montoAdicionalPermitido: 80, redencionPorPagar: null },
    (envio) => envio === 1
      ? { status: 422, json: { code: 'TOPE_APORTES_EXCEDIDO', bloqueos: ['Monto permitido: USD 20.00'] } }
      : { status: 201, json: comprobante },
  )
  await buscarCuenta(page, 'aporte')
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
  await page.screenshot({ path: 'test-results/enquo/aporte.png', fullPage: true, animations: 'disabled' })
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
  await expect(page.getByRole('button', { name: 'Nuevo aporte' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Imprimir comprobante' })).toBeVisible()
  await page.screenshot({ path: 'test-results/enquo/comprobante.png', fullPage: true, animations: 'disabled' })
  // Cada revisión prevalida el aporte con su tipo, sin registroUnico ni piezas
  expect(prevalidaciones).toHaveLength(2)
  for (const prevalidacion of prevalidaciones) {
    expect(prevalidacion).toMatchObject({ tipo: 'Aporte_Certificado', idCuenta: 501 })
    expect(prevalidacion).not.toHaveProperty('registroUnico')
    expect(prevalidacion).not.toHaveProperty('piezas')
  }
  expect(envios.map(({ ruta }) => ruta)).toEqual(['/caja/jornadas/55/aportes', '/caja/jornadas/55/aportes'])
  expect(envios[1].cuerpo).toMatchObject({ idCuenta: 501, monto: 20, depositante: { rol: 'Titular', idCliente: 8 } })
})

const redencionPendiente: Certificados = {
  estado: 'ACTIVA', minimoPrimerAporte: 20, montoAdicionalPermitido: 0,
  redencionPorPagar: { idRedencion: 12, montoAutorizado: 20 },
}

async function revisarRedencion(page: Page, autorizado = false) {
  await buscarCuenta(page, 'retiro')
  await expect(page.getByText('Monto autorizado')).toBeVisible()
  await expect(page.getByLabel('Monto del retiro')).toHaveCount(0)
  if (autorizado) await page.getByLabel('Quién cobra').selectOption('31')
  await page.getByLabel('Documento revisado').selectOption('CED')
  await page.getByLabel('Número de documento').fill(autorizado ? 'AUT0000031' : 'TIT0000008')
  await page.locator('#cantidad-d2').fill('1')
  await page.getByRole('button', { name: 'Revisar pago' }).click()
  await expect(page.getByText(/El total del desglose debe coincidir/)).toBeVisible()
  await page.locator('#cantidad-d2').fill('2')
  await page.getByRole('button', { name: 'Revisar pago' }).click()
  await expect(page.getByRole('heading', { name: 'Confirmar pago de redención' })).toBeVisible()
}

test('respeta la bandera apagada al confirmar sin reintentar ni emitir comprobante', async ({ page }) => {
  const { envios, prevalidaciones } = await simularCaja(page, redencionPendiente,
    () => ({ status: 404, json: { code: 'FUNCION_NO_DISPONIBLE' } }),
  )
  await revisarRedencion(page)
  const confirmar = page.getByRole('button', { name: 'Confirmar pago de redención' })
  await confirmar.click()
  await expect(page.getByText(/pago de redenciones en ventanilla no está habilitado/)).toBeVisible()
  await expect(confirmar).toBeDisabled()
  await expect(page.getByRole('button', { name: /Imprimir comprobante|Reintentar envío/ })).toHaveCount(0)
  expect(prevalidaciones).toHaveLength(0)
  expect(envios).toHaveLength(1)
})

test('paga el importe autorizado con el documento del presentante y muestra el comprobante', async ({ page }) => {
  const { envios, prevalidaciones } = await simularCaja(page,
    { ...redencionPendiente, estado: 'INACTIVA' }, () => ({ status: 201, json: comprobante }), { conAutorizados: true },
  )
  await page.route('**/api/v1/auth/me', route => route.fulfill({
    json: { ...respuestaVentanilla('/auth/me') as object, permisos: ['trx-comprobante'] },
  }))
  await revisarRedencion(page, true)
  await page.getByRole('button', { name: 'Confirmar pago de redención' }).click()
  await expect(page.getByRole('heading', { name: 'Pago de redención registrado' })).toBeVisible()
  await expect(page.getByText(comprobante.numeroComprobante)).toBeVisible()
  const pdf = page.waitForResponse(response => response.url().endsWith('/transacciones/90/comprobante'))
  await page.getByRole('button', { name: 'Imprimir comprobante' }).click()
  expect((await pdf).headers()['content-type']).toContain('application/pdf')
  expect(prevalidaciones).toHaveLength(0)
  expect(envios).toHaveLength(1)
  expect(envios[0]).toMatchObject({ ruta: '/caja/jornadas/55/retiros', cuerpo: {
    idCuenta: 501, idRedencion: 12, monto: 20, desglose: [{ idDenominacion: 2, cantidad: 2 }],
    idClientePresentante: 31, tipoDocumentoVerificado: 'CED', numeroDocumentoVerificado: 'AUT0000031',
    registroUnico: expect.stringMatching(/^[A-Za-z0-9]{12}$/),
  } })
})

test('consulta la aprobación monetaria y recupera el comprobante con el mismo registro', async ({ page }) => {
  const { envios } = await simularCaja(page, redencionPendiente,
    envio => envio === 1 ? aceptada : { status: 200, json: comprobante },
  )
  await revisarRedencion(page)
  await page.getByRole('button', { name: 'Confirmar pago de redención' }).click()
  await expect(page.getByText('Solicitud #7 · Pendiente')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Imprimir comprobante' })).toHaveCount(0)
  const consultar = page.getByRole('button', { name: 'Consultar aprobación' })
  await consultar.click()
  await expect(consultar).toBeEnabled()
  expect(envios).toHaveLength(1)
  await consultar.click()
  await expect(page.getByText(comprobante.numeroComprobante)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Imprimir comprobante' })).toHaveCount(0)
  expect(envios).toHaveLength(2)
  expect(envios[1]).toEqual(envios[0])
})

test('si la bandera se apaga durante la aprobación explica la falla y no entrega comprobante', async ({ page }) => {
  const { envios } = await simularCaja(page, redencionPendiente, () => aceptada, {
    solicitud: { estado: 'Fallida', codigoError: 'FUNCION_NO_DISPONIBLE' },
  })
  await revisarRedencion(page)
  await page.getByRole('button', { name: 'Confirmar pago de redención' }).click()
  const consultar = page.getByRole('button', { name: 'Consultar aprobación' })
  await consultar.click()
  await expect(consultar).toBeEnabled()
  await consultar.click()
  await expect(page.getByText('Solicitud #7 · Fallida')).toBeVisible()
  await expect(page.getByText(/pago de redenciones en ventanilla no está habilitado/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Imprimir comprobante' })).toHaveCount(0)
  expect(envios).toHaveLength(1)
})

test('al perderse la respuesta reintenta la misma redención de forma idempotente', async ({ page }) => {
  const { envios } = await simularCaja(page, redencionPendiente, () => ({ status: 200, json: comprobante }))
  await page.route('**/api/v1/caja/jornadas/55/retiros', async route => {
    if (envios.length === 0) {
      envios.push({ ruta: '/caja/jornadas/55/retiros', cuerpo: route.request().postDataJSON() })
      return route.abort('failed')
    }
    return route.fallback()
  })
  await revisarRedencion(page)
  await page.getByRole('button', { name: 'Confirmar pago de redención' }).click()
  await page.getByRole('button', { name: 'Reintentar envío' }).click()
  await expect(page.getByText(comprobante.numeroComprobante)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Imprimir comprobante' })).toHaveCount(0)
  expect(envios).toHaveLength(2)
  expect(envios[1]).toEqual(envios[0])
})

test('sin dotación inicial ni agencia de la cuenta no ofrece el pago de redención', async ({ page }) => {
  const { envios } = await simularCaja(page, redencionPendiente, () => ({ status: 500, json: {} }))
  await page.route('**/api/v1/caja/jornadas/55/dotaciones', route => route.fulfill({ json: [] }))
  await buscarCuenta(page, 'retiro')
  await expect(page.getByText(/Para pagar la redención necesitas recibir la dotación inicial/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Revisar pago' })).toHaveCount(0)
  await page.route('**/api/v1/cuentas/busqueda', route => route.fulfill({
    json: { items: [{ ...cuenta, estado: 'ACTIVA', idAgencia: '002' }], total: 1 },
  }))
  await buscarCuenta(page, 'retiro', true)
  await expect(page.getByText('Solo puedes pagar redenciones de certificados de tu agencia.')).toBeVisible()
  expect(envios).toHaveLength(0)
})

test('no deja aportar con una redención por pagar ni retirar sin ella', async ({ page }) => {
  const certificados: Certificados = { estado: 'ACTIVA', minimoPrimerAporte: 20, montoAdicionalPermitido: 0, redencionPorPagar: { idRedencion: 12, montoAutorizado: 20 } }
  await simularCaja(page, certificados, () => ({ status: 500, json: {} }))
  await buscarCuenta(page, 'aporte')
  await expect(page.getByText(/tiene una redención por pagar/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Revisar aporte' })).toHaveCount(0)

  certificados.redencionPorPagar = null
  await buscarCuenta(page, 'retiro')
  await expect(page.getByText('Esta cuenta no tiene una redención autorizada por pagar.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Revisar pago' })).toHaveCount(0)
})

// CAJ-10 · El aporte se prevalida como Aporte_Certificado y lleva las series en el mismo envío, como el depósito
const sinTope: Certificados = { estado: 'ACTIVA', minimoPrimerAporte: 20, montoAdicionalPermitido: 1000, redencionPorPagar: null }
const aceptada = { status: 202, json: { idSolicitud: 7, estado: 'Pendiente', requiereAprobacion: true } }
/** Comprobante del backend con registro en el acto: series registradas y ninguna pendiente */
const comprobanteEnElActo = (cuerpo: Record<string, unknown>, status = 201) => {
  const piezas = (cuerpo.piezas ?? []) as { idDenominacion: number; series: string[] }[]
  return { status, json: {
    ...comprobante, monto: cuerpo.monto, denominacionesConSerie: piezas.map(({ idDenominacion }) => idDenominacion),
    seriesRegistradas: piezas.map(({ idDenominacion, series }) => ({ idDenominacion, cantidad: series.length })),
    seriesPendientes: [],
  } }
}

async function revisarAporte(page: Page, monto: string, cantidades: Record<number, number>) {
  await buscarCuenta(page, 'aporte')
  await page.getByLabel('Monto del aporte').fill(monto)
  for (const [id, cantidad] of Object.entries(cantidades)) await page.locator(`#cantidad-d${id}`).fill(String(cantidad))
  await page.getByRole('button', { name: 'Revisar aporte' }).click()
  await expect(page.getByRole('heading', { name: 'Confirmar aporte' })).toBeVisible()
}

const confirmarAporte = (page: Page) => page.getByRole('button', { name: 'Confirmar aporte' })
const series = (page: Page, nombre: RegExp) => page.getByRole('textbox', { name: nombre })

test('aporte con política: pide las series que indica el backend, las envía en el acto y las conserva al reintentar', async ({ page }) => {
  const { envios, prevalidaciones } = await simularCaja(
    page, sinTope, (_envio, cuerpo) => comprobanteEnElActo(cuerpo, 200), { politica: [12] },
  )
  // El primer envío se pierde: la red falla antes de responder; el reintento recibe la repetición (200)
  await page.route('**/api/v1/caja/jornadas/55/aportes', async (route) => {
    if (envios.length === 0) {
      envios.push({ ruta: '/caja/jornadas/55/aportes', cuerpo: route.request().postDataJSON() })
      return route.abort('failed')
    }
    return route.fallback()
  })
  await revisarAporte(page, '210', { 12: 2, 2: 1 })
  expect(prevalidaciones[0]).toMatchObject({ tipo: 'Aporte_Certificado', monto: 210 })
  expect(prevalidaciones[0]).not.toHaveProperty('piezas')
  await expect(series(page, /^\$100 · 2 series$/)).toBeVisible()
  await expect(page.getByRole('textbox', { name: /^\$10 · / })).toHaveCount(0)
  await expect(confirmarAporte(page)).toBeDisabled()
  await series(page, /2 series$/).fill('ap01 AP01')
  await expect(page.getByText(/Ingresa 2 series distintas/)).toBeVisible()
  await expect(confirmarAporte(page)).toBeDisabled()
  await series(page, /2 series$/).fill('ap01\nap02')
  await confirmarAporte(page).click()

  await expect(page.getByRole('button', { name: 'Reintentar envío' })).toBeVisible()
  await expect(page.getByText('Aporte registrado')).toHaveCount(0)
  await expect(series(page, /2 series$/)).toBeDisabled()
  await page.getByRole('button', { name: 'Reintentar envío' }).click()

  await expect(page.getByText('Aporte registrado')).toBeVisible()
  expect(envios).toHaveLength(2)
  expect(envios[1].cuerpo).toEqual(envios[0].cuerpo)
  expect(envios[0].cuerpo.piezas).toEqual([{ idDenominacion: 12, cantidadDeclarada: 2, series: ['AP01', 'AP02'] }])
  expect(envios[0].cuerpo.registroUnico).toMatch(/^[A-Za-z0-9]{12}$/)
  // seriesPendientes vacía: sin registro posterior
  await expect(page.getByText('Series registradas: $100 · 2.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Guardar series' })).toHaveCount(0)
})

test('aporte sin política: no pide series ni envía piezas', async ({ page }) => {
  const { envios } = await simularCaja(page, sinTope, (_envio, cuerpo) => comprobanteEnElActo(cuerpo))
  await revisarAporte(page, '100', { 12: 1 })
  await expect(page.getByText('Series de billetes')).toHaveCount(0)
  await confirmarAporte(page).click()
  await expect(page.getByText('Aporte registrado')).toBeVisible()
  expect(envios[0].cuerpo).not.toHaveProperty('piezas')
  await expect(page.getByText(/Series registradas/)).toHaveCount(0)
})

test('aporte con aprobación monetaria: la solicitud lleva las series y la repetición no ofrece registro posterior', async ({ page }) => {
  const { envios } = await simularCaja(
    page, sinTope, (envio, cuerpo) => envio === 1 ? aceptada : comprobanteEnElActo(cuerpo, 200),
    { politica: [12], requiereAutorizacion: true },
  )
  await revisarAporte(page, '100', { 12: 1 })
  await expect(page.getByText('El monto requiere aprobación de un supervisor.')).toBeVisible()
  await series(page, /1 serie$/).fill('aq01')
  await confirmarAporte(page).click()
  await expect(page.getByText('Solicitud #7 · Pendiente')).toBeVisible()
  await expect(page.getByText('Aporte registrado')).toHaveCount(0)
  await expect(series(page, /1 serie$/)).toBeDisabled()
  await page.getByRole('button', { name: 'Consultar aprobación' }).click()
  await expect(page.getByRole('button', { name: 'Consultar aprobación' })).toBeEnabled()
  await expect(page.getByText('Aporte registrado')).toHaveCount(0)
  await page.getByRole('button', { name: 'Consultar aprobación' }).click()
  await expect(page.getByText('Aporte registrado')).toBeVisible()
  expect(envios).toHaveLength(2)
  expect(envios[1].cuerpo).toEqual(envios[0].cuerpo)
  expect(envios[0].cuerpo.piezas).toEqual([{ idDenominacion: 12, cantidadDeclarada: 1, series: ['AQ01'] }])
  await expect(page.getByRole('button', { name: 'Guardar series' })).toHaveCount(0)
})

test('aporte Fallido porque cambió la política durante la aprobación: sin comprobante y pide uno nuevo', async ({ page }) => {
  const { envios } = await simularCaja(
    page, sinTope, () => aceptada,
    { politica: [12], requiereAutorizacion: true, solicitud: { estado: 'Fallida', codigoError: 'SERIES_EFECTIVO_NO_COINCIDEN' } },
  )
  await revisarAporte(page, '100', { 12: 1 })
  await series(page, /1 serie$/).fill('AR01')
  await confirmarAporte(page).click()
  await page.getByRole('button', { name: 'Consultar aprobación' }).click()
  await expect(page.getByRole('button', { name: 'Consultar aprobación' })).toBeEnabled()
  await page.getByRole('button', { name: 'Consultar aprobación' }).click()
  await expect(page.getByText('Solicitud #7 · Fallida')).toBeVisible()
  await expect(page.getByText(/El aporte no se registró: haz uno nuevo/)).toBeVisible()
  await expect(page.getByText('Aporte registrado')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Nuevo aporte' })).toBeVisible()
  expect(envios).toHaveLength(1)
})

test('aporte rechazado por cambio de política en el envío: definitivo, se vuelve a prevalidar con otro registro', async ({ page }) => {
  const { envios, prevalidaciones } = await simularCaja(
    page, sinTope,
    (envio, cuerpo) => envio === 1
      ? { status: 409, json: { status: 409, code: 'SERIES_EFECTIVO_NO_COINCIDEN', detail: 'Indique una serie distinta por cada billete que la requiera en el desglose.' } }
      : comprobanteEnElActo(cuerpo),
    { politica: [12] },
  )
  await revisarAporte(page, '100', { 12: 1 })
  await series(page, /1 serie$/).fill('AS01')
  await confirmarAporte(page).click()
  await expect(page.getByText(/serie distinta por cada billete que la requiere; la operación no se registró\. Vuelve a editar/)).toBeVisible()
  await expect(page.getByText(/Indique una serie distinta/)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Reintentar envío' })).toHaveCount(0)
  await expect(page.getByText('Aporte registrado')).toHaveCount(0)
  await page.getByRole('button', { name: 'Volver a editar' }).click()
  await page.getByRole('button', { name: 'Revisar aporte' }).click()
  await expect.poll(() => prevalidaciones.length).toBe(2)
  await series(page, /1 serie$/).fill('AS01')
  await confirmarAporte(page).click()
  await expect(page.getByText('Aporte registrado')).toBeVisible()
  expect(envios[1].cuerpo.registroUnico).not.toBe(envios[0].cuerpo.registroUnico)
})

test('aporte con series antes de aplicar la migración: 422 definitivo y comprensible', async ({ page }) => {
  const { envios } = await simularCaja(
    page, sinTope,
    () => ({ status: 422, json: { status: 422, code: 'SERIES_NO_ADMITIDAS_EN_OPERACION', detail: 'detalle del backend' } }),
    { politica: [12] },
  )
  await revisarAporte(page, '100', { 12: 1 })
  await series(page, /1 serie$/).fill('AT01')
  await confirmarAporte(page).click()
  await expect(page.getByText('Los aportes con billetes que requieren serie aún no están habilitados.')).toBeVisible()
  await expect(page.getByText('Aporte registrado')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Reintentar envío' })).toHaveCount(0)
  expect(envios).toHaveLength(1)
})

test('con el aporte deshabilitado, la prevalidación lo dice sin texto técnico', async ({ page }) => {
  const { envios } = await simularCaja(page, sinTope, () => ({ status: 500, json: {} }))
  await page.route('**/api/v1/caja/jornadas/55/operaciones/prevalidacion', (route) =>
    route.fulfill({ status: 404, json: { code: 'FUNCION_NO_DISPONIBLE', detail: 'La funcion no esta disponible.' } }))
  await buscarCuenta(page, 'aporte')
  await page.getByLabel('Monto del aporte').fill('100')
  await page.locator('#cantidad-d12').fill('1')
  await page.getByRole('button', { name: 'Revisar aporte' }).click()
  await expect(page.getByText('Los aportes en ventanilla no están habilitados por ahora.')).toBeVisible()
  await expect(page.getByText('La funcion no esta disponible.')).toHaveCount(0)
  expect(envios).toHaveLength(0)
})

/* E7-03 en el aporte · Quien entrega el efectivo y la declaración de origen de fondos */

const resumenAporte = (page: Page) => page.getByRole('region', { name: /aporte$/ })

test('aporte que alcanza el umbral de origen de fondos: exige la declaración y la conserva con series, aprobación y reintento', async ({ page }) => {
  const { envios, prevalidaciones } = await simularCaja(
    page, sinTope, (envio, cuerpo) => envio === 1 ? aceptada : comprobanteEnElActo(cuerpo, 200),
    { politica: [12], requiereAutorizacion: true, reglas: { umbralOrigenFondos: 100 } },
  )
  await buscarCuenta(page, 'aporte')
  await page.getByLabel('Monto del aporte').fill('100')
  await page.locator('#cantidad-d12').fill('1')
  await page.getByRole('button', { name: 'Revisar aporte' }).click()
  await expect(page.getByText('El monto exige una declaración de origen de fondos.')).toBeVisible()
  await expect(page.getByLabel('Declaración de origen de fondos')).toBeFocused()
  await page.getByLabel('Declaración de origen de fondos').fill('Ahorro de salarios')
  await page.getByRole('button', { name: 'Revisar aporte' }).click()

  await expect(resumenAporte(page).getByText('Declaración de origen de fondos')).toBeVisible()
  await expect(resumenAporte(page).getByText('Ahorro de salarios')).toBeVisible()
  await expect(page.getByText('El monto requiere aprobación de un supervisor.')).toBeVisible()
  await series(page, /1 serie$/).fill('ad01')
  await confirmarAporte(page).click()
  await expect(page.getByText('Solicitud #7 · Pendiente')).toBeVisible()
  await page.getByRole('button', { name: 'Consultar aprobación' }).click()
  await expect(page.getByRole('button', { name: 'Consultar aprobación' })).toBeEnabled()
  await page.getByRole('button', { name: 'Consultar aprobación' }).click()
  await expect(page.getByText('Aporte registrado')).toBeVisible()

  // La prevalidación lleva la declaración pero no las series; el envío y su repetición, las dos y sin cambios
  expect(prevalidaciones.at(-1)).toMatchObject({ tipo: 'Aporte_Certificado', declaracionOrigenFondos: 'Ahorro de salarios' })
  expect(prevalidaciones.at(-1)).not.toHaveProperty('piezas')
  expect(envios).toHaveLength(2)
  expect(envios[1].cuerpo).toEqual(envios[0].cuerpo)
  expect(envios[0].cuerpo).toMatchObject({
    declaracionOrigenFondos: 'Ahorro de salarios',
    depositante: { rol: 'Titular', idCliente: 8 },
    piezas: [{ idDenominacion: 12, cantidadDeclarada: 1, series: ['AD01'] }],
  })
})

test('aporte de un autorizado vigente con su documento', async ({ page }) => {
  const { envios } = await simularCaja(page, sinTope, (_envio, cuerpo) => comprobanteEnElActo(cuerpo), { conAutorizados: true })
  await buscarCuenta(page, 'aporte')
  await page.getByLabel('Monto del aporte').fill('100')
  await page.locator('#cantidad-d12').fill('1')
  await page.getByLabel('Quién entrega el efectivo').selectOption('31')
  await page.getByLabel('Documento revisado').selectOption('CED')
  await page.getByLabel('Número de documento').fill('AUT0000031')
  await page.getByRole('button', { name: 'Revisar aporte' }).click()
  await expect(resumenAporte(page).getByText('Autorizada QA')).toBeVisible()
  await expect(resumenAporte(page).getByText('Autorizado · Documento revisado')).toBeVisible()
  await confirmarAporte(page).click()
  await expect(page.getByText('Aporte registrado')).toBeVisible()
  expect(envios[0].cuerpo.depositante).toEqual({ rol: 'Autorizado', idCliente: 31, tipoDocumento: 'CED', numeroDocumento: 'AUT0000031' })
  expect(envios[0].cuerpo).not.toHaveProperty('declaracionOrigenFondos')
})

test('aporte aprobado sin llegar al umbral que luego exige la declaración: Fallida explica qué falta', async ({ page }) => {
  const { envios } = await simularCaja(
    page, sinTope, () => aceptada,
    { requiereAutorizacion: true, solicitud: { estado: 'Fallida', codigoError: 'DECLARACION_ORIGEN_FONDOS_REQUERIDA' } },
  )
  // Requiere aprobación sin exigir la declaración: los umbrales son independientes
  await revisarAporte(page, '100', { 12: 1 })
  await expect(page.getByText('El monto requiere aprobación de un supervisor.')).toBeVisible()
  await confirmarAporte(page).click()
  await page.getByRole('button', { name: 'Consultar aprobación' }).click()
  await expect(page.getByRole('button', { name: 'Consultar aprobación' })).toBeEnabled()
  await page.getByRole('button', { name: 'Consultar aprobación' }).click()
  await expect(page.getByText('Solicitud #7 · Fallida')).toBeVisible()
  await expect(page.getByText('Mientras se aprobaba la solicitud, el monto pasó a exigir una declaración de origen de fondos. El aporte no se registró: haz uno nuevo e incluye la declaración.')).toBeVisible()
  await expect(page.getByText('Aporte registrado')).toHaveCount(0)
  expect(envios).toHaveLength(1)
  expect(envios[0].cuerpo).not.toHaveProperty('declaracionOrigenFondos')
})


test('sin dotación inicial no habilita la búsqueda de aportes', async ({ page }) => {
  await simularCaja(page, sinTope, () => ({ status: 500, json: {} }))
  await page.route('**/api/v1/caja/jornadas/55/dotaciones', route => route.fulfill({ json: [] }))
  await page.goto('/caja/aportes')
  await expect(page.getByText(/Para registrar aportes necesitas/)).toBeVisible()
  await expect(page.getByLabel('Número de cuenta')).toHaveCount(0)
})

test('una cuenta de otra agencia no admite aportes aunque aparezca en la búsqueda', async ({ page }) => {
  const { envios } = await simularCaja(page, sinTope, () => ({ status: 500, json: {} }))
  await page.route('**/api/v1/cuentas/busqueda', route => route.fulfill({
    json: { items: [{ ...cuenta, estado: 'ACTIVA', idAgencia: '002' }], total: 1 },
  }))
  await buscarCuenta(page, 'aporte', true)
  await expect(page.getByText(/Solo puedes registrar aportes en cuentas de tu agencia/)).toBeVisible()
  await expect(page.getByLabel('Monto del aporte')).toHaveCount(0)
  expect(envios).toHaveLength(0)
})

test('depósito dirige a la operación especializada para certificados', async ({ page }) => {
  await simularCaja(page, sinTope, () => ({ status: 500, json: {} }))
  await buscarCuenta(page, 'depósito')
  await expect(page.getByRole('link', { name: 'Registrar aporte' })).toHaveAttribute('href', '/caja/aportes')
  await expect(page.getByRole('button', { name: /Revisar/ })).toHaveCount(0)
})

test('un cupo de ventanilla sin configurar bloquea la confirmación', async ({ page }) => {
  const { envios } = await simularCaja(page, sinTope, () => ({ status: 500, json: {} }))
  await page.route('**/api/v1/caja/jornadas/55/operaciones/prevalidacion', route =>
    route.fulfill({ status: 422, json: { code: 'CUPO_CANAL_NO_CONFIGURADO' } }))
  await buscarCuenta(page, 'aporte')
  await page.getByLabel('Monto del aporte').fill('100')
  await page.locator('#cantidad-d12').fill('1')
  await page.getByRole('button', { name: 'Revisar aporte' }).click()
  await expect(page.getByText(/no tiene cupo configurado para ventanilla/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Confirmar aporte' })).toHaveCount(0)
  expect(envios).toHaveLength(0)
})

test('sin jornada abierta no ofrece aportes ni permite acceder por URL', async ({ page }) => {
  await simularCaja(page, sinTope, () => ({ status: 500, json: {} }))
  await page.route('**/api/v1/caja/jornadas/actual', route => route.fulfill({
    status: 404, json: { code: 'SIN_JORNADA_ABIERTA' },
  }))
  await page.goto('/caja')
  await expect(page.getByRole('heading', { name: 'Mi ventanilla' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Registrar aporte' })).toHaveCount(0)
  await page.goto('/caja/aportes')
  await expect(page.getByText('Abre una jornada en Mi ventanilla para registrar aportes.')).toBeVisible()
  await expect(page.getByLabel('Número de cuenta')).toHaveCount(0)
})

test('una cuenta de ahorro no admite un aporte', async ({ page }) => {
  const { envios } = await simularCaja(page, sinTope, () => ({ status: 500, json: {} }))
  await page.route('**/api/v1/cuentas/501', route => route.fulfill({ json: { ...cuentaQa, estado: 'ACTIVA' } }))
  await buscarCuenta(page, 'aporte')
  await expect(page.getByText('Elige una cuenta de certificados de aportación.')).toBeVisible()
  await expect(page.getByLabel('Monto del aporte')).toHaveCount(0)
  expect(envios).toHaveLength(0)
})
