import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

import { captura, prepararVista, VISTAS } from './vistas-capturas'

const agencias = [
  { idAgencia: '001', codigo: 'Quito Centro', nombre: 'Quito Centro', estado: 'A', principal: true },
  { idAgencia: '002', codigo: 'Cuenca Norte', nombre: 'Cuenca Norte', estado: 'A', principal: false },
]
const cajas = [
  { idCajaFisica: 18, idAgencia: '001', codigoCaja: 'VEN-01', estado: true, limiteEfectivoCaja: 5000, montoMinimoApertura: 200 },
  { idCajaFisica: 19, idAgencia: '002', codigoCaja: 'VEN-02', estado: false, limiteEfectivoCaja: null, montoMinimoApertura: null },
]
const jornada = { idJornadaCaja: 55, idUsuario: 4, idCajaFisica: 18, idAgencia: '001', estado: 'ABIERTA', fechaHoraApertura: '2026-12-12T08:30:00-05:00', fechaHoraCierre: null, dineroInicial: 200 }
const cuenta = { idCuenta: 501, numeroCuenta: '0020000501', idCliente: 8, idProducto: 1, idAgencia: '002', tipoCuenta: 'Ahorro', estado: 'ACTIVA' }
const documento = {
  codigo: 'CED', nombre: 'Cédula', algoritmo: 'EC_CEDULA', patronCaracteres: 'DIGITOS', longitudMinima: 10,
  longitudMaxima: 10, aplicaNatural: true, aplicaJuridico: false, digitoVerificadorBloquea: true, requierePais: false,
  requiereVencimiento: false, permitePrincipal: true, accionAlVencer: 'Avisar', activo: true, version: '1',
}
const valorProgramado = {
  idParametroValor: 3, idAgencia: '001', valor: 'true', vigenciaDesde: '2099-01-01', vigenciaHasta: null,
  estado: 'A', creadoPor: null, responsable: 'Operador de prueba', fechaCreacion: '2026-12-12T09:00:00-05:00',
}
const aprobacion = (idSolicitud: number) => ({ idSolicitud, estado: 'Pendiente', requiereAprobacion: true })
const avisoAprobacion = 'La solicitud debe ser aprobada por otra persona'
const codigoReciboQA = 'A'.repeat(32)
const pdfReciboQA = Buffer.from('%PDF-1.4\n%%EOF')

interface Escenario {
  matriz?: boolean
  sinEdicion?: boolean
  roles?: string[]
  permiso?: boolean
  permisoComprobante?: boolean
  sensible?: boolean
  limite?: 'valido' | 'permisos' | 'matriz' | 'funcion' | 'minimo' | 'pendiente'
  transferencia?: 'inmediata' | 'aprobacion' | 'incierta' | 'espera-confirmada' | 'espera-rechazada' | 'apagada' | 'sin-bitacora'
}

async function preparar(page: Page, escenario: Escenario = {}) {
  const roles = escenario.roles ?? ['ADMIN', 'SUPERVISOR']
  const global = roles.includes('ADMIN')
  const escrituras: unknown[] = []
  const consultasJornada: URLSearchParams[] = []
  let cancelado = false
  let consultasSolicitud = 0
  let impresiones = 0
  await page.route('**/api/v1/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const recurso = url.pathname.replace('/api/v1', '')
    switch (recurso) {
      case '/institucion':
        return route.fulfill({ json: { nombre: 'EnquoCoop', logoUrl: null, sitioWeb: null, origen: 'ENTORNO' } })
      case '/auth/me':
        return route.fulfill({ json: {
          idUsuario: 'usuario_qa', nombre: 'Operador de prueba', email: 'operador@example.invalid', roles,
          permisos: escenario.permiso ? ['caj-transferir', ...(escenario.permisoComprobante === false ? [] : ['trx-comprobante'])] : [],
          idOrganizacion: null, idAgencia: '001',
          ...(escenario.sinEdicion && { autorizacion: { activa: true, version: 'a'.repeat(64), funciones: [], rutas: [] } }),
        } })
      case '/auth/agencias':
        return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencias[0]], agenciasPermitidas: global ? agencias : [agencias[0]], requiereSeleccionAgencia: false, alcanceGlobal: global, accesoTodasAgencias: global, agenciaEsMatriz: escenario.matriz ?? true } })
      case '/catalogos/agencias':
        return route.fulfill({ json: agencias.map(agencia => ({ ...agencia, tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito' })) })
      case '/catalogos/tipos-documento':
        return route.fulfill({ json: [documento] })
      case '/aprobaciones':
        return route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20, pendientesParaMi: 0, diasResaltar: 2 } })
      case '/aprobaciones/accesos':
        return route.fulfill({ json: { puedeVer: global, puedeSolicitar: global, pendientesParaMi: 0, diasResaltar: 5 } })
      case '/caja/cajas-fisicas':
        return route.fulfill({ json: cajas.filter(caja =>
          (!url.searchParams.has('idAgencia') || url.searchParams.get('idAgencia') === caja.idAgencia)
          && (!url.searchParams.has('activa') || url.searchParams.get('activa') === String(caja.estado))
          && (global || caja.idAgencia === '001')) })
      case '/caja/cajas-fisicas/18/limite-efectivo':
        escrituras.push(request.postDataJSON())
        if (escenario.limite === 'permisos') return route.fulfill({ status: 403, json: { code: 'SIN_ACCESO_AGENCIA' } })
        if (escenario.limite === 'matriz') return route.fulfill({ status: 403, json: { code: 'ACCESO_EXCLUSIVO_MATRIZ' } })
        if (escenario.limite === 'funcion') return route.fulfill({ status: 403, json: { code: 'FUNCION_NO_AUTORIZADA' } })
        if (escenario.limite === 'minimo') return route.fulfill({ status: 422, json: { code: 'LIMITE_INFERIOR_AL_MINIMO' } })
        if (escenario.limite === 'pendiente') return route.fulfill({ status: 409, json: { code: 'SOLICITUD_YA_PENDIENTE' } })
        return route.fulfill({ status: 202, json: aprobacion(41) })
      case '/caja/jornadas': {
        consultasJornada.push(url.searchParams)
        const page = Number(url.searchParams.get('page'))
        const filas = page === 2 ? [{ ...jornada, idJornadaCaja: 77, estado: 'CERRADA', fechaHoraCierre: '2026-12-12T15:30:00-05:00' }]
          : [jornada, { ...jornada, idJornadaCaja: 54, estado: 'CERRADA', fechaHoraApertura: '2026-12-11T08:30:00-05:00', fechaHoraCierre: '2026-12-11T15:30:00-05:00' }]
        return route.fulfill({ json: { items: filas, total: 21, page, pageSize: 20 } })
      }
      case '/caja/jornadas/actual':
        return route.fulfill({ json: jornada })
      case '/caja/jornadas/55/dotaciones':
        return route.fulfill({ json: [] })
      case '/caja/jornadas/55/movimientos':
        return route.fulfill({ json: { items: [], page: 1, pageSize: 10, total: 0 } })
      case '/parametros/TRANSFERENCIA_QA':
        return route.fulfill({ json: {
          clave: 'TRANSFERENCIA_QA', modulo: 'Caja', descripcion: 'Transferencias internas en ventanilla',
          tipoDato: 'Booleano', unidad: null, minimo: null, maximo: null, puedeEditar: true, valoresPermitidos: null,
          esSensible: escenario.sensible ?? true, admiteAgencia: true, estado: 'A', valorActual: null,
          proximoValor: cancelado ? null : valorProgramado, valoresProgramados: cancelado ? [] : [valorProgramado],
          historial: cancelado ? [{ ...valorProgramado, estado: 'C' }] : [valorProgramado], agenciaConsultada: '001', fechaConsulta: '2026-12-12',
        } })
      case '/parametros/TRANSFERENCIA_QA/valores/3':
        expect(request.method()).toBe('DELETE')
        expect(url.searchParams.get('idAgencia')).toBe('001')
        if (escenario.sensible ?? true) return route.fulfill({ status: 202, json: aprobacion(42) })
        cancelado = true
        return route.fulfill({ status: 204 })
      case '/aprobaciones/41':
      case '/aprobaciones/42': {
        const esLimite = recurso.endsWith('41')
        return route.fulfill({ json: {
          ...aprobacion(esLimite ? 41 : 42), tipoObjetivo: esLimite ? 'CajaFisica' : 'Parametro', idObjetivo: esLimite ? '18' : 'TRANSFERENCIA_QA',
          codigoTransaccion: esLimite ? 'PAR-EDITAR' : 'PAR-CANCELAR', idAgencia: '001', fechaSolicitud: '2026-12-12T10:00:00-05:00',
          solicitante: { sujeto: 'QA', nombre: 'Operador de prueba', idInterno: null }, resolutor: null, fechaResolucion: null,
          comentario: null, codigoError: null, puedeAprobar: false, puedeRechazar: false, puedeCancelar: true, eventos: [],
          antes: esLimite ? { codigoCaja: 'VEN-01', limiteEfectivoCaja: '5000.00' } : { cancelado: { ...valorProgramado, estado: 'A' }, anterior: { vigenciaHasta: '2098-12-31' } },
          despues: esLimite ? { codigoCaja: 'VEN-01', limiteEfectivoCaja: '6000.00' } : { cancelado: { ...valorProgramado, estado: 'C' }, anterior: { vigenciaHasta: null } },
        } })
      }
      case '/cuentas/busqueda':
        expect(request.postDataJSON().numeroCuenta).toBe(cuenta.numeroCuenta)
        expect(request.postDataJSON()).not.toHaveProperty('idAgencia')
        return route.fulfill({ json: { items: [cuenta], total: 1, page: 1, pageSize: 2 } })
      case '/cuentas/501':
        throw new Error('La transferencia interagencia debe usar el resumen de la búsqueda')
      case '/cuentas/501/autorizados':
        return route.fulfill({ status: 404, json: { code: 'CUENTA_NO_ENCONTRADA' } })
      case '/caja/cuentas-destino/consulta':
        expect(request.postDataJSON()).toEqual({ numeroCuentaDestino: '0010000602' })
        return route.fulfill({ json: { titularEnmascarado: 'A*** P***' } })
      case '/caja/jornadas/55/transferencias':
        escrituras.push(request.postDataJSON())
        if (escenario.transferencia === 'apagada') return route.fulfill({ status: 404, json: { code: 'FUNCION_NO_DISPONIBLE' } })
        if (escenario.transferencia === 'sin-bitacora') return route.fulfill({ status: 503, json: { code: 'AUDITORIA_OPERACION_NO_DISPONIBLE', detail: 'No se pudo registrar la auditoría de la operación.' } })
        if (escenario.transferencia?.startsWith('espera')) {
          if (escrituras.length === 2) return route.abort('failed')
          if (escrituras.length < 4) return route.fulfill({ status: 202, json: { idOperacion: 12, estado: 'PendienteCliente', vence: '2026-12-13T10:15:00-05:00', requiereConfirmacionCliente: true } })
          if (escenario.transferencia === 'espera-rechazada') return route.fulfill({ status: 409, json: { code: 'OPERACION_RECHAZADA_POR_CLIENTE' } })
        }
        if (escrituras.length === 1 && escenario.transferencia === 'aprobacion') return route.fulfill({ status: 202, json: aprobacion(7) })
        if (escrituras.length === 1 && escenario.transferencia === 'incierta') return route.abort('failed')
        return route.fulfill({ status: escrituras.length === 1 ? 201 : 200, json: { idTransaccion: 90, numeroComprobante: 'VEN-001-0000090', monto: 20, comision: 0, estado: 'Completada' } })
      case '/caja/solicitudes/7':
        consultasSolicitud += 1
        return route.fulfill({ json: { idSolicitud: 7, estado: consultasSolicitud > 1 ? 'Ejecutada' : 'Pendiente' } })
      case '/transacciones/90/comprobante':
        impresiones += 1
        return route.fulfill({ contentType: 'application/pdf', body: pdfReciboQA })
      case '/transacciones/90/comprobante/envio-simulado':
        expect(request.method()).toBe('POST')
        expect(request.postData()).toBeNull()
        return route.fulfill({ json: { estado: 'SIMULADO' } })
      case '/transacciones/comprobantes/verificar': {
        expect(request.method()).toBe('POST')
        expect(url.search).toBe('')
        const { codigo, sha256 } = request.postDataJSON()
        expect(Object.keys(request.postDataJSON()).sort()).toEqual(['codigo', 'sha256'])
        return route.fulfill({ json: {
          valido: codigo === codigoReciboQA && sha256 === createHash('sha256').update(pdfReciboQA).digest('hex'),
        } })
      }
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })
  return { escrituras, consultasJornada, impresiones: () => impresiones }
}

async function abrirLimite(page: Page) {
  await page.goto('/caja/cajas-fisicas/18')
  await page.getByRole('button', { name: 'Solicitar cambio de límite' }).click()
  await page.getByLabel('Nuevo límite solicitado').fill('6.000,00')
}

async function abrirCancelacion(page: Page) {
  await page.goto('/parametros/TRANSFERENCIA_QA?idAgencia=001')
  await page.getByRole('button', { name: 'Cancelar programación' }).click()
}

for (const escenario of [{ matriz: false }, { sinEdicion: true }]) {
  test('protege alta, límite y estado ' + (escenario.matriz === false ? 'fuera de Matriz' : 'sin agencias.editar'), async ({ page }) => {
    await preparar(page, escenario)
    await page.goto('/caja/cajas-fisicas')
    await expect(page.getByText('VEN-01').first()).toBeVisible()
    await expect(page.getByText('Nueva caja física')).toHaveCount(0)
    await page.goto('/caja/cajas-fisicas/18')
    await expect(page.getByText('Límite máximo vigente')).toBeVisible()
    await expect(page.getByRole('button', { name: /Solicitar cambio de límite|Desactivar caja|Activar caja/ })).toHaveCount(0)
  })
}

test('alta de caja valida motivo, duplicado y asociación sin límite', async ({ page }, info) => {
  await prepararVista(page, 'dark', 1440, 1000)
  await preparar(page)
  const envios: unknown[] = []
  await page.route('**/api/v1/caja/cajas-fisicas', route => {
    if (route.request().method() !== 'POST') return route.fallback()
    const body = route.request().postDataJSON()
    envios.push(body)
    if (body.codigoCaja === 'VEN-02') return route.fulfill({ status: 409, json: {
      status: 409, code: 'CODIGO_CAJA_DUPLICADO', detail: 'Ya existe una caja con ese código en la agencia.',
      type: 'about:blank', title: 'Conflicto', traceId: 'prueba-e7',
    } })
    return route.fulfill({ status: 201, json: { ...body, idCajaFisica: 20, limiteEfectivoCaja: null } })
  })
  await page.goto('/caja/cajas-fisicas')
  await expect(page.getByText('VEN-01').first()).toBeVisible()
  await captura(page, info, 'enquo', 'cajas')
  await page.getByRole('button', { name: 'Nueva caja física' }).click()
  await page.getByLabel('Agencia destino').selectOption('002')
  const codigo = page.getByLabel('Código de la nueva caja')
  const crear = page.getByRole('button', { name: 'Crear caja' })
  await codigo.fill('-01')
  await expect(crear).toBeDisabled()
  await codigo.fill('VEN-02')
  await captura(page, info, 'enquo', 'alta')
  await page.getByLabel('Estado inicial').selectOption('false')
  await expect(crear).toBeDisabled()
  await page.getByLabel('Motivo de inactividad').fill('Instalación pendiente')
  await crear.click()
  await expect(page.getByText(/Ya existe una caja/)).toBeVisible()
  await expect(page.getByText('prueba-e7')).toBeVisible()
  await codigo.fill('003_A')
  await crear.click()
  await expect(page.getByText(/Caja 003_A creada/)).toBeVisible()
  expect(envios[1]).toEqual({ codigoCaja: '003_A', idAgencia: '002', estado: false, descripcionEstado: 'Instalación pendiente' })
})

test('un alta sin respuesta se consulta en la agencia destino sin volver a crear', async ({ page }) => {
  await preparar(page)
  let envios = 0
  await page.route('**/api/v1/caja/cajas-fisicas', route => {
    if (route.request().method() !== 'POST') return route.fallback()
    envios++
    return route.abort()
  })
  await page.goto('/caja/cajas-fisicas')
  await page.getByRole('button', { name: 'Nueva caja física' }).click()
  await page.getByLabel('Agencia destino').selectOption('002')
  await page.getByLabel('Código de la nueva caja').fill('VEN-02')
  const crear = page.getByRole('button', { name: 'Crear caja' })
  await crear.click()
  await expect(page.getByText(/No se pudo confirmar el alta/)).toBeVisible()
  await expect(crear).toBeDisabled()
  await page.getByRole('button', { name: 'Consultar caja en la agencia destino' }).click()
  await expect(page.getByLabel('Agencia', { exact: true })).toHaveValue('002')
  await expect(page.getByLabel('Código de caja')).toHaveValue('VEN-02')
  await expect(page.getByRole('cell', { name: 'VEN-02' })).toBeVisible()
  expect(envios).toBe(1)
})

test('valida el mínimo local y evita repetir una solicitud de límite incierta', async ({ page }) => {
  await preparar(page)
  let envios = 0
  await page.route('**/cajas-fisicas/18/limite-efectivo', route => {
    envios++
    return route.abort()
  })
  await abrirLimite(page)
  const monto = page.getByLabel('Nuevo límite solicitado')
  const enviar = page.getByRole('button', { name: 'Enviar a aprobación' })
  await monto.fill('199,99')
  await enviar.click()
  await expect(page.getByText('El límite debe cubrir la dotación mínima de apertura.')).toBeVisible()
  expect(envios).toBe(0)
  await monto.fill('6000')
  await enviar.click()
  await expect(page.getByRole('link', { name: 'Ir a aprobaciones' })).toBeVisible()
  await expect(enviar).toBeDisabled()
  expect(envios).toBe(1)
})

test('filtra cajas y conserva el límite mientras el cambio está pendiente', async ({ page }) => {
  const { escrituras } = await preparar(page)
  await page.goto('/caja/cajas-fisicas')
  await expect(page.getByRole('cell', { name: 'VEN-01' })).toBeVisible()
  await page.getByLabel('Agencia', { exact: true }).selectOption('002')
  await page.getByLabel('Estado', { exact: true }).selectOption('inactiva')
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await expect(page.getByRole('cell', { name: 'VEN-02' })).toBeVisible()
  await page.getByLabel('Código de caja').fill('VEN-01')
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await expect(page.getByText('No hay cajas para los filtros seleccionados')).toBeVisible()
  await abrirLimite(page)
  await expect(page.getByRole('dialog').getByText(avisoAprobacion, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Enviar a aprobación' }).click()
  await expect(page).toHaveURL(/\/aprobaciones\/41$/)
  await expect(page.getByText('Cambio de límite de efectivo · Caja VEN-01')).toBeVisible()
  expect(escrituras).toEqual([{ limiteEfectivoCaja: 6000 }])
  await page.goBack()
  await expect(page.getByText('Límite máximo vigente')).toBeVisible()
  await expect(page.getByText(/5[.\s]?000,00/)).toBeVisible()
  await expect(page.getByText(/6[.\s]?000,00/)).toHaveCount(0)
})

for (const [limite, mensaje] of [
  ['permisos', /perfil o agencia/],
  ['matriz', /Selecciona Matriz como agencia operativa/],
  ['funcion', /permiso de edición de agencias/],
  ['minimo', /debe cubrir la dotación mínima/],
  ['pendiente', /Ya hay una solicitud pendiente/],
] as const) {
  test(`presenta el error de límite: ${limite}`, async ({ page }) => {
    await preparar(page, { limite })
    await abrirLimite(page)
    await page.getByRole('button', { name: 'Enviar a aprobación' }).click()
    await expect(page.getByText(mensaje)).toBeVisible()
    await expect(page).toHaveURL(/\/caja\/cajas-fisicas\/18$/)
  })
}

test('jornadas respeta roles, alcance y paginación del servidor', async ({ page }) => {
  const { consultasJornada } = await preparar(page, { roles: ['SUPERVISOR'] })
  await page.goto('/caja/jornadas')
  await expect(page.getByRole('heading', { name: 'Jornadas de caja' })).toBeVisible()
  await expect(page.getByLabel('Agencia', { exact: true })).toBeDisabled()
  await page.getByLabel('Estado', { exact: true }).selectOption('CERRADA')
  await page.getByLabel('Desde', { exact: true }).fill('2026-12-01')
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await expect.poll(() => consultasJornada.at(-1)?.get('estado')).toBe('CERRADA')
  await page.getByRole('button', { name: /siguiente/i }).click()
  await expect(page.getByRole('cell', { name: '77', exact: true })).toBeVisible()
  expect(consultasJornada.at(-1)?.get('idAgencia')).toBeNull()
  expect(consultasJornada.at(-1)?.get('page')).toBe('2')
  await page.goto('/caja/cajas-fisicas/18')
  await expect(page.getByRole('heading', { name: 'Caja VEN-01' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Solicitar cambio de límite' })).toHaveCount(0)
})

test('D10 redirige la cancelación sensible y conserva el valor programado', async ({ page }) => {
  await preparar(page)
  await abrirCancelacion(page)
  await expect(page.getByRole('dialog').getByText(avisoAprobacion, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Enviar cancelación a aprobación' }).click()
  await expect(page).toHaveURL(/\/aprobaciones\/42$/)
  await expect(page.getByRole('cell', { name: 'Activo', exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Cancelado', exact: true })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('button', { name: 'Cancelar programación' })).toBeVisible()
})

test('D10 recarga una cancelación directa', async ({ page }) => {
  await preparar(page, { sensible: false })
  await abrirCancelacion(page)
  await expect(page.getByRole('dialog').getByText(avisoAprobacion, { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Confirmar cancelación' }).click()
  await expect(page.getByText('Sin valores programados aprobados.')).toBeVisible()
  await expect(page).toHaveURL(/\/parametros\/TRANSFERENCIA_QA/)
})

async function revisarTransferencia(page: Page) {
  await page.goto('/caja')
  await page.getByRole('link', { name: 'Registrar transferencia' }).click()
  await page.getByLabel('Número de cuenta', { exact: true }).fill(cuenta.numeroCuenta)
  await page.getByRole('button', { name: 'Buscar cuenta' }).click()
  await expect(page.getByText(/Agencia 002/)).toBeVisible()
  await page.getByLabel('Número de cuenta de destino').fill(cuenta.numeroCuenta)
  await expect(page.getByRole('button', { name: 'Consultar cuenta' })).toBeDisabled()
  await page.getByLabel('Número de cuenta de destino').fill('0010000602')
  await page.getByRole('button', { name: 'Consultar cuenta' }).click()
  await expect(page.getByText('A*** P***')).toBeVisible()
  await page.getByLabel('Quién solicita la transferencia').selectOption('8')
  await page.getByLabel('Documento revisado').selectOption('CED')
  await page.getByLabel('Número de documento').fill('1234567890')
  await page.getByLabel('Monto de la transferencia').fill('20')
  await page.getByRole('button', { name: 'Revisar transferencia' }).click()
}

test('la transferencia rechazada por Bitácora no muestra comprobante', async ({ page }) => {
  const escenario = await preparar(page, { roles: ['CAJERO'], permiso: true, transferencia: 'sin-bitacora' })
  await revisarTransferencia(page)
  await page.getByRole('button', { name: 'Confirmar transferencia' }).click()
  await expect(page.getByText('La transferencia no se registró porque la bitácora no está disponible.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Imprimir comprobante' })).toHaveCount(0)
  expect(escenario.escrituras).toHaveLength(1)
})

for (const transferencia of ['inmediata', 'aprobacion', 'incierta', 'apagada'] as const) {
  test(`transferencia ${transferencia} desde Mi ventanilla`, async ({ page }, info) => {
    const escenario = await preparar(page, { roles: ['CAJERO'], permiso: true, transferencia })
    await revisarTransferencia(page)
    if (transferencia === 'inmediata') await captura(page, info, 'enquo', 'transferencia-confirmacion')
    await page.getByRole('button', { name: 'Confirmar transferencia' }).click()
    if (transferencia === 'apagada') {
      await expect(page.getByText('Las transferencias internas no están habilitadas en esta agencia.')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Confirmar transferencia' })).toHaveCount(0)
      return
    }
    if (transferencia === 'aprobacion') {
      await expect(page.getByText('Solicitud #7 · Pendiente')).toBeVisible()
      await page.getByRole('button', { name: 'Consultar aprobación' }).click()
      await expect(page.getByRole('button', { name: 'Consultar aprobación' })).toBeEnabled()
      expect(escenario.escrituras).toHaveLength(1)
      await page.getByRole('button', { name: 'Consultar aprobación' }).click()
    }
    if (transferencia === 'incierta') await page.getByRole('button', { name: 'Reintentar envío' }).click()
    await expect(page.getByText('VEN-001-0000090')).toBeVisible()
    if (transferencia === 'inmediata') await captura(page, info, 'enquo', 'transferencia-comprobante')
    await page.getByRole('button', { name: 'Imprimir comprobante' }).click()
    await expect.poll(escenario.impresiones).toBe(1)
    expect(escenario.escrituras[0]).toMatchObject({ idCuenta: cuenta.idCuenta, monto: 20, numeroCuentaDestino: '0010000602', registroUnico: expect.stringMatching(/^[A-Za-z0-9]{12}$/) })
    expect(escenario.escrituras[0]).not.toHaveProperty('desglose')
    if (transferencia !== 'inmediata') expect(escenario.escrituras[1]).toEqual(escenario.escrituras[0])
  })
}

for (const transferencia of ['espera-confirmada', 'espera-rechazada'] as const) {
  test(`transferencia en ${transferencia} por el cliente`, async ({ page }) => {
    const escenario = await preparar(page, { roles: ['CAJERO'], permiso: true, transferencia })
    await revisarTransferencia(page)
    await page.getByRole('button', { name: 'Confirmar transferencia' }).click()
    const consultar = page.getByRole('button', { name: 'Consultar respuesta' })
    await expect(page.getByRole('heading', { name: 'Transferencia en espera' })).toBeFocused()
    await expect(page.getByText('Esperando la confirmación del cliente')).toBeVisible()
    await expect(page.getByText('OPI-00000012')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Volver a editar' })).toHaveCount(0)

    await consultar.click()
    await expect(page.getByText(/No pudimos consultar la respuesta del cliente/)).toBeVisible()
    await expect(page.getByText('OPI-00000012')).toBeVisible()
    await consultar.click()
    await expect(page.getByText(/No pudimos consultar la respuesta del cliente/)).toHaveCount(0)
    await expect(page.getByRole('status').filter({ hasText: /todavía no ha respondido|El plazo terminó/ })).toBeVisible()
    await expect(consultar).toBeFocused()

    await page.getByRole('link', { name: 'Mi ventanilla' }).first().click()
    await expect(page.getByRole('dialog')).toContainText('¿Salir de esta pantalla?')
    await page.getByRole('button', { name: 'Cancelar' }).click()

    await page.getByRole('button', { name: 'Nueva transferencia' }).click()
    await expect(page.getByRole('dialog')).toContainText('La operación OPI-00000012 sigue pendiente')
    await page.getByRole('button', { name: 'Cancelar' }).click()

    await consultar.click()
    if (transferencia === 'espera-confirmada') {
      await expect(page.getByText('VEN-001-0000090')).toBeVisible()
    } else {
      await expect(page.getByRole('heading', { name: 'Transferencia no realizada' })).toBeVisible()
      await expect(consultar).toHaveCount(0)
      await page.getByRole('button', { name: 'Nueva transferencia' }).click()
      await expect(page.getByRole('heading', { name: 'Cuenta de origen' })).toBeVisible()
    }
    expect(escenario.escrituras).toHaveLength(4)
    for (const escritura of escenario.escrituras) expect(escritura).toEqual(escenario.escrituras[0])
  })
}

test('descarga el archivo original una sola vez si el navegador bloquea la pestaña', async ({ page }) => {
  const escenario = await preparar(page, { roles: ['CAJERO'], permiso: true, transferencia: 'inmediata' })
  await page.addInitScript(() => { window.open = () => null })
  await revisarTransferencia(page)
  await page.getByRole('button', { name: 'Confirmar transferencia' }).click()
  const pendiente = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Imprimir comprobante' }).click()
  const archivo = await pendiente
  expect(archivo.suggestedFilename()).toBe('comprobante-90.pdf')
  expect(await readFile(await archivo.path())).toEqual(Buffer.from('%PDF-1.4\n%%EOF'))
  expect(escenario.impresiones()).toBe(1)
  await page.getByRole('button', { name: 'Simular entrega digital' }).click()
  await expect(page.getByText('Simulación registrada. No se envió ningún mensaje.')).toBeVisible()
  expect(escenario.impresiones()).toBe(1)
})

test('verifica el PDF original y rechaza el alterado desde Mi ventanilla', async ({ page }) => {
  await preparar(page, { roles: ['CAJERO'], permiso: true })
  await page.goto('/caja')
  await page.locator('summary').filter({ hasText: 'Verificar comprobante' }).click()
  await page.getByLabel('Código de verificación').fill(codigoReciboQA)
  const documento = { name: 'recibo.pdf', mimeType: 'application/pdf', buffer: pdfReciboQA }
  await page.getByLabel('Comprobante PDF').setInputFiles(documento)
  await page.getByRole('button', { name: 'Verificar comprobante' }).click()
  await expect(page.getByText('El PDF coincide con el comprobante emitido.')).toBeVisible()
  await page.getByLabel('Comprobante PDF').setInputFiles({ ...documento, buffer: Buffer.from('%PDF-1.4\n% alterado') })
  await page.getByRole('button', { name: 'Verificar comprobante' }).click()
  await expect(page.getByText('El PDF o el código no coinciden con un comprobante verificable de tu agencia.')).toBeVisible()
  const traceId = '3a31454c-da47-4d91-86c2-f42ba73d02e4'
  await page.route('**/api/v1/transacciones/comprobantes/verificar', async route => {
    await route.fulfill({ status: 503, json: { title: 'Verificación no disponible', traceId } })
  }, { times: 1 })
  await page.getByRole('button', { name: 'Verificar comprobante' }).click()
  await expect(page.getByText(traceId, { exact: true })).toBeVisible()
})

test('un cajero sin permiso no puede abrir transferencias ni consultar jornadas generales', async ({ page }) => {
  await preparar(page, { roles: ['CAJERO'] })
  await page.goto('/caja')
  await expect(page.getByRole('heading', { name: 'Mi ventanilla' })).toBeVisible()
  await expect(page.getByText('Verificar comprobante', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Registrar transferencia' })).toHaveCount(0)
  await page.goto('/caja/transferencias')
  await expect(page.getByText('Tu perfil no permite registrar transferencias internas.')).toBeVisible()
  await page.goto('/caja/jornadas')
  await expect(page.getByRole('heading', { name: 'Jornadas de caja' })).toHaveCount(0)
})

test('permite consultar el comprobante en pantalla sin ofrecer impresión a un cajero sin ese permiso', async ({ page }) => {
  const escenario = await preparar(page, { roles: ['CAJERO'], permiso: true, permisoComprobante: false })
  await revisarTransferencia(page)
  await page.getByRole('button', { name: 'Confirmar transferencia' }).click()
  await expect(page.getByText('VEN-001-0000090')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Imprimir comprobante' })).toHaveCount(0)
  expect(escenario.impresiones()).toBe(0)
})

for (const [serie, tema, width, height] of VISTAS) {
  test(`revisión visual en ${serie}`, async ({ page }, info) => {
    await prepararVista(page, tema, width, height)
    await preparar(page)
    await page.goto('/caja/cajas-fisicas')
    await expect(page.getByRole('cell', { name: 'VEN-01' })).toBeVisible()
    if (tema === 'dark') await expect(page.locator('html')).toHaveClass(/dark/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await captura(page, info, 'caja-capturas', `cajas-${serie}`)
    await abrirLimite(page)
    await expect(page.getByRole('dialog')).toBeVisible()
    await captura(page, info, 'caja-capturas', `limite-${serie}`)
    await page.getByRole('button', { name: 'Volver', exact: true }).click()
    await captura(page, info, 'caja-capturas', `detalle-${serie}`)
    await page.goto('/caja/jornadas')
    await expect(page.getByRole('cell', { name: '55', exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await captura(page, info, 'caja-capturas', `jornadas-${serie}`)
    await abrirCancelacion(page)
    await expect(page.getByRole('dialog')).toBeVisible()
    await captura(page, info, 'caja-capturas', `d10-${serie}`)
    await page.getByRole('dialog').getByRole('button', { name: 'Volver', exact: true }).click()
    await page.getByRole('button', { name: 'Programar valor', exact: true }).click()
    await expect(page.getByRole('dialog').getByText(avisoAprobacion, { exact: true })).toBeVisible()
    await captura(page, info, 'caja-capturas', `d10-programar-${serie}`)
    await page.getByRole('dialog').getByRole('button', { name: 'Volver', exact: true }).click()
    await page.getByRole('button', { name: 'Cancelar programación' }).click()
    await page.getByRole('button', { name: 'Enviar cancelación a aprobación' }).click()
    await expect(page.getByRole('cell', { name: 'Cancelado', exact: true })).toBeVisible()
    await captura(page, info, 'caja-capturas', `aprobacion-${serie}`)
    await page.unroute('**/api/v1/**')
    await preparar(page, { sensible: false })
    await abrirCancelacion(page)
    await expect(page.getByRole('button', { name: 'Confirmar cancelación' })).toBeVisible()
    await captura(page, info, 'caja-capturas', `d10-directa-${serie}`)
  })
}
