import { expect, test, type Page } from '@playwright/test'

const solicitud = {
  idSolicitudMovimiento: 31,
  idBoveda: 1,
  idBovedaContraparte: 2,
  idAgencia: '001',
  idAgenciaDestino: '002',
  tipoMovimiento: 'Traslado',
  monto: 20,
  fechaSolicitud: '2026-12-17T15:00:00-05:00',
  estado: 'DESPACHADO',
  desglose: [{ idDenominacion: 1, cantidad: 1, valorUnitario: 20 }],
}

const denominaciones = [
  { idDenominacion: 1, tipoPieza: 'Billete', valor: 20, descripcion: 'Billete de 20' },
  { idDenominacion: 2, tipoPieza: 'Billete', valor: 10, descripcion: 'Billete de 10' },
]

async function abrir(page: Page, accion: 'recepcion' | 'devolucion', servidorExigeActa = false) {
  const idAgencia = accion === 'recepcion' ? '002' : '001'
  const agencia = { idAgencia, codigo: idAgencia, nombre: `Agencia ${idAgencia}`, estado: 'A', principal: true }
  const titulo = accion === 'recepcion' ? 'Confirmar recepción' : 'Confirmar retorno'
  const envios: unknown[] = []
  let estado = solicitud.estado

  await page.route('**/api/v1/**', async route => {
    switch (new URL(route.request().url()).pathname) {
      case '/api/v1/institucion':
        return route.fulfill({ json: { nombre: 'EnquoCoop', logoUrl: null, sitioWeb: null, origen: 'ENTORNO' } })
      case '/api/v1/auth/me':
        return route.fulfill({ json: { idUsuario: 'supervisor_qa', nombre: 'Supervisor de prueba', email: 'operador@example.invalid', roles: ['SUPERVISOR'], permisos: [], idOrganizacion: null, idAgencia } })
      case '/api/v1/auth/agencias':
        return route.fulfill({ json: { idAgencia, idAgenciaPrincipal: idAgencia, agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false, agenciaEsMatriz: true } })
      case '/api/v1/aprobaciones/accesos':
        return route.fulfill({ json: { puedeVer: false, puedeSolicitar: false, pendientesParaMi: 0, diasResaltar: 5 } })
      case '/api/v1/catalogos/denominaciones':
        return route.fulfill({ json: denominaciones })
      case '/api/v1/boveda/bovedas':
        return route.fulfill({ json: [] })
      case '/api/v1/boveda/solicitudes-movimiento/31':
        return route.fulfill({ json: { ...solicitud, estado } })
      case `/api/v1/boveda/solicitudes-movimiento/31/${accion}`: {
        const datos = route.request().postDataJSON()
        envios.push(datos)
        if (servidorExigeActa && !datos.actaNovedad) {
          return route.fulfill({ status: 422, json: { code: 'ACTA_NOVEDAD_REQUERIDA', detail: 'Indique el acta que respalda la diferencia o devolución.' } })
        }
        estado = accion === 'recepcion' ? 'RECIBIDO' : 'DEVUELTO'
        return route.fulfill({ json: { ...solicitud, estado } })
      }
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })

  await page.goto('/bovedas/solicitudes/31')
  await page.getByRole('button', { name: titulo }).click()
  const dialogo = page.getByRole('dialog', { name: new RegExp(titulo) })
  const confirmar = dialogo.getByRole('button', { name: titulo })
  await expect(confirmar).toBeEnabled()
  return { dialogo, confirmar, envios, acta: dialogo.getByLabel('Acta de novedad') }
}

test('pide acta si cambia el desglose y la omite cuando se corrige el conteo', async ({ page }) => {
  const { dialogo, confirmar, envios, acta } = await abrir(page, 'recepcion')
  await expect(acta).toHaveCount(0)
  await dialogo.locator('#cantidad-d2').fill('2')
  await expect(acta).toBeVisible()
  await confirmar.click()
  await expect(dialogo.getByText('Ingresa la referencia requerida.')).toBeVisible()
  expect(envios).toHaveLength(0)

  await acta.fill('ACTA-31')
  await dialogo.locator('#cantidad-d2').fill('')
  await dialogo.locator('#cantidad-d1').fill('1')
  await expect(acta).toHaveCount(0)
  await confirmar.click()
  await expect(dialogo).toBeHidden()
  expect(envios).toEqual([{ desglose: [{ idDenominacion: 1, cantidad: 1 }] }])
})

test('muestra el acta si el servidor detecta una diferencia', async ({ page }) => {
  const { dialogo, confirmar, envios, acta } = await abrir(page, 'recepcion', true)
  await dialogo.locator('#cantidad-d1').fill('1')
  await confirmar.click()
  await expect(acta).toBeVisible()
  await acta.fill('ACTA-31')
  await confirmar.click()
  await expect(dialogo).toBeHidden()
  expect(envios[1]).toEqual({ desglose: [{ idDenominacion: 1, cantidad: 1 }], actaNovedad: 'ACTA-31' })
})

test('exige el acta al retornar aunque el efectivo contado coincida', async ({ page }) => {
  const { dialogo, confirmar, envios, acta } = await abrir(page, 'devolucion')
  await dialogo.locator('#cantidad-d1').fill('1')
  await expect(acta).toBeVisible()
  await confirmar.click()
  await expect(dialogo.getByText('Ingresa la referencia requerida.')).toBeVisible()
  expect(envios).toHaveLength(0)

  await acta.fill('RET-31')
  await confirmar.click()
  await expect(dialogo).toBeHidden()
  expect(envios).toEqual([{ desglose: [{ idDenominacion: 1, cantidad: 1 }], actaNovedad: 'RET-31' }])
})
