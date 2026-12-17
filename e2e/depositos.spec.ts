import { expect, test, type Page } from '@playwright/test'

import {
  autorizadosQa, buscarCuenta, comprobante, cuentaQa as cuenta, rechazoDepositante, respuestaVentanilla, type ReglasDepositante,
} from './ventanilla-simulada'

/** `requiereAutorizacion` es la segunda persona; `reglas.umbralOrigenFondos`, la declaración: son independientes */
async function simularCaja(page: Page, requiereAutorizacion: boolean, reglas: ReglasDepositante, interagencia = false) {
  const envios: Record<string, unknown>[] = []
  const prevalidaciones: Record<string, unknown>[] = []
  const series: unknown[] = []
  let consultasAprobacion = 0
  const estado = requiereAutorizacion ? 'ACTIVA' : 'PendienteDeposito'

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const recurso = new URL(request.url()).pathname.replace('/api/v1', '')
    const comun = respuestaVentanilla(recurso)
    if (comun) return route.fulfill({ json: comun })
    switch (recurso) {
      case '/cuentas/busqueda':
        expect(request.postDataJSON().numeroCuenta).toBe(cuenta.numeroCuenta)
        expect(request.postDataJSON()).not.toHaveProperty('idAgencia')
        return route.fulfill({ json: { items: [{ ...cuenta, estado, ...(interagencia && { idAgencia: '002', nombreTitular: undefined }) }], total: 1, page: 1, pageSize: 2 } })
      case '/cuentas/501':
        expect(interagencia).toBe(false)
        return route.fulfill({ json: { ...cuenta, estado: envios.length ? 'ACTIVA' : estado } })
      case '/cuentas/501/autorizados':
        if (interagencia) return route.fulfill({ status: 404, json: { code: 'CUENTA_NO_ENCONTRADA' } })
        return route.fulfill({ json: autorizadosQa })
      case '/caja/jornadas/55/operaciones/prevalidacion': {
        const datos = request.postDataJSON()
        prevalidaciones.push(datos)
        expect(datos.tipo).toBe('Deposito')
        expect(datos.registroUnico).toBeUndefined()
        if (datos.monto < 20) {
          return route.fulfill({ status: 422, json: { code: 'MONTO_BAJO_APERTURA', detail: 'El depósito no alcanza el mínimo de apertura.' } })
        }
        const rechazo = rechazoDepositante(datos, reglas)
        if (rechazo) return route.fulfill(rechazo)
        return route.fulfill({ json: { tipo: 'Deposito', monto: 20, total: 20, comision: 0, requiereAutorizacion, activaCuenta: estado === 'PendienteDeposito' } })
      }
      case '/caja/jornadas/55/depositos': {
        envios.push(request.postDataJSON())
        const rechazo = rechazoDepositante(request.postDataJSON(), reglas)
        if (rechazo) return route.fulfill(rechazo)
        if (envios.length === 1) {
          if (!requiereAutorizacion) return route.abort('failed')
          return route.fulfill({ status: 202, json: { idSolicitud: 7, estado: 'Pendiente', requiereAprobacion: true } })
        }
        expect(envios[1]).toEqual(envios[0])
        // Comprobante histórico: denominacionesConSerie sin seriesPendientes conserva el registro posterior
        return route.fulfill({ status: 200, json: requiereAutorizacion ? { ...comprobante, denominacionesConSerie: [2], excedenteLimiteEfectivo: 5 } : comprobante })
      }
      case '/caja/solicitudes/7':
        consultasAprobacion += 1
        return route.fulfill({ json: { idSolicitud: 7, estado: consultasAprobacion === 1 ? 'Pendiente' : 'Ejecutada', comentario: null } })
      case '/caja/depositos/90/series':
        series.push(request.postDataJSON())
        return route.fulfill({ status: 204 })
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })
  return { envios, series, prevalidaciones }
}

test('valida el mínimo de apertura y reintenta el depósito interagencia con el mismo registro', async ({ page }) => {
  const { envios } = await simularCaja(page, false, { umbralOrigenFondos: 1000 }, true)
  await buscarCuenta(page, 'depósito', true)
  await page.getByLabel('Monto del depósito').fill('20')
  await page.locator('#cantidad-d2').fill('1')
  await page.getByRole('button', { name: 'Revisar depósito' }).click()
  await expect(page.getByText('El total del desglose debe coincidir con el monto del depósito.')).toBeVisible()
  await page.getByLabel('Monto del depósito').fill('10')
  await page.getByRole('button', { name: 'Revisar depósito' }).click()
  await expect(page.getByText('El depósito no alcanza el mínimo de apertura.')).toBeVisible()
  expect(envios).toHaveLength(0)

  await page.getByLabel('Monto del depósito').fill('20')
  await page.locator('#cantidad-d2').fill('2')
  await page.getByRole('button', { name: 'Revisar depósito' }).click()
  await expect(page.getByText('Este depósito activa la cuenta.')).toBeVisible()
  await page.getByRole('button', { name: 'Confirmar depósito' }).click()
  await expect(page.getByRole('button', { name: 'Volver a editar' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Reintentar envío' }).click()
  await expect(page.getByText(comprobante.numeroComprobante)).toBeVisible()
  expect(envios).toHaveLength(2)
  expect(envios[0].idCuenta).toBe(cuenta.idCuenta)
  expect(envios[0].registroUnico).toMatch(/^[A-Za-z0-9]{12}$/)
  expect(envios[0].depositante).toEqual({ rol: 'Titular', idCliente: 8 })
})

test('registra terceros, recupera el comprobante tras aprobación y captura series', async ({ page }) => {
  // Alcanza los dos umbrales: declaración y aprobación
  const { envios, series } = await simularCaja(page, true, { umbralOrigenFondos: 20 })
  await buscarCuenta(page, 'depósito')
  await page.getByLabel('Monto del depósito').fill('20')
  await page.locator('#cantidad-d2').fill('2')
  await page.getByLabel('Quién deposita').selectOption('Tercero')
  await page.getByLabel('Nombre del depositante').fill('Persona de prueba')
  await page.getByLabel('Tipo de documento').selectOption('CED')
  await page.getByLabel('Número de documento').fill('TEST000123')
  await page.getByRole('button', { name: 'Revisar depósito' }).click()
  await expect(page.getByText('El monto exige una declaración de origen de fondos.')).toBeVisible()
  await page.getByLabel('Declaración de origen de fondos').fill('Ingresos de prueba')
  await page.getByRole('button', { name: 'Revisar depósito' }).click()
  await expect(page.getByText('El monto requiere aprobación de un supervisor.')).toBeVisible()
  await expect(page.getByText('Este depósito activa la cuenta.')).toHaveCount(0)
  await page.getByRole('button', { name: 'Confirmar depósito' }).click()
  await expect(page.getByText('Solicitud #7 · Pendiente')).toBeVisible()
  await page.getByRole('button', { name: 'Consultar aprobación' }).click()
  await expect(page.getByRole('button', { name: 'Consultar aprobación' })).toBeEnabled()
  expect(envios).toHaveLength(1)
  await page.getByRole('button', { name: 'Consultar aprobación' }).click()
  await expect(page.getByText(comprobante.numeroComprobante)).toBeVisible()
  await expect(page.getByText(/sobre su límite de efectivo.*se devuelve a la bóveda todo el efectivo/)).toBeVisible()
  expect(envios[0].depositante).toEqual({ rol: 'Tercero', nombre: 'Persona de prueba', tipoDocumento: 'CED', numeroDocumento: 'TEST000123' })
  expect(envios[0].declaracionOrigenFondos).toBe('Ingresos de prueba')

  await page.getByLabel(/2 series/).fill('AA01 AA01')
  await page.getByRole('button', { name: 'Guardar series' }).click()
  await expect(page.getByText(/Ingresa 2 series distintas/)).toBeVisible()
  await page.getByLabel(/2 series/).fill('AA01 AA02')
  await page.getByRole('button', { name: 'Guardar series' }).click()
  await expect(page.getByRole('button', { name: 'Nuevo depósito' })).toBeEnabled()
  expect(series).toEqual([{ idDenominacion: 2, cantidadDeclarada: 2, series: ['AA01', 'AA02'] }])
})

const quien = (page: Page) => page.getByLabel('Quién deposita')
const pulsarRevisar = (page: Page) => page.getByRole('button', { name: 'Revisar depósito' }).click()
const resumen = (page: Page) => page.getByRole('region', { name: 'Confirmar depósito' })

test('deposita un autorizado vigente con su documento y un autorizado revocado se marca en su campo', async ({ page }) => {
  const { envios } = await simularCaja(page, false, { umbralOrigenFondos: 1000 })
  await buscarCuenta(page, 'depósito')
  await page.getByLabel('Monto del depósito').fill('20')
  await page.locator('#cantidad-d2').fill('2')
  await expect(quien(page)).toHaveValue('8')
  // Para el titular el documento es opcional; para un autorizado, obligatorio
  await quien(page).selectOption('32')
  await pulsarRevisar(page)
  await expect(page.getByText('Elige el tipo de documento.')).toBeVisible()
  await page.getByLabel('Documento revisado').selectOption('CED')
  await page.getByLabel('Número de documento').fill('AUT0000032')
  await pulsarRevisar(page)
  await expect(page.getByText('Esta persona ya no es un autorizado vigente de la cuenta.')).toBeVisible()
  await expect(page.getByText(/Quien entrega el efectivo ya no es/)).toHaveCount(0)
  expect(envios).toHaveLength(0)

  await quien(page).selectOption('31')
  await page.getByLabel('Número de documento').fill('AUT0000031')
  await pulsarRevisar(page)
  await expect(resumen(page).getByText('Autorizada QA')).toBeVisible()
  await expect(resumen(page).getByText('Autorizado · Documento revisado')).toBeVisible()
  await expect(resumen(page).getByText('Declaración de origen de fondos')).toHaveCount(0)
  await page.getByRole('button', { name: 'Confirmar depósito' }).click()
  await page.getByRole('button', { name: 'Reintentar envío' }).click()
  await expect(page.getByText(comprobante.numeroComprobante)).toBeVisible()
  expect(envios).toHaveLength(2)
  expect(envios[1]).toEqual(envios[0])
  expect(envios[0].depositante).toEqual({ rol: 'Autorizado', idCliente: 31, tipoDocumento: 'CED', numeroDocumento: 'AUT0000031' })
})

test('un documento que coincide pero no está vigente se marca en su campo con el mensaje del backend', async ({ page }) => {
  const { envios } = await simularCaja(page, false, { umbralOrigenFondos: 1000, documentosNoVigentes: [31] })
  await buscarCuenta(page, 'depósito')
  await page.getByLabel('Monto del depósito').fill('20')
  await page.locator('#cantidad-d2').fill('2')
  await quien(page).selectOption('31')
  await page.getByLabel('Documento revisado').selectOption('CED')
  await page.getByLabel('Número de documento').fill('AUT0000031')
  await pulsarRevisar(page)
  await expect(page.getByText('El documento presentado no está vigente. Actualícelo en Clientes.')).toHaveCount(1)
  await expect(page.getByLabel('Número de documento')).toBeFocused()
  expect(envios).toHaveLength(0)
})

test('exige la declaración por su propio umbral aunque no haga falta aprobación, y el titular puede identificarse', async ({ page }) => {
  const { envios, prevalidaciones } = await simularCaja(page, false, { umbralOrigenFondos: 20 })
  await buscarCuenta(page, 'depósito')
  await page.getByLabel('Monto del depósito').fill('20')
  await page.locator('#cantidad-d2').fill('2')
  await expect(page.getByText(/Opcional para el titular/)).toBeVisible()
  await page.getByLabel('Documento revisado').selectOption('CED')
  await page.getByLabel('Número de documento').fill('OTRO000001')
  // El backend revisa primero lo que exige el monto y después el documento
  await pulsarRevisar(page)
  await expect(page.getByText('El monto exige una declaración de origen de fondos.')).toBeVisible()
  await expect(page.getByLabel('Declaración de origen de fondos')).toBeFocused()
  await page.getByLabel('Declaración de origen de fondos').fill('Venta de cosecha')
  await pulsarRevisar(page)
  await expect(page.getByText('El documento no corresponde a esta persona. Revisa el tipo y el número.')).toBeVisible()
  await expect(page.getByLabel('Número de documento')).toBeFocused()
  await page.getByLabel('Número de documento').fill('TIT0000008')
  await pulsarRevisar(page)

  await expect(resumen(page).getByText('Titular · Documento revisado')).toBeVisible()
  await expect(resumen(page).getByText('Venta de cosecha')).toBeVisible()
  await expect(page.getByText('El monto requiere aprobación de un supervisor.')).toHaveCount(0)
  expect(prevalidaciones.at(-1)).toMatchObject({ declaracionOrigenFondos: 'Venta de cosecha', depositante: { rol: 'Titular', idCliente: 8, numeroDocumento: 'TIT0000008' } })
  await page.getByRole('button', { name: 'Confirmar depósito' }).click()
  await page.getByRole('button', { name: 'Reintentar envío' }).click()
  await expect(page.getByText(comprobante.numeroComprobante)).toBeVisible()
  expect(envios[1]).toEqual(envios[0])
  expect(envios[0]).toMatchObject({
    declaracionOrigenFondos: 'Venta de cosecha',
    depositante: { rol: 'Titular', idCliente: 8, tipoDocumento: 'CED', numeroDocumento: 'TIT0000008' },
  })
})

// CAJ-10 · Series en el mismo acto del depósito. La política la decide el backend en denominacionesConSerie.
const denominaciones = [
  { idDenominacion: 12, tipoPieza: 'Billete', valor: 100, descripcion: 'Cien dólares' },
  { idDenominacion: 9, tipoPieza: 'Billete', valor: 50, descripcion: 'Cincuenta dólares' },
  { idDenominacion: 2, tipoPieza: 'Billete', valor: 10, descripcion: 'Diez dólares' },
]

interface EscenarioSeries {
  politica?: number[]
  requiereAutorizacion?: boolean
  /** Respuestas del envío, en orden; después, el comprobante */
  envios?: ({ status: number; json: unknown } | 'abortar')[]
  estadoFinalSolicitud?: { estado: string; codigoError?: string }
}

async function simularSeries(page: Page, { politica, requiereAutorizacion = false, envios = [], estadoFinalSolicitud = { estado: 'Ejecutada' } }: EscenarioSeries) {
  const prevalidaciones: Record<string, unknown>[] = []
  const cuerpos: Record<string, unknown>[] = []
  const registrosPosteriores: unknown[] = []
  let consultas = 0
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const recurso = new URL(request.url()).pathname.replace('/api/v1', '')
    if (recurso === '/catalogos/denominaciones') return route.fulfill({ json: denominaciones })
    const comun = respuestaVentanilla(recurso)
    if (comun) return route.fulfill({ json: comun })
    switch (recurso) {
      case '/cuentas/busqueda':
        return route.fulfill({ json: { items: [{ ...cuenta, estado: 'ACTIVA' }], total: 1 } })
      case '/cuentas/501':
        return route.fulfill({ json: { ...cuenta, estado: 'ACTIVA' } })
      case '/caja/jornadas/55/operaciones/prevalidacion': {
        const datos = request.postDataJSON()
        prevalidaciones.push(datos)
        return route.fulfill({ json: {
          tipo: 'Deposito', monto: datos.monto, total: datos.monto, comision: 0, requiereAutorizacion, activaCuenta: false,
          ...(politica && { denominacionesConSerie: politica }),
        } })
      }
      case '/caja/jornadas/55/depositos': {
        cuerpos.push(request.postDataJSON())
        const respuesta = envios[cuerpos.length - 1]
        if (respuesta === 'abortar') return route.abort('failed')
        if (respuesta) return route.fulfill(respuesta)
        const enviado = cuerpos.at(-1) ?? {}
        const piezas = (enviado.piezas ?? []) as { idDenominacion: number; series: string[] }[]
        // Backend con registro en el acto: dice qué registró y que no queda nada pendiente
        return route.fulfill({ status: cuerpos.length > 1 ? 200 : 201, json: {
          ...comprobante, monto: Number(enviado.monto), ...(politica && {
            denominacionesConSerie: politica,
            seriesRegistradas: piezas.map(({ idDenominacion, series }) => ({ idDenominacion, cantidad: series.length })),
            seriesPendientes: [],
          }),
        } })
      }
      case '/caja/solicitudes/7':
        consultas += 1
        return route.fulfill({ json: { idSolicitud: 7, comentario: null, ...(consultas === 1 ? { estado: 'Pendiente' } : estadoFinalSolicitud) } })
      case '/caja/depositos/90/series':
        registrosPosteriores.push(request.postDataJSON())
        return route.fulfill({ status: 204 })
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })
  return { prevalidaciones, cuerpos, registrosPosteriores }
}

async function revisarDeposito(page: Page, monto: string, cantidades: Record<number, number>) {
  await buscarCuenta(page, 'depósito')
  await page.getByLabel('Monto del depósito').fill(monto)
  for (const [id, cantidad] of Object.entries(cantidades)) await page.locator(`#cantidad-d${id}`).fill(String(cantidad))
  await page.getByRole('button', { name: 'Revisar depósito' }).click()
  await expect(page.getByRole('heading', { name: 'Confirmar depósito' })).toBeVisible()
}

const aceptada = { status: 202, json: { idSolicitud: 7, estado: 'Pendiente', requiereAprobacion: true } }
const confirmar = (page: Page) => page.getByRole('button', { name: 'Confirmar depósito' })
const seriesDe = (page: Page, nombre: RegExp) => page.getByRole('textbox', { name: nombre })

test('política de $100: exige las series antes de confirmar, en mayúsculas y sin repetir, y las conserva al reintentar', async ({ page }) => {
  const { prevalidaciones, cuerpos, registrosPosteriores } = await simularSeries(page, { politica: [12], envios: ['abortar'] })
  await revisarDeposito(page, '210', { 12: 2, 2: 1 })
  expect(prevalidaciones[0]).not.toHaveProperty('piezas')

  // Solo el billete que indica el backend pide series
  await expect(seriesDe(page, /^\$100 · 2 series$/)).toBeVisible()
  await expect(page.getByRole('textbox', { name: /^\$10 · / })).toHaveCount(0)
  await expect(confirmar(page)).toBeDisabled()

  // Incompletas
  await seriesDe(page, /2 series$/).fill('ab01')
  await expect(page.getByText(/Ingresa 2 series distintas/)).toBeVisible()
  await expect(confirmar(page)).toBeDisabled()
  // Repetidas sin distinguir mayúsculas
  await seriesDe(page, /2 series$/).fill('ab01 AB01')
  await expect(page.getByText(/Ingresa 2 series distintas/)).toBeVisible()
  await expect(confirmar(page)).toBeDisabled()

  await seriesDe(page, /2 series$/).fill('ab01\nAb02')
  await expect(confirmar(page)).toBeEnabled()
  await confirmar(page).click()

  // Envío incierto: ni comprobante ni éxito, y las series ya no cambian
  await expect(page.getByRole('button', { name: 'Reintentar envío' })).toBeVisible()
  await expect(page.getByText(comprobante.numeroComprobante)).toHaveCount(0)
  await expect(seriesDe(page, /2 series$/)).toBeDisabled()
  await page.getByRole('button', { name: 'Reintentar envío' }).click()

  await expect(page.getByRole('heading', { name: 'Depósito registrado' })).toBeVisible()
  expect(cuerpos).toHaveLength(2)
  expect(cuerpos[1]).toEqual(cuerpos[0])
  expect(cuerpos[0].piezas).toEqual([{ idDenominacion: 12, cantidadDeclarada: 2, series: ['AB01', 'AB02'] }])
  expect(cuerpos[0].desglose).toEqual(expect.arrayContaining([{ idDenominacion: 12, cantidad: 2 }, { idDenominacion: 2, cantidad: 1 }]))
  // Sin segundo paso: las series ya quedaron registradas con el depósito
  await expect(page.getByText('Series registradas: $100 · 2.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Guardar series' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Nuevo depósito' })).toBeEnabled()
  expect(registrosPosteriores).toHaveLength(0)
})

test('otra política: pide las series de cada denominación que indique el backend', async ({ page }) => {
  const { cuerpos } = await simularSeries(page, { politica: [9, 2] })
  await revisarDeposito(page, '180', { 12: 1, 9: 1, 2: 3 })
  await expect(page.getByRole('textbox', { name: /^\$100 · / })).toHaveCount(0)
  const cincuenta = seriesDe(page, /^\$50 · 1 serie$/)
  const diez = seriesDe(page, /^\$10 · 3 series$/)
  await cincuenta.fill('cc01')
  await diez.fill('dd01 dd02 CC01')
  await expect(page.getByRole('alert')).toContainText('distintas denominaciones')
  await expect(confirmar(page)).toBeDisabled()
  await diez.fill('dd01 dd02 dd03')
  await confirmar(page).click()
  await expect(page.getByRole('heading', { name: 'Depósito registrado' })).toBeVisible()
  expect(cuerpos).toHaveLength(1)
  expect(cuerpos[0].piezas).toEqual(expect.arrayContaining([
    { idDenominacion: 9, cantidadDeclarada: 1, series: ['CC01'] },
    { idDenominacion: 2, cantidadDeclarada: 3, series: ['DD01', 'DD02', 'DD03'] },
  ]))
  expect(cuerpos[0].piezas).toHaveLength(2)
})

test('sin política no pide series ni envía piezas', async ({ page }) => {
  const { cuerpos } = await simularSeries(page, {})
  await revisarDeposito(page, '200', { 12: 2 })
  await expect(page.getByText('Series de billetes')).toHaveCount(0)
  await confirmar(page).click()
  await expect(page.getByRole('heading', { name: 'Depósito registrado' })).toBeVisible()
  expect(cuerpos[0]).not.toHaveProperty('piezas')
})

test('autorización monetaria: las series viajan en la solicitud y la recuperación repite el mismo cuerpo', async ({ page }) => {
  const { cuerpos } = await simularSeries(page, {
    politica: [12], requiereAutorizacion: true, envios: [aceptada],
  })
  await revisarDeposito(page, '100', { 12: 1 })
  await seriesDe(page, /1 serie$/).fill('ee01')
  await confirmar(page).click()
  await expect(page.getByText('Solicitud #7 · Pendiente')).toBeVisible()
  // Aceptada no es aplicada: sin comprobante y sin cambiar las series de la solicitud
  await expect(page.getByText(comprobante.numeroComprobante)).toHaveCount(0)
  await expect(seriesDe(page, /1 serie$/)).toBeDisabled()
  await page.getByRole('button', { name: 'Consultar aprobación' }).click()
  await expect(page.getByRole('button', { name: 'Consultar aprobación' })).toBeEnabled()
  await expect(page.getByText(comprobante.numeroComprobante)).toHaveCount(0)
  await page.getByRole('button', { name: 'Consultar aprobación' }).click()
  await expect(page.getByRole('heading', { name: 'Depósito registrado' })).toBeVisible()
  expect(cuerpos).toHaveLength(2)
  expect(cuerpos[1]).toEqual(cuerpos[0])
  expect(cuerpos[0].piezas).toEqual([{ idDenominacion: 12, cantidadDeclarada: 1, series: ['EE01'] }])
  await expect(page.getByRole('button', { name: 'Guardar series' })).toHaveCount(0)
})

test('si la política cambia durante la aprobación, la solicitud Fallida no muestra comprobante y pide un depósito nuevo', async ({ page }) => {
  const { cuerpos, prevalidaciones } = await simularSeries(page, {
    politica: [12], requiereAutorizacion: true,
    envios: [aceptada, aceptada],
    estadoFinalSolicitud: { estado: 'Fallida', codigoError: 'SERIES_EFECTIVO_NO_COINCIDEN' },
  })
  await revisarDeposito(page, '100', { 12: 1 })
  await seriesDe(page, /1 serie$/).fill('FF01')
  await confirmar(page).click()
  await page.getByRole('button', { name: 'Consultar aprobación' }).click()
  await expect(page.getByRole('button', { name: 'Consultar aprobación' })).toBeEnabled()
  await page.getByRole('button', { name: 'Consultar aprobación' }).click()
  await expect(page.getByText('Solicitud #7 · Fallida')).toBeVisible()
  await expect(page.getByText(/Cambiaron los billetes que requieren registrar su serie.*El depósito no se registró: haz uno nuevo/)).toBeVisible()
  await expect(page.getByText(comprobante.numeroComprobante)).toHaveCount(0)
  expect(cuerpos).toHaveLength(1)
  // El depósito nuevo se prevalida otra vez y lleva otro registroUnico
  await page.getByRole('button', { name: 'Nuevo depósito' }).click()
  await revisarDeposito(page, '100', { 12: 1 })
  expect(prevalidaciones).toHaveLength(2)
  await seriesDe(page, /1 serie$/).fill('FF01')
  await confirmar(page).click()
  await expect(page.getByText('Solicitud #7 · Pendiente')).toBeVisible()
  expect(cuerpos[1].registroUnico).not.toBe(cuerpos[0].registroUnico)
})

test('un rechazo por cambio de política en el envío es definitivo y obliga a volver a prevalidar', async ({ page }) => {
  const { cuerpos, prevalidaciones } = await simularSeries(page, {
    politica: [12],
    envios: [{ status: 409, json: { status: 409, code: 'SERIES_EFECTIVO_NO_COINCIDEN', detail: 'Indique una serie distinta por cada billete que la requiera en el desglose.' } }],
  })
  await revisarDeposito(page, '100', { 12: 1 })
  await seriesDe(page, /1 serie$/).fill('GG01')
  await confirmar(page).click()
  await expect(page.getByText(/Registra una serie distinta por cada billete que la requiere; la operación no se registró\. Vuelve a editar/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reintentar envío' })).toHaveCount(0)
  await expect(page.getByText(comprobante.numeroComprobante)).toHaveCount(0)
  await expect(seriesDe(page, /1 serie$/)).toBeDisabled()
  await page.getByRole('button', { name: 'Volver a editar' }).click()
  await page.getByRole('button', { name: 'Revisar depósito' }).click()
  await expect(seriesDe(page, /1 serie$/)).toHaveValue('')
  expect(prevalidaciones).toHaveLength(2)
  await seriesDe(page, /1 serie$/).fill('GG01')
  await confirmar(page).click()
  await expect(page.getByRole('heading', { name: 'Depósito registrado' })).toBeVisible()
  expect(cuerpos).toHaveLength(2)
  expect(cuerpos[1].registroUnico).not.toBe(cuerpos[0].registroUnico)
})

test('un 400 sobre las series las marca y permite corregirlas antes de reenviar', async ({ page }) => {
  const { cuerpos } = await simularSeries(page, {
    politica: [12],
    envios: [{ status: 400, json: { status: 400, code: 'DATOS_INVALIDOS', detail: 'Datos inválidos.', errors: [{ field: 'piezas.0.series.1', message: 'Formato' }] } }],
  })
  await revisarDeposito(page, '200', { 12: 2 })
  await seriesDe(page, /2 series$/).fill('HH01 HH02')
  await confirmar(page).click()
  await expect(page.getByText('Corrige las series marcadas y vuelve a confirmar.')).toBeVisible()
  await expect(seriesDe(page, /2 series$/)).toHaveAttribute('aria-invalid', 'true')
  await expect(seriesDe(page, /2 series$/)).toBeEnabled()
  await seriesDe(page, /2 series$/).fill('HH01 HH03')
  await expect(page.getByText('Corrige las series marcadas y vuelve a confirmar.')).toHaveCount(0)
  await confirmar(page).click()
  await expect(page.getByRole('heading', { name: 'Depósito registrado' })).toBeVisible()
  // Un 400 no registra nada: se reenvía con el mismo registroUnico y las series corregidas
  expect(cuerpos[1].registroUnico).toBe(cuerpos[0].registroUnico)
  expect(cuerpos[1].piezas).toEqual([{ idDenominacion: 12, cantidadDeclarada: 2, series: ['HH01', 'HH03'] }])
})

// Regresión del retiro (E7-04): comparte con el depósito el cierre de la confirmación y la consulta de la solicitud
async function simularRetiro(page: Page, envios: ({ status: number; json: unknown } | 'abortar')[], estadoFinal: Record<string, unknown> = { estado: 'Ejecutada' }) {
  const cuerpos: Record<string, unknown>[] = []
  let consultas = 0
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const recurso = new URL(request.url()).pathname.replace('/api/v1', '')
    const comun = respuestaVentanilla(recurso)
    if (comun) return route.fulfill({ json: comun })
    switch (recurso) {
      case '/cuentas/busqueda':
        expect(request.postDataJSON()).not.toHaveProperty('idAgencia')
        return route.fulfill({ json: { items: [{ ...cuenta, estado: 'ACTIVA', idAgencia: '002', nombreTitular: undefined }], total: 1, page: 1, pageSize: 2 } })
      case '/cuentas/501':
        throw new Error('El retiro interagencia debe usar el resumen de la búsqueda')
      case '/cuentas/501/autorizados':
        return route.fulfill({ status: 404, json: { code: 'CUENTA_NO_ENCONTRADA' } })
      case '/caja/jornadas/55/operaciones/prevalidacion': {
        const datos = request.postDataJSON()
        expect(datos).toMatchObject({ tipo: 'Retiro', monto: 20 })
        expect(datos).not.toHaveProperty('piezas')
        return route.fulfill({ json: { tipo: 'Retiro', monto: 20, comision: 0.5, total: 20.5, requiereAutorizacion: envios[0] !== 'abortar', saldoDisponible: 100 } })
      }
      case '/caja/jornadas/55/retiros': {
        cuerpos.push(request.postDataJSON())
        const respuesta = envios[cuerpos.length - 1]
        if (respuesta === 'abortar') return route.abort('failed')
        if (respuesta) return route.fulfill(respuesta)
        return route.fulfill({ status: 200, json: { ...comprobante, comision: 0.5, saldoDisponible: 79.5 } })
      }
      case '/caja/solicitudes/7':
        consultas += 1
        return route.fulfill({ json: { idSolicitud: 7, comentario: null, ...(consultas === 1 ? { estado: 'Pendiente' } : estadoFinal) } })
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })
  return cuerpos
}

async function revisarRetiro(page: Page) {
  await buscarCuenta(page, 'retiro', true)
  await page.getByLabel('Documento revisado').selectOption('CED')
  await page.getByLabel('Número de documento').fill('TEST000123')
  await page.getByLabel('Monto del retiro').fill('20')
  await page.locator('#cantidad-d2').fill('2')
  await page.getByRole('button', { name: 'Revisar retiro' }).click()
}

test('retiro interagencia: confirma sin pedir series y reintenta un envío incierto con el mismo cuerpo', async ({ page }) => {
  const cuerpos = await simularRetiro(page, ['abortar'])
  await revisarRetiro(page)
  await expect(page.getByText('Series de billetes')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Confirmar retiro' })).toBeEnabled()
  await page.getByRole('button', { name: 'Confirmar retiro' }).click()
  await expect(page.getByRole('button', { name: 'Reintentar envío' })).toBeVisible()
  await expect(page.getByText('Retiro registrado')).toHaveCount(0)
  await page.getByRole('button', { name: 'Reintentar envío' }).click()
  await expect(page.getByText('Retiro registrado')).toBeVisible()
  expect(cuerpos).toHaveLength(2)
  expect(cuerpos[1]).toEqual(cuerpos[0])
  expect(cuerpos[0].idCuenta).toBe(cuenta.idCuenta)
  expect(cuerpos[0]).not.toHaveProperty('piezas')
})

test('retiro: la aprobación ejecutada recupera el comprobante y una Fallida no muestra éxito', async ({ page }) => {
  const aceptado = { status: 202, json: { idSolicitud: 7, estado: 'Pendiente', requiereAprobacion: true } }
  const cuerpos = await simularRetiro(page, [aceptado], { estado: 'Fallida', codigoError: 'FONDOS_INSUFICIENTES' })
  await revisarRetiro(page)
  await expect(page.getByText('El monto requiere aprobación de un supervisor.')).toBeVisible()
  await page.getByRole('button', { name: 'Confirmar retiro' }).click()
  await expect(page.getByText('Solicitud #7 · Pendiente')).toBeVisible()
  await page.getByRole('button', { name: 'Consultar aprobación' }).click()
  await expect(page.getByRole('button', { name: 'Consultar aprobación' })).toBeEnabled()
  await page.getByRole('button', { name: 'Consultar aprobación' }).click()
  await expect(page.getByText('Solicitud #7 · Fallida')).toBeVisible()
  // El mensaje de series es solo para SERIES_EFECTIVO_NO_COINCIDEN, y solo en ingresos
  await expect(page.getByText(/billetes que requieren registrar su serie/)).toHaveCount(0)
  await expect(page.getByText('Retiro registrado')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Nuevo retiro' })).toBeVisible()
  expect(cuerpos).toHaveLength(1)
})
