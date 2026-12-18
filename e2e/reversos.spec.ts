import { expect, test, type Page } from '@playwright/test'

/*
 * E7-08 (#405) · Reverso de operaciones de ventanilla con respuestas simuladas del contrato de develop
 * (transacciones/router.py, TRX-03 → 202 y aprobación E0-08). No certifica nada contra Azure.
 */

const agencia = { idAgencia: '001', codigo: 'Quito Centro', nombre: 'Quito Centro', estado: 'A', principal: true }
const jornada = {
  idJornadaCaja: 55, idUsuario: 4, idCajaFisica: 18, idAgencia: '001', estado: 'ABIERTA',
  fechaHoraApertura: '2026-12-15T08:30:00-05:00', fechaHoraCierre: null, dineroInicial: 200,
}
const caja = { idCajaFisica: 18, idAgencia: '001', codigoCaja: 'VEN-01', estado: true, limiteEfectivoCaja: 5000, montoMinimoApertura: 200 }
const tipos = [
  { idTipoMovimientoCaja: 1, codigo: 'DEPOSITO', descripcion: 'Depósito', naturaleza: 'I', estado: true },
  { idTipoMovimientoCaja: 2, codigo: 'RETIRO', descripcion: 'Retiro', naturaleza: 'E', estado: true },
  { idTipoMovimientoCaja: 3, codigo: 'REVERSO_DEPOSITO', descripcion: 'Reverso de depósito', naturaleza: 'E', estado: true },
]
const movimiento = (idMovimientoCaja: number, idTransaccion: number, codigo: string, naturaleza: string, monto: number) => ({
  idMovimientoCaja, idTransaccion, idJornadaCaja: 55, idTipoMovimiento: null, codigoTipoMovimiento: codigo, naturaleza, monto,
  fechaHora: '2026-12-15T10:00:00-05:00', observacion: null, idAsientoContable: null,
})
const movimientos = [
  movimiento(3, 92, 'REVERSO_DEPOSITO', 'E', 15),
  movimiento(2, 91, 'RETIRO', 'E', 30),
  movimiento(1, 90, 'DEPOSITO', 'I', 25),
]
const detalleBase = {
  numeroComprobante: 'VEN-001-0000093', registroUnico: 'ABC123', tipoOperacion: 'Normal', idCuenta: 501, idCuentaDestino: 602,
  idTarjeta: null, idCanal: 2, idTerminal: null, idAgencia: '001', idJornadaCaja: 40, idTransaccionRelacionada: null,
  codigoRespuesta: '00', estado: 'Completada', idFechaContable: 340, fechaHoraSistema: '2026-12-15T09:00:00-05:00', creadoPor: 4,
  movimientosCuenta: [], movimientosCaja: [], comisiones: [], asientos: [], persona: null, aprobacion: null, reverso: null, impresiones: null,
}
const transferencia = { ...detalleBase, idTransaccion: 93, tipoTransaccion: 'Transferencia_Enviada', monto: 40 }
const pagoCredito = { ...detalleBase, idTransaccion: 94, numeroComprobante: 'SIS-000094', tipoTransaccion: 'Pago_Credito', idCuentaDestino: null, monto: 60 }

interface Escenario {
  roles: string[]
  permisos: string[]
  /** La jornada tiene 11 operaciones: la página 2 trae un depósito más antiguo */
  conPaginas?: boolean
}

const depositoAntiguo = movimiento(0, 89, 'DEPOSITO', 'I', 50)

async function preparar(page: Page, { roles, permisos, conPaginas = false }: Escenario) {
  const solicitudes: { idTransaccion: number; body: unknown }[] = []
  const impresiones: number[] = []
  const paginas: number[] = []
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const recurso = new URL(request.url()).pathname.replace('/api/v1', '')
    const reverso = /^\/transacciones\/(\d+)\/reverso$/.exec(recurso)
    if (reverso) {
      expect(request.method()).toBe('POST')
      const idTransaccion = Number(reverso[1])
      solicitudes.push({ idTransaccion, body: request.postDataJSON() })
      if (idTransaccion === 91) {
        return route.fulfill({ status: 409, json: { code: 'REVERSO_NO_SOPORTADO', detail: 'El catálogo no permite reversar este tipo.' } })
      }
      return route.fulfill({ status: 202, json: { idSolicitud: 70 + solicitudes.length, estado: 'Pendiente', requiereAprobacion: true } })
    }
    const comprobante = /^\/transacciones\/(\d+)\/comprobante$/.exec(recurso)
    if (comprobante) {
      impresiones.push(Number(comprobante[1]))
      return route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.4\n%%EOF' })
    }
    switch (recurso) {
      case '/institucion':
        return route.fulfill({ json: { nombre: 'EnquoCoop', logoUrl: null, sitioWeb: null, origen: 'ENTORNO' } })
      case '/auth/me':
        return route.fulfill({ json: { idUsuario: 'qa', nombre: 'Operador QA', email: 'qa@example.invalid', roles, permisos, idOrganizacion: null, idAgencia: '001' } })
      case '/auth/agencias':
        return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false, agenciaEsMatriz: true } })
      case '/catalogos/agencias':
        return route.fulfill({ json: [{ ...agencia, tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito' }] })
      case '/catalogos/canales':
        return route.fulfill({ json: [{ idCanal: 2, codigoCanal: 'VENT', nombreCanal: 'Ventanilla', estado: 'A' }] })
      case '/catalogos/denominaciones':
        return route.fulfill({ json: [{ idDenominacion: 2, tipoPieza: 'Billete', valor: 10, descripcion: 'Diez dólares' }, { idDenominacion: 3, tipoPieza: 'Billete', valor: 5, descripcion: 'Cinco dólares' }] })
      case '/catalogos/tipos-movimiento-caja':
        return route.fulfill({ json: tipos })
      case '/aprobaciones/accesos':
        return route.fulfill({ json: { puedeVer: true, puedeSolicitar: true, pendientesParaMi: 0, diasResaltar: 5 } })
      case '/caja/cajas-fisicas':
        return route.fulfill({ json: [caja] })
      case '/caja/jornadas/actual':
        return route.fulfill({ json: jornada })
      case '/caja/jornadas/55/dotaciones':
        return route.fulfill({ json: [] })
      case '/caja/jornadas/55/movimientos': {
        const pagina = Number(new URL(request.url()).searchParams.get('page'))
        paginas.push(pagina)
        if (!conPaginas) return route.fulfill({ json: { items: movimientos, page: 1, pageSize: 10, total: movimientos.length } })
        return route.fulfill({ json: { items: pagina === 2 ? [depositoAntiguo] : movimientos, page: pagina, pageSize: 10, total: 11 } })
      }
      case '/transacciones':
        return route.fulfill({ json: { items: [transferencia, pagoCredito], page: 1, pageSize: 20, total: 2 } })
      case '/transacciones/93':
        return route.fulfill({ json: transferencia })
      case '/transacciones/94':
        return route.fulfill({ json: pagoCredito })
      case '/aprobaciones/71':
      case '/aprobaciones/72': {
        // fix/reverso-detalle-aprobador: la 71 trae el detalle; la 72 es anterior al cambio y no lo trae
        const detalle = recurso.endsWith('/71') ? {
          motivo: 'Depósito en la cuenta equivocada', tipoTransaccion: 'Deposito', numeroComprobante: 'DEP-QA-90', monto: '25.00',
          desglose: [{ idDenominacion: 2, valor: '10.00', cantidad: 2 }, { idDenominacion: 3, valor: '5.00', cantidad: 1 }],
        } : {}
        return route.fulfill({ json: {
          idSolicitud: Number(recurso.split('/').at(-1)), codigoTransaccion: 'TRX-REVERSAR', tipoObjetivo: 'Transaccion', idObjetivo: '90', idAgencia: '001',
          estado: 'Pendiente', fechaSolicitud: '2026-12-15T10:05:00-05:00', solicitante: { sujeto: 'qa', nombre: 'Operador QA', idInterno: 4 },
          resolutor: null, fechaResolucion: null, comentario: null, codigoError: null, puedeAprobar: false, puedeRechazar: false, puedeCancelar: true,
          antes: { estado: 'Completada' }, despues: { estado: 'Reversada', jornadaSolicitante: 55, ...detalle }, eventos: [],
        } })
      }
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })
  return { solicitudes, impresiones, paginas }
}

const operaciones = (page: Page) => page.getByRole('table', { name: 'Últimas operaciones de la jornada' })

test('el cajero pide el reverso de un depósito con las piezas que devuelve y lo sigue en Aprobaciones', async ({ page }) => {
  const { solicitudes, impresiones } = await preparar(page, { roles: ['CAJERO'], permisos: ['trx-reversar', 'trx-comprobante'] })
  await page.goto('/caja')
  const tabla = operaciones(page)
  await expect(tabla.getByRole('button', { name: /^Reversar/ })).toHaveCount(2)

  await tabla.getByRole('button', { name: 'Reversar depósito por $25,00' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Solicitar reverso' })
  await expect(dialogo.getByText('Depósito por $25,00 · Transacción 90')).toBeVisible()
  await expect(dialogo.getByRole('heading', { name: 'Efectivo que devuelves' })).toBeVisible()

  await dialogo.getByRole('button', { name: 'Solicitar reverso' }).click()
  await expect(dialogo.getByText('Escribe el motivo del reverso.')).toBeVisible()
  await expect(dialogo.getByText('Ingresa los billetes y monedas que devuelves al cliente.')).toBeVisible()

  await dialogo.getByLabel('Motivo del reverso').fill('  Depósito en la cuenta equivocada ')
  await dialogo.locator('#cantidad-d2').fill('2')
  await dialogo.getByRole('button', { name: 'Solicitar reverso' }).click()
  await expect(dialogo.getByText('El total del desglose debe ser el monto de la operación que se reversa.')).toBeVisible()
  expect(solicitudes).toHaveLength(0)

  await dialogo.locator('#cantidad-d3').fill('1')
  await dialogo.getByRole('button', { name: 'Solicitar reverso' }).click()
  await expect(dialogo.getByText('Solicitud #71 pendiente de aprobación.')).toBeVisible()
  expect(solicitudes).toEqual([{
    idTransaccion: 90,
    body: { motivo: 'Depósito en la cuenta equivocada', desglose: [{ idDenominacion: 2, cantidad: 2 }, { idDenominacion: 3, cantidad: 1 }] },
  }])

  await dialogo.getByRole('button', { name: 'Listo' }).click()
  // La original sigue Completada hasta la aprobación: no se ofrece otro reverso, sino el seguimiento
  await expect(tabla.getByRole('button', { name: 'Reversar depósito por $25,00' })).toHaveCount(0)
  await tabla.getByRole('link', { name: 'Reverso pendiente · Solicitud 71' }).click()
  await expect(page.getByRole('heading', { name: 'Solicitud #71' })).toBeVisible()
  await expect(page.getByText('Reverso de la transacción 90 · Agencia 001')).toBeVisible()
  await expect(page.getByRole('rowheader', { name: /Jornada de caja de quien lo solicita/ })).toBeVisible()
  await expect(page.getByRole('rowheader', { name: /Estado de la transacción/ })).toBeVisible()
  // Quien aprueba ve qué se reversa, por qué y con qué efectivo
  await expect(page.getByRole('row', { name: /Motivo del reverso.*Depósito en la cuenta equivocada/ })).toBeVisible()
  await expect(page.getByRole('row', { name: /Operación que se reversa.*Depósito/ })).toBeVisible()
  await expect(page.getByRole('row', { name: /Comprobante original.*DEP-QA-90/ })).toBeVisible()
  const desglose = page.getByRole('table', { name: 'Desglose del efectivo del reverso' })
  await expect(desglose.getByRole('row')).toHaveCount(3)
  await expect(desglose.getByRole('row', { name: /\$10,00\s+2\s+\$20,00/ })).toBeVisible()
  await expect(page.getByText(/Total del desglose: \$25,00/)).toBeVisible()
  await expect(page.getByText('Esta solicitud es anterior al detalle del reverso: no trae el motivo ni el desglose.')).toHaveCount(0)

  await page.goto('/aprobaciones/72')
  await expect(page.getByText('Esta solicitud es anterior al detalle del reverso: no trae el motivo ni el desglose.')).toBeVisible()
  await expect(page.getByRole('table', { name: 'Desglose del efectivo del reverso' })).toHaveCount(0)

  // Aprobado, el reverso aparece en la jornada con el comprobante del espejo
  await page.goto('/caja')
  const popup = page.waitForEvent('popup')
  await operaciones(page).getByRole('button', { name: 'Comprobante de reverso de depósito por −$15,00' }).click()
  await (await popup).close()
  expect(impresiones).toEqual([92])
})

test('las operaciones más antiguas de la jornada también se pueden reversar', async ({ page }) => {
  const { solicitudes, paginas } = await preparar(page, { roles: ['CAJERO'], permisos: ['trx-reversar'], conPaginas: true })
  await page.goto('/caja')
  await expect(page.getByText('Operaciones 1 a 10 de 11, de la más reciente a la más antigua.')).toBeVisible()
  await expect(operaciones(page).getByRole('button', { name: 'Reversar depósito por $50,00' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await expect(page.getByText('Operaciones 11 a 11 de 11, de la más reciente a la más antigua.')).toBeVisible()
  expect(paginas).toContain(2)

  await operaciones(page).getByRole('button', { name: 'Reversar depósito por $50,00' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Solicitar reverso' })
  await expect(dialogo.getByText('Depósito por $50,00 · Transacción 89')).toBeVisible()
  await dialogo.getByLabel('Motivo del reverso').fill('Depósito duplicado')
  await dialogo.locator('#cantidad-d2').fill('5')
  await dialogo.getByRole('button', { name: 'Solicitar reverso' }).click()
  await expect(dialogo.getByText('Solicitud #71 pendiente de aprobación.')).toBeVisible()
  expect(solicitudes).toEqual([{ idTransaccion: 89, body: { motivo: 'Depósito duplicado', desglose: [{ idDenominacion: 2, cantidad: 5 }] } }])
})

test('un retiro que no admite reverso muestra la causa del backend y deja pedirlo de nuevo', async ({ page }) => {
  const { solicitudes } = await preparar(page, { roles: ['CAJERO'], permisos: ['trx-reversar'] })
  await page.goto('/caja')
  await operaciones(page).getByRole('button', { name: 'Reversar retiro por $30,00' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Solicitar reverso' })
  await expect(dialogo.getByRole('heading', { name: 'Efectivo que recibes' })).toBeVisible()
  await dialogo.getByLabel('Motivo del reverso').fill('Retiro duplicado')
  await dialogo.locator('#cantidad-d2').fill('3')
  await dialogo.getByRole('button', { name: 'Solicitar reverso' }).click()
  await expect(dialogo.getByText('El catálogo no permite reversar este tipo.')).toBeVisible()
  await expect(dialogo.getByRole('button', { name: 'Solicitar reverso' })).toBeEnabled()
  expect(solicitudes).toEqual([{ idTransaccion: 91, body: { motivo: 'Retiro duplicado', desglose: [{ idDenominacion: 2, cantidad: 3 }] } }])
})

test('oculta el reverso cuando otra sesión ya lo ejecutó', async ({ page }) => {
  await preparar(page, { roles: ['CAJERO'], permisos: ['trx-reversar'] })
  await page.route('**/transacciones/91/reverso', route =>
    route.fulfill({ status: 409, json: { code: 'YA_REVERSADA', detail: 'Conflicto' } }))
  await page.goto('/caja')
  const accion = operaciones(page).getByRole('button', { name: 'Reversar retiro por $30,00' })
  await accion.click()
  const dialogo = page.getByRole('dialog', { name: 'Solicitar reverso' })
  await dialogo.getByLabel('Motivo del reverso').fill('Retiro duplicado')
  await dialogo.locator('#cantidad-d2').fill('3')
  await dialogo.getByRole('button', { name: 'Solicitar reverso' }).click()
  await expect(dialogo.getByText('Esta operación ya fue reversada.')).toBeVisible()
  await dialogo.getByRole('button', { name: 'Cerrar', exact: true }).first().click()
  await expect(accion).toHaveCount(0)
})

test('sin el permiso trx-reversar el cajero no ve la acción', async ({ page }) => {
  await preparar(page, { roles: ['CAJERO'], permisos: ['trx-comprobante'] })
  await page.goto('/caja')
  await expect(operaciones(page).getByRole('button', { name: /Comprobante de depósito/ })).toBeVisible()
  await expect(operaciones(page).getByRole('button', { name: /^Reversar/ })).toHaveCount(0)
})

test('el supervisor pide el reverso de una transferencia sin efectivo y conserva el reverso inmediato del pago de crédito', async ({ page }) => {
  const { solicitudes } = await preparar(page, { roles: ['SUPERVISOR'], permisos: ['trx-reversar'] })
  await page.goto('/transacciones')
  await page.getByRole('button', { name: 'VEN-001-0000093' }).click()
  const detalle = page.getByRole('dialog', { name: 'Transacción 93' })
  await detalle.getByRole('button', { name: 'Reversar' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Solicitar reverso' })
  await expect(dialogo.getByText('La transferencia se reversa entre las cuentas, sin efectivo.')).toBeVisible()
  await expect(dialogo.locator('#cantidad-d2')).toHaveCount(0)
  await dialogo.getByLabel('Motivo del reverso').fill('Destino equivocado')
  await dialogo.getByRole('button', { name: 'Solicitar reverso' }).click()
  await expect(dialogo.getByText('Solicitud #71 pendiente de aprobación.')).toBeVisible()
  expect(solicitudes).toEqual([{ idTransaccion: 93, body: { motivo: 'Destino equivocado' } }])
  await dialogo.getByRole('button', { name: 'Listo' }).click()
  await expect(detalle.getByRole('link', { name: 'Reverso pendiente · Solicitud 71' })).toBeVisible()
  await page.keyboard.press('Escape')

  // E9-09 · El pago de crédito sigue con el reverso inmediato del supervisor, sin desglose ni aprobación
  await page.getByRole('button', { name: 'SIS-000094' }).click()
  const credito = page.getByRole('dialog', { name: 'Transacción 94' })
  await credito.getByRole('button', { name: 'Reversar' }).click()
  await expect(credito.getByRole('button', { name: 'Confirmar reverso' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Solicitar reverso' })).toHaveCount(0)
})

test('si el pago ya se reversó en otra sesión no repite el reverso inmediato', async ({ page }) => {
  await preparar(page, { roles: ['SUPERVISOR'], permisos: ['trx-reversar'] })
  await page.route('**/transacciones/94/reverso', route => route.fulfill({
    status: 409, json: { code: 'TRANSACCION_YA_REVERSADA', detail: 'Conflicto', traceId: 'reverso-qa-94' },
  }))
  await page.goto('/transacciones')
  await page.getByRole('button', { name: 'SIS-000094' }).click()
  const detalle = page.getByRole('dialog', { name: 'Transacción 94' })
  await detalle.getByRole('button', { name: 'Reversar' }).click()
  await detalle.getByLabel('Motivo del reverso').fill('Pago duplicado')
  await detalle.getByRole('button', { name: 'Confirmar reverso' }).click()
  await expect(detalle.getByText('Esta transacción ya fue reversada.')).toBeVisible()
  await expect(detalle.getByText('reverso-qa-94')).toBeVisible()
  await expect(detalle.getByRole('button', { name: /Reversar|Confirmar reverso/ })).toHaveCount(0)
})
