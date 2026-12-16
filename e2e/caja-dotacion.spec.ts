import { expect, test, type Page } from '@playwright/test'

import { captura, prepararVista, VISTAS } from './vistas-capturas'

/*
 * Dotación inicial con respuestas simuladas según el contrato de develop (CAJ-07). No sustituye la prueba
 * con sesiones reales: verifica cómo la interfaz presenta el mínimo de apertura, los rechazos definitivos y
 * las solicitudes asignadas a otro supervisor, con y sin `asignadaAMi`.
 */

const agencia = { idAgencia: '001', codigo: 'Quito Centro', nombre: 'Quito Centro', estado: 'A', principal: true }
const cajas = [
  { idCajaFisica: 18, idAgencia: '001', codigoCaja: 'VEN-01', estado: true, limiteEfectivoCaja: 8000, montoMinimoApertura: 5000 },
  { idCajaFisica: 20, idAgencia: '001', codigoCaja: 'VEN-03', estado: true, limiteEfectivoCaja: 8000, montoMinimoApertura: 5000 },
]
const jornada = {
  idJornadaCaja: 55, idUsuario: 4, idCajaFisica: 18, idAgencia: '001', estado: 'ABIERTA',
  fechaHoraApertura: '2026-12-14T08:30:00-05:00', fechaHoraCierre: null, dineroInicial: 0,
}
const otraJornada = { ...jornada, idJornadaCaja: 56, idUsuario: 6, idCajaFisica: 20 }
const denominaciones = [
  { idDenominacion: 1, tipoPieza: 'Billete', valor: 100, descripcion: 'Billete de 100' },
  { idDenominacion: 2, tipoPieza: 'Billete', valor: 20, descripcion: 'Billete de 20' },
]
const boveda = {
  idBoveda: 4, codigoBoveda: 'BOV-01', tipoBoveda: 'Principal', idAgencia: '001', estado: 'A',
  denominaciones: [{ idDenominacion: 1, cantidadActual: 100 }, { idDenominacion: 2, cantidadActual: 200 }],
}
/** Sin `asignadaAMi` en el mapa, la solicitud llega como la devolvía el backend anterior */
type Asignacion = Partial<Record<number, boolean>>

const solicitud = (idSolicitud: number, idJornada: number, autorizadoPor: number, asignacion: Asignacion = {}) => ({
  idSolicitud, idJornada, idBoveda: 4, autorizadoPor, fechaSolicitud: '2026-12-14T08:40:00-05:00', tipoDotacion: 'INICIAL',
  desglose: [{ idDenominacion: 1, cantidad: 50 }], monto: 5000, observacion: null, estado: 'PENDIENTE',
  ...(idSolicitud in asignacion ? { asignadaAMi: asignacion[idSolicitud] } : {}),
})

type Rechazo = 'insuficiente' | 'configuracion'

async function preparar(page: Page, roles: string[], rechazo?: Rechazo, asignacion: Asignacion = {}) {
  const envios: unknown[] = []
  const resoluciones: string[] = []
  const consultas = { bandeja: 0 }
  await page.route('**/api/v1/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const recurso = url.pathname.replace('/api/v1', '')
    switch (recurso) {
      case '/institucion':
        return route.fulfill({ json: { nombre: 'EnquoCoop', logoUrl: null, sitioWeb: null, origen: 'ENTORNO' } })
      case '/auth/me':
        return route.fulfill({ json: { idUsuario: 'usuario_qa', nombre: 'Operador de prueba', email: 'operador@example.invalid', roles, permisos: [], idOrganizacion: null, idAgencia: '001' } })
      case '/auth/agencias':
        return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false, agenciaEsMatriz: true } })
      case '/aprobaciones/accesos':
        return route.fulfill({ json: { puedeVer: false, puedeSolicitar: false, pendientesParaMi: 0, diasResaltar: 5 } })
      case '/catalogos/denominaciones':
        return route.fulfill({ json: denominaciones })
      case '/caja/cajas-fisicas':
        return route.fulfill({ json: cajas })
      case '/boveda/bovedas':
        return route.fulfill({ json: [boveda] })
      case '/caja/jornadas':
        return route.fulfill({ json: { items: [jornada, otraJornada], total: 2, page: 1, pageSize: 100 } })
      case '/caja/jornadas/actual':
        return route.fulfill({ json: { ...jornada, montoMinimoApertura: 5000 } })
      case '/caja/jornadas/55/dotaciones':
        return route.fulfill({ json: [] })
      case '/caja/jornadas/55/movimientos':
        return route.fulfill({ json: { items: [], page: 1, pageSize: 10, total: 0 } })
      case '/caja/jornadas/55/autorizadores-dotacion':
        return route.fulfill({ json: [{ idUsuario: 9, nombreCompleto: 'Supervisora de prueba' }] })
      case '/caja/jornadas/55/solicitudes-dotacion':
        if (request.method() === 'GET') {
          consultas.bandeja += 1
          return route.fulfill({ json: roles.includes('SUPERVISOR') ? [solicitud(31, 55, 9, asignacion)] : [] })
        }
        envios.push(request.postDataJSON())
        if (rechazo === 'configuracion') {
          return route.fulfill({ status: 503, json: { code: 'CONFIGURACION_INCOMPLETA', detail: 'El monto mínimo de apertura supera el límite de efectivo de la caja.' } })
        }
        return route.fulfill({ status: 409, json: { code: 'DOTACION_INICIAL_INSUFICIENTE', detail: 'La dotación inicial no alcanza el monto mínimo de apertura.', montoRequerido: '5000.00' } })
      case '/caja/jornadas/56/solicitudes-dotacion':
        return route.fulfill({ json: [solicitud(32, 56, 12, asignacion)] })
      case '/caja/solicitudes-dotacion/32/confirmacion':
      case '/caja/solicitudes-dotacion/32/rechazo':
        resoluciones.push(recurso)
        return route.fulfill({ status: 403, json: { code: 'AUTORIZADOR_NO_ASIGNADO', detail: 'La solicitud está asignada a otro autorizador.' } })
      case '/caja/solicitudes-dotacion/31/confirmacion':
        resoluciones.push(recurso)
        return route.fulfill({ status: 403, json: { code: 'AUTORIZADOR_NO_VALIDO', detail: 'El autorizador ya no está habilitado en la agencia.' } })
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })
  return { envios, resoluciones, consultas }
}

async function abrirSolicitud(page: Page) {
  await page.goto('/caja')
  await page.getByRole('button', { name: 'Solicitar dotación' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Solicitar dotación' })
  await expect(dialogo).toBeVisible()
  await dialogo.getByLabel('Bóveda que entrega').selectOption('4')
  await dialogo.getByLabel('Autorizador que confirma').selectOption('9')
  return dialogo
}

test('la dotación inicial muestra el mínimo de apertura y el monto que exige el backend', async ({ page }) => {
  const { envios } = await preparar(page, ['CAJERO'], 'insuficiente')
  const dialogo = await abrirSolicitud(page)
  await expect(dialogo.getByText(/El monto mínimo de apertura de tu agencia es/)).toContainText('5.000,00')

  await dialogo.locator('#cantidad-d1').fill('10')
  const aviso = dialogo.getByRole('note').filter({ hasText: 'no alcanza el monto mínimo de apertura' })
  await expect(aviso).toBeVisible()
  await dialogo.locator('#cantidad-d1').fill('50')
  await expect(aviso).toHaveCount(0)
  await dialogo.locator('#cantidad-d1').fill('10')

  await page.getByRole('button', { name: 'Enviar solicitud' }).click()
  await expect(dialogo.getByText(/no alcanza el monto mínimo de apertura de tu agencia\. El mínimo es/)).toContainText('5.000,00')
  expect(envios).toHaveLength(1)
})

test('CONFIGURACION_INCOMPLETA se presenta como rechazo definitivo, sin reintentos', async ({ page }) => {
  const { envios } = await preparar(page, ['CAJERO'], 'configuracion')
  const dialogo = await abrirSolicitud(page)
  await dialogo.locator('#cantidad-d1').fill('50')
  await page.getByRole('button', { name: 'Enviar solicitud' }).click()
  await expect(dialogo.getByText('Falta completar una configuración de caja y la operación no se registró.', { exact: false })).toBeVisible()
  await expect(dialogo.getByText(/No pudimos confirmar si la solicitud se envió/)).toHaveCount(0)
  expect(envios).toHaveLength(1)
})

test('la bandeja marca la solicitud asignada a otro supervisor y no ofrece resolverla otra vez', async ({ page }) => {
  const { resoluciones } = await preparar(page, ['SUPERVISOR'])
  await page.goto('/caja/dotaciones')
  await expect(page.getByText('Solo puedes resolver las que el cajero te asignó.', { exact: false })).toBeVisible()
  const propia = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: /VEN-01/ }) })
  const ajena = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: /VEN-03/ }) })

  await ajena.getByRole('button', { name: 'Confirmar entrega' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar entrega' }).click()
  await expect(page.getByText('Esta solicitud la debe resolver el supervisor que eligió el cajero.')).toBeVisible()

  await expect(ajena.getByText('La resuelve otro supervisor')).toBeVisible()
  await expect(ajena.getByRole('button', { name: 'Confirmar entrega' })).toHaveCount(0)
  await expect(ajena.getByRole('button', { name: 'Rechazar' })).toHaveCount(0)
  // Las demás conservan sus acciones: no se deduce nada sobre ellas
  await expect(propia.getByRole('button', { name: 'Confirmar entrega' })).toBeEnabled()
  expect(resoluciones).toEqual(['/caja/solicitudes-dotacion/32/confirmacion'])
})

test('con asignadaAMi la bandeja ofrece resolver solo las solicitudes asignadas a la sesión', async ({ page }) => {
  const { resoluciones } = await preparar(page, ['SUPERVISOR'], undefined, { 31: true, 32: false })
  await page.goto('/caja/dotaciones')
  const asignada = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: /VEN-01/ }) })
  const noAsignada = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: /VEN-03/ }) })

  await expect(asignada.getByRole('button', { name: 'Confirmar entrega' })).toBeEnabled()
  await expect(asignada.getByRole('button', { name: 'Rechazar' })).toBeEnabled()
  // La solicitud no asignada se sigue mostrando, como información y sin acciones
  await expect(noAsignada.getByText('La resuelve otro supervisor')).toBeVisible()
  await expect(noAsignada.getByText(/No está asignada a ti/)).toBeVisible()
  await expect(noAsignada.getByRole('button')).toHaveCount(0)
  expect(resoluciones).toEqual([])
})

test('un 403 aunque asignadaAMi sea true se informa y vuelve a pedir la lista, sin reintentar', async ({ page }) => {
  const { resoluciones, consultas } = await preparar(page, ['SUPERVISOR'], undefined, { 31: true, 32: false })
  await page.goto('/caja/dotaciones')
  const asignada = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: /VEN-01/ }) })
  await asignada.getByRole('button', { name: 'Confirmar entrega' }).click()
  const antes = consultas.bandeja
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar entrega' }).click()

  await expect(page.getByText(/Ya no estás habilitado para resolver dotaciones/)).toBeVisible()
  await expect.poll(() => consultas.bandeja).toBeGreaterThan(antes)
  // El indicador no se convierte en permiso: la decisión fue del backend y no se reintenta sola
  expect(resoluciones).toEqual(['/caja/solicitudes-dotacion/31/confirmacion'])
  await expect(page.getByText(/Entrega confirmada/)).toHaveCount(0)
})

/** CAJ-03 con E1-04 como única fuente de la asignación (fix/e104-asignacion-caja-institucional) */
for (const [codigo, detalle, mensaje] of [
  ['AGENCIA_NO_ACTIVA', 'La agencia de la caja no está activa.', 'No puedes abrir la ventanilla porque su agencia está inactiva. Avisa a tu supervisor.'],
  ['CAJERO_NO_ASIGNADO_A_AGENCIA', 'La caja no pertenece a su agencia principal vigente.', /no es de tu agencia principal vigente/],
] as const) {
  test(`la apertura rechazada con ${codigo} se explica y no abre la jornada`, async ({ page }) => {
    await preparar(page, ['CAJERO'])
    const aperturas: unknown[] = []
    await page.route('**/api/v1/caja/jornadas**', route => {
      const request = route.request()
      const recurso = new URL(request.url()).pathname.replace('/api/v1', '')
      if (recurso === '/caja/jornadas/actual') {
        return route.fulfill({ status: 404, json: { code: 'SIN_JORNADA_ABIERTA', detail: 'No tiene una jornada abierta.' } })
      }
      if (recurso === '/caja/jornadas' && request.method() === 'POST') {
        aperturas.push(request.postDataJSON())
        return route.fulfill({ status: 409, json: { code: codigo, detail: detalle } })
      }
      return route.fallback()
    })
    await page.goto('/caja')
    const formulario = page.getByRole('form', { name: 'Abrir jornada' })
    await formulario.getByLabel('Ventanilla').selectOption('18')
    await formulario.getByRole('button', { name: 'Abrir jornada' }).click()
    await expect(formulario.getByText(mensaje)).toBeVisible()
    await expect(formulario.getByText(detalle)).toHaveCount(0)
    // Un 409 es un rechazo definitivo: no se reintenta solo y la jornada sigue sin abrir
    expect(aperturas).toHaveLength(1)
    await expect(formulario.getByRole('button', { name: 'Abrir jornada' })).toBeEnabled()
    await expect(page.getByRole('button', { name: 'Solicitar dotación' })).toHaveCount(0)
  })
}

for (const [serie, tema, width, height] of VISTAS) {
  test(`revisión visual de la dotación en ${serie}`, async ({ page }, info) => {
    await prepararVista(page, tema, width, height)
    await preparar(page, ['CAJERO'], 'insuficiente')
    const dialogo = await abrirSolicitud(page)
    await dialogo.locator('#cantidad-d1').fill('10')
    await page.getByRole('button', { name: 'Enviar solicitud' }).click()
    await expect(dialogo.getByText(/El mínimo es/)).toBeVisible()
    await dialogo.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)))
    await captura(page, info, 'caja-dotacion-capturas', `solicitud-${serie}`)

    await page.unroute('**/api/v1/**')
    await preparar(page, ['SUPERVISOR'])
    await page.goto('/caja/dotaciones')
    const ajena = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: /VEN-03/ }) })
    await ajena.getByRole('button', { name: 'Confirmar entrega' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Confirmar entrega' }).click()
    await expect(ajena.getByText('La resuelve otro supervisor')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await captura(page, info, 'caja-dotacion-capturas', `bandeja-${serie}`)
  })
}
