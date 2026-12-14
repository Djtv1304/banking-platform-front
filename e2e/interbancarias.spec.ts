import { createHash } from 'node:crypto'
import path from 'node:path'
import { expect, test, type Page, type TestInfo } from '@playwright/test'

/*
 * SIMULADO: cada respuesta sigue Backend/app/modules/interbancarias/contratos.py y router.py (c10b6e52).
 * Comprueba permisos, agencia, banderas apagadas, 202 sin éxito prematuro, reintentos con la misma clave,
 * descarga íntegra del CSV y diseño en escritorio/móvil con tema claro y oscuro.
 */

const agencia = { idAgencia: '001', codigo: 'Quito Centro', nombre: 'Quito Centro', estado: 'A', principal: true }
const documento = {
  codigo: 'CED', nombre: 'Cédula', algoritmo: 'EC_CEDULA', patronCaracteres: 'DIGITOS', longitudMinima: 10, longitudMaxima: 10,
  aplicaNatural: true, aplicaJuridico: false, digitoVerificadorBloquea: true, requierePais: false, requiereVencimiento: false,
  permitePrincipal: true, accionAlVencer: 'Avisar', activo: true, version: '1',
}
const cuenta = { idCuenta: 501, numeroCuenta: '0010000501', idCliente: 8, idProducto: 1, idAgencia: '001', tipoCuenta: 'Ahorro', nombreTitular: 'Titular de prueba', estado: 'ACTIVA' }
const INTENCION = '8d3f1c2a-5b6e-4f70-9a81-2b3c4d5e6f70'
const CSV_LOTE = 'id_orden,institucion,cuenta_destino,monto\n15,B03,2200112233,1250.50\n'
const SHA_LOTE = createHash('sha256').update(CSV_LOTE).digest('hex')

const orden = (estado: string, extra: Record<string, unknown> = {}) => ({
  idOrden: 15, estado, idAgencia: '001', idInstitucion: 3, principal: '1250.50', fechaUtc: '2026-12-14T15:00:00', idTransaccion: 77,
  idSolicitud: 92, idLote: null, estadoResultado: null, estadoRecuperacion: null, estadoCancelacion: null, estadoReintegro: null,
  historial: [{ evento: 'TIB_ORDEN_ESTADO', estadoAnterior: null, estadoNuevo: 'Creada', fechaUtc: '2026-12-14T15:00:00', codigoMotivo: null }],
  ...extra,
})

interface Escenario {
  roles?: string[]
  permisos?: string[]
  sinAgencia?: boolean
  bandera?: 'apagada'
  alta?: 'incierta'
  ordenEstado?: string
  shaAlterado?: boolean
}

async function preparar(page: Page, e: Escenario = {}) {
  const roles = e.roles ?? ['CAJERO']
  const claves: string[] = []
  const cuerpos: unknown[] = []
  let consultasIntencion = 0
  let altas = 0
  let estadoOrden = e.ordenEstado ?? 'Creada'
  let resultado: string | null = null
  await page.route('**/api/v1/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const recurso = url.pathname.replace('/api/v1', '')
    const clave = req.headers()['idempotency-key']
    if (req.method() === 'POST' && clave) claves.push(clave)
    switch (recurso) {
      case '/institucion':
        return route.fulfill({ json: { nombre: 'EnquoCoop', logoUrl: null, sitioWeb: null, origen: 'ENTORNO' } })
      case '/auth/me':
        return route.fulfill({ json: { idUsuario: 'usuario_qa', nombre: 'Operador de prueba', email: 'operador@example.invalid', roles, permisos: e.permisos ?? [], idOrganizacion: null, idAgencia: e.sinAgencia ? null : '001' } })
      case '/auth/agencias':
        return route.fulfill({ json: { idAgencia: e.sinAgencia ? null : '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false, agenciaEsMatriz: true } })
      case '/catalogos/agencias':
        return route.fulfill({ json: [{ ...agencia, tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito' }] })
      case '/catalogos/tipos-documento':
        return route.fulfill({ json: [documento] })
      case '/aprobaciones/accesos':
        return route.fulfill({ json: { puedeVer: true, puedeSolicitar: true, pendientesParaMi: 0, diasResaltar: 5 } })
      case '/cuentas/busqueda':
        return route.fulfill({ json: { items: [cuenta], total: 1, page: 1, pageSize: 20 } })
      case '/interbancarias/instituciones':
        return route.fulfill({ json: [{ idInstitucion: 3, codigo: 'B03', nombre: 'Banco de prueba' }] })
      case '/interbancarias/ordenes':
        if (req.method() === 'GET') return route.fulfill({ json: [orden(estadoOrden)] })
        altas += 1
        cuerpos.push(req.postDataJSON())
        if (e.bandera === 'apagada') return route.fulfill({ status: 404, json: { codigo: 'FUNCION_NO_DISPONIBLE', detail: 'La funcion no esta disponible.' } })
        if (e.alta === 'incierta' && altas === 1) return route.abort('failed')
        return route.fulfill({ status: 202, json: { idIntencion: INTENCION, idOrden: null, idSolicitud: 91, estado: 'AutorizacionMonetaria', estadoTrabajo: 'Pendiente', estadoDecision: null } })
      case `/interbancarias/intenciones/${INTENCION}`:
        consultasIntencion += 1
        return route.fulfill({ json: consultasIntencion > 1
          ? { idIntencion: INTENCION, idOrden: 15, idSolicitud: 92, estado: 'OrdenCreada', estadoTrabajo: 'Pendiente', estadoDecision: null }
          : { idIntencion: INTENCION, idOrden: null, idSolicitud: 91, estado: 'AutorizacionMonetaria', estadoTrabajo: 'Pendiente', estadoDecision: null } })
      case '/interbancarias/ordenes/15':
        return route.fulfill({ json: orden(estadoOrden, estadoOrden === 'Enviada' ? { idLote: 4, estadoResultado: resultado } : {}) })
      case '/interbancarias/ordenes/15/cancelacion':
        expect(clave).toBeUndefined()
        return route.fulfill({ status: 202, json: { idOrden: 15, idTrabajo: 8 } })
      case '/interbancarias/ordenes/15/resultado':
        cuerpos.push(req.postDataJSON())
        resultado = 'Pendiente'
        return route.fulfill({ status: 202, json: { idOrden: 15, estado: 'Pendiente' } })
      case '/interbancarias/motivos-rechazo':
        return route.fulfill({ json: [{ codigo: 'R01', descripcion: 'Cuenta inexistente' }] })
      case '/interbancarias/lotes':
        cuerpos.push(req.postDataJSON())
        return route.fulfill({ json: { idLote: 4, idAgencia: '001', corte: '2026-12-14T20:00:00Z', versionFormato: 'TIB-SIM-1', cantidad: 1, montoTotal: '1250.50', sha256: SHA_LOTE } })
      case '/interbancarias/lotes/4/archivo':
        return route.fulfill({ body: CSV_LOTE, contentType: 'text/csv', headers: { 'Content-Disposition': 'attachment; filename="tib-sim-1-4.csv"', 'X-Content-SHA256': e.shaAlterado ? '0'.repeat(64) : SHA_LOTE } })
      case '/interbancarias/recibidas/lotes':
        expect(req.headers()['content-type']).toMatch(/^multipart\/form-data; boundary=/)
        expect(req.postData()).toContain('name="archivo"; filename="recibidas.csv"')
        expect(req.postData()).toContain('Content-Type: text/csv')
        return route.fulfill({ status: 202, json: { idLote: 30, estado: 'Pendiente', cantidad: 2, montoTotal: '15.20', sha256: 'b'.repeat(64), versionFormato: 'TIB-E-1', idSolicitud: 120, estadoAprobacion: null, estadoRecuperacion: 'Pendiente' } })
      case '/interbancarias/recibidas/lotes/30':
        return route.fulfill({ json: { idLote: 30, estado: 'Pendiente', cantidad: 2, montoTotal: '15.20', sha256: 'b'.repeat(64), versionFormato: 'TIB-E-1', idSolicitud: 120, estadoAprobacion: null, estadoRecuperacion: 'Pendiente' } })
      case '/interbancarias/recibidas':
        if (req.method() === 'POST') {
          cuerpos.push(req.postDataJSON())
          return route.fulfill({ status: 202, json: { idLote: 31, estado: 'Pendiente', cantidad: 1, montoTotal: '25.00', sha256: 'c'.repeat(64), versionFormato: 'TIB-E-1', idSolicitud: 121 } })
        }
        return route.fulfill({ json: [
          { idRecibida: 5, idLote: 30, numeroLinea: 1, monto: '15.00', estado: 'EnTransito', validacion: 'CUENTA_INACTIVA', motivo: 'Cuenta bloqueada' },
          { idRecibida: 6, idLote: 30, numeroLinea: 2, monto: '0.20', estado: 'Aplicada', validacion: 'OK', motivo: null },
        ].filter((p) => !url.searchParams.get('estado') || p.estado === url.searchParams.get('estado')) })
      case '/interbancarias/recibidas/5/devolucion':
        cuerpos.push(req.postDataJSON())
        return route.fulfill({ status: 202, json: { idResolucion: 9, idRecibida: 5, tipo: 'Devolucion', estado: 'Pendiente', idSolicitud: 130, estadoTrabajo: 'Pendiente' } })
      case '/interbancarias/recibidas/resoluciones/9':
        return route.fulfill({ json: { idResolucion: 9, idRecibida: 5, tipo: 'Devolucion', estado: 'Pendiente', idSolicitud: 130, estadoTrabajo: 'Pendiente' } })
      default:
        return route.fulfill({ status: 404, json: { codigo: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })
  return { claves, cuerpos, setEstadoOrden: (v: string) => { estadoOrden = v } }
}

async function elegir(page: Page, etiqueta: string, opcion: string) {
  await page.getByRole('combobox', { name: etiqueta }).click()
  await page.getByRole('option', { name: opcion }).click()
}

async function captura(page: Page, info: TestInfo, nombre: string) {
  await page.screenshot({ path: path.join(process.cwd(), 'test-results', 'interbancarias-capturas', `${nombre}.png`), fullPage: true })
  void info
}

const CREADOR = ['tib-orden-crear']

async function llenarOrden(page: Page) {
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Cuenta de origen').fill('0010000501')
  await dialogo.getByRole('button', { name: 'Buscar' }).click()
  await expect(dialogo.getByText('Titular de prueba')).toBeVisible()
  await elegir(page, 'Institución financiera de destino', 'B03 · Banco de prueba')
  await dialogo.getByLabel('Cuenta de destino', { exact: true }).fill('2200112233')
  await dialogo.getByLabel('Tipo de cuenta de destino').fill('AHORRO')
  await dialogo.getByLabel('Nombre del beneficiario').fill('Beneficiaria de prueba')
  await elegir(page, 'Tipo de documento', 'Cédula')
  await dialogo.getByLabel('Número de documento').fill('1710034065')
  await dialogo.getByLabel('Concepto').fill('Pago de servicios')
  await dialogo.getByLabel('Monto').fill('1.250,50')
  await dialogo.getByRole('button', { name: 'Revisar orden' }).click()
}

test('sin capacidades tib- no hay menú ni acceso por URL', async ({ page }) => {
  await preparar(page, { roles: ['ADMIN'], permisos: [] })
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Enviadas' })).toHaveCount(0)
  await page.goto('/interbancarias/enviadas')
  await expect(page).toHaveURL(/\/$/)
})

test('alta: 202 se presenta como aceptada y sigue la intención hasta la orden', async ({ page }) => {
  const { claves, cuerpos } = await preparar(page, { permisos: CREADOR })
  await page.goto('/interbancarias/enviadas')
  await expect(page.getByRole('link', { name: 'Enviadas' })).toBeVisible()
  await page.getByRole('button', { name: 'Nueva orden' }).click()
  await llenarOrden(page)
  await expect(page.getByRole('dialog').getByText('$1.250,50')).toBeVisible()
  await page.getByRole('button', { name: 'Enviar orden' }).click()
  await expect(page.getByText('Solicitud aceptada. Aún no está aplicada.')).toBeVisible()
  await expect(page.getByText(/exitosa/i)).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Ver orden' })).toBeVisible({ timeout: 10000 })
  await expect(page.getByRole('link', { name: 'Solicitud 92' })).toBeVisible()
  expect(cuerpos[0]).toEqual({
    idCuentaOrigen: 501, idInstitucion: 3, cuentaDestino: '2200112233', tipoCuentaDestino: 'AHORRO',
    documentoBeneficiario: { tipoDocumento: 'CED', numero: '1710034065' }, nombreBeneficiario: 'Beneficiaria de prueba',
    concepto: 'Pago de servicios', monto: '1250.50',
  })
  expect(claves[0]).toMatch(/^tib-[0-9a-f-]{36}$/)
})

test('respuesta incierta: el reintento usa la misma clave y no deja cambiar los datos', async ({ page }) => {
  const { claves } = await preparar(page, { permisos: CREADOR, alta: 'incierta' })
  await page.goto('/interbancarias/enviadas')
  await page.getByRole('button', { name: 'Nueva orden' }).click()
  await llenarOrden(page)
  await page.getByRole('button', { name: 'Enviar orden' }).click()
  await expect(page.getByText('No sabemos si la orden quedó registrada.', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Corregir datos' })).toBeDisabled()
  await page.getByRole('button', { name: 'Reintentar envío' }).click()
  await expect(page.getByText('Solicitud aceptada. Aún no está aplicada.')).toBeVisible()
  expect(claves).toHaveLength(2)
  expect(claves[1]).toBe(claves[0])
})

test('bandera apagada: se explica y el listado sigue disponible', async ({ page }) => {
  await preparar(page, { permisos: CREADOR, bandera: 'apagada' })
  await page.goto('/interbancarias/enviadas')
  await expect(page.getByRole('link', { name: '#15' })).toBeVisible()
  await page.getByRole('button', { name: 'Nueva orden' }).click()
  await llenarOrden(page)
  await page.getByRole('button', { name: 'Enviar orden' }).click()
  await expect(page.getByText('La función interbancaria no está habilitada para esta agencia', { exact: false })).toBeVisible()
})

test('sin agencia operativa se pide elegir una', async ({ page }) => {
  await preparar(page, { permisos: CREADOR, sinAgencia: true })
  await page.goto('/interbancarias/enviadas')
  await expect(page.getByText('Selecciona una agencia asignada', { exact: false })).toBeVisible()
})

test('cancelación de una orden creada sin clave ni éxito prematuro', async ({ page }) => {
  await preparar(page, { permisos: CREADOR })
  await page.goto('/interbancarias/enviadas/15')
  await page.getByRole('button', { name: 'Cancelar orden' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar orden' }).click()
  await expect(page.getByText('trabajo #8', { exact: false })).toBeVisible()
  await expect(page.getByText('Solicitud aceptada. Aún no está aplicada.')).toBeVisible()
})

test('operador de lotes: genera, descarga íntegro y registra el rechazo', async ({ page }) => {
  const { cuerpos } = await preparar(page, { roles: ['SUPERVISOR'], permisos: ['tib-lote-operar'], ordenEstado: 'Enviada' })
  await page.goto('/interbancarias/enviadas')
  await expect(page.getByRole('button', { name: 'Nueva orden' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Generar lote' }).click()
  await page.getByLabel('Fecha de corte').fill('2026-12-14')
  await page.getByLabel('Hora de corte').fill('15:00')
  await page.getByRole('button', { name: 'Generar lote' }).last().click()
  await expect(page.getByText('TIB-SIM-1')).toBeVisible()
  expect(cuerpos.at(-1)).toEqual({ corte: '2026-12-14T15:00:00-05:00' })
  const descarga = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Descargar CSV' }).click()
  const archivo = await descarga
  expect(archivo.suggestedFilename()).toBe('tib-sim-1-4.csv')
  await page.getByRole('button', { name: 'Cerrar' }).last().click()

  await page.goto('/interbancarias/enviadas/15')
  await page.getByLabel('Rechazada por la red').check()
  await elegir(page, 'Motivo del rechazo', 'R01 · Cuenta inexistente')
  await page.getByRole('button', { name: 'Registrar resultado' }).click()
  await expect(page.getByText('Solicitud aceptada. Aún no está aplicada.')).toBeVisible()
  expect(cuerpos.at(-1)).toEqual({ resultado: 'Rechazada', motivo: 'R01' })
})

test('un CSV cuyo SHA-256 no coincide no se guarda', async ({ page }) => {
  await preparar(page, { roles: ['SUPERVISOR'], permisos: ['tib-lote-operar'], ordenEstado: 'Enviada', shaAlterado: true })
  await page.goto('/interbancarias/enviadas/15')
  let descargado = false
  page.on('download', () => { descargado = true })
  await page.getByRole('button', { name: 'Descargar CSV' }).click()
  await expect(page.getByText('no coincide con su SHA-256', { exact: false })).toBeVisible()
  expect(descargado).toBe(false)
})

test('recibidas: carga CSV, sigue el lote y devuelve una partida en tránsito', async ({ page }) => {
  const { claves, cuerpos } = await preparar(page, { roles: ['CONTADOR'], permisos: ['tib-recibidas-preparar'] })
  await page.goto('/interbancarias/recibidas')
  await page.getByRole('button', { name: 'Cargar CSV' }).click()
  await page.getByLabel('Archivo', { exact: true }).setInputFiles({ name: 'recibidas.csv', mimeType: 'text/csv', buffer: Buffer.from('cuenta_destino,monto,ordenante,referencia\n1234567890,15.00,Banco Uno,REF-1\n1234567891,0.20,"Pérez, Ana",REF-2\n') })
  await expect(page.getByText('$15,20')).toBeVisible()
  await page.getByRole('button', { name: 'Presentar archivo' }).click()
  await expect(page.getByText('Solicitud aceptada. Aún no está aplicada.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Solicitud 120' })).toBeVisible()
  await page.getByRole('link', { name: 'Ver partidas' }).click()
  await expect(page.getByRole('heading', { name: 'Lote recibido #30' })).toBeVisible()
  await expect(page.getByText('Cuenta bloqueada')).toBeVisible()
  await page.getByRole('button', { name: 'Devolver' }).click()
  await page.getByLabel('Motivo de la devolución').fill('Cuenta bloqueada por el cliente')
  await page.getByLabel('Referencia de la devolución').fill('DEV-5')
  await page.getByRole('button', { name: 'Solicitar devolución' }).click()
  await expect(page.getByRole('link', { name: 'Solicitud 130' })).toBeVisible()
  expect(cuerpos.at(-1)).toEqual({ motivo: 'Cuenta bloqueada por el cliente', referencia: 'DEV-5' })
  expect(claves).toHaveLength(2)
})

test('el CSV fuera de contrato se corrige antes de enviarlo', async ({ page }) => {
  await preparar(page, { roles: ['CONTADOR'], permisos: ['tib-recibidas-preparar'] })
  await page.goto('/interbancarias/recibidas')
  await page.getByRole('button', { name: 'Cargar CSV' }).click()
  await page.getByLabel('Archivo', { exact: true }).setInputFiles({ name: 'recibidas.csv', mimeType: 'text/csv', buffer: Buffer.from('cuenta,monto\n1,1\n') })
  await expect(page.getByText('La primera fila debe ser exactamente', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Presentar archivo' })).toBeDisabled()
})

test('quien solo aprueba recibidas consulta sin acciones', async ({ page }) => {
  await preparar(page, { roles: ['SUPERVISOR'], permisos: ['tib-recibidas:aprobar'] })
  await page.goto('/interbancarias/recibidas')
  await expect(page.getByText('Cuenta bloqueada')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cargar CSV' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Devolver' })).toHaveCount(0)
})

for (const tema of ['light', 'dark'] as const) {
  for (const [dispositivo, viewport] of [['escritorio', { width: 1440, height: 900 }], ['movil', { width: 390, height: 844 }]] as const) {
    test(`diseño ${dispositivo} en tema ${tema}`, async ({ page }, info) => {
      await page.setViewportSize(viewport)
      await page.addInitScript((t) => localStorage.setItem('enquocoop-theme', JSON.stringify({ state: { theme: t }, version: 0 })), tema)
      await preparar(page, { roles: ['CAJERO'], permisos: [...CREADOR, 'tib-lote-operar', 'tib-recibidas-preparar'] })
      await page.goto('/interbancarias/enviadas')
      await expect(page.getByRole('link', { name: '#15' })).toBeVisible()
      await expect(page.locator('html')).toHaveClass(tema === 'dark' ? /dark/ : /^(?!.*dark)/)
      const ancho = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(ancho).toBeLessThanOrEqual(0)
      await captura(page, info, `enviadas-${dispositivo}-${tema}`)
      await page.getByRole('button', { name: 'Nueva orden' }).click()
      // Espera a que termine la animación de apertura del diálogo
      await page.getByRole('dialog').evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)))
      await captura(page, info, `nueva-orden-${dispositivo}-${tema}`)
      await page.keyboard.press('Escape')
      await page.goto('/interbancarias/recibidas')
      await expect(page.getByText('Cuenta bloqueada')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
      const tarjeta = await page.getByRole('region', { name: 'Partidas recibidas' }).boundingBox()
      const filtro = await page.getByRole('combobox', { name: 'Estado' }).boundingBox()
      expect((filtro?.x ?? 0) + (filtro?.width ?? 0)).toBeLessThanOrEqual((tarjeta?.x ?? 0) + (tarjeta?.width ?? 0))
      await captura(page, info, `recibidas-${dispositivo}-${tema}`)
    })
  }
}
