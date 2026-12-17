import { expect, test } from '@playwright/test'
import { createHash } from 'node:crypto'

test('busca cuentas y autorizados sin enviar números o cédulas en URLs', async ({ page }) => {
  const numeroCuenta = '1000000501'
  const cedula = '1724016660'
  const cuenta = {
    idCuenta: 501, idCliente: 8, idProducto: 1, idAgencia: '001',
    numeroCuenta, tipoCuenta: 'Ahorro', estado: 'PendienteDeposito',
  }
  const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
  const autorizado = { idCuentaAutorizado: 1, idClienteAutorizado: 32, nombreAutorizado: 'Persona QA', rol: 'Firmante', fechaInicio: '2026-11-30', fechaFin: null, vigente: true }
  let agregado = false
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const recurso = url.pathname.replace('/api/v1', '')
    expect(url.search).not.toContain(numeroCuenta)
    expect(url.search).not.toContain(cedula)
    switch (recurso) {
      case '/auth/me':
        return route.fulfill({ json: { idUsuario: 'user_fixture_cuentas', nombre: 'Persona QA', email: 'persona@example.invalid', roles: ['ADMIN'], permisos: [], idOrganizacion: null, idAgencia: '001' } })
      case '/auth/agencias':
        return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: true, accesoTodasAgencias: true } })
      case '/catalogos/agencias':
        return route.fulfill({ json: [agencia] })
      case '/cuentas':
        return route.fulfill({ status: 400, json: { code: 'RUTA_NO_ESPERADA' } })
      case '/cuentas/busqueda':
        expect(request.method()).toBe('POST')
        return route.fulfill({ json: request.postDataJSON().numeroCuenta === numeroCuenta ? { items: [cuenta], total: 1 } : { items: [], total: 0 } })
      case '/cuentas/501':
        return route.fulfill({ json: cuenta })
      case '/cuentas/501/saldo':
        return route.fulfill({ json: { idCuenta: 501, saldo: 0, saldoRetenido: 0, saldoDisponible: 0, fechaConsulta: '2026-11-30T12:00:00Z' } })
      case '/clientes/busqueda':
        expect(request.method()).toBe('POST')
        expect(request.postDataJSON()).toEqual({ identificacion: cedula, pageSize: 1 })
        return route.fulfill({ json: { items: [{ idCliente: 32 }], total: 1 } })
      case '/cuentas/501/autorizados':
        if (request.method() === 'POST') {
          expect(request.postDataJSON()).toEqual({ idClienteAutorizado: 32, rol: 'Firmante' })
          agregado = true
          return route.fulfill({ json: autorizado })
        }
        return route.fulfill({ json: agregado ? [autorizado] : [] })
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })

  await page.goto('/cuentas')
  await page.getByLabel('Número de cuenta').fill(numeroCuenta)
  await page.getByRole('link', { name: numeroCuenta }).click()
  await page.getByRole('tab', { name: 'Autorizados' }).click()
  await page.getByLabel('Cédula del autorizado').fill(cedula)
  await page.getByRole('button', { name: 'Buscar cliente' }).click()
  await page.getByRole('button', { name: 'Agregar autorizado' }).click()
  await expect(page.getByRole('region', { name: 'Autorizados de la cuenta' }).getByText('Persona QA', { exact: false })).toBeVisible()
})

test('muestra los impedimentos del cierre, tramita una lista apta y descarga el certificado', async ({ page }) => {
  const idCuenta = 501
  const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
  let apta = false
  let solicitud = false
  let cerrada = false
  await page.route('**/api/v1/**', async route => {
    const request = route.request()
    switch (new URL(request.url()).pathname.replace('/api/v1', '')) {
      case '/auth/me':
        return route.fulfill({ json: { idUsuario: 'user_fixture_cierre', nombre: 'Persona QA', email: 'cierre@example.invalid', roles: ['ADMIN'], permisos: [], idOrganizacion: null, idAgencia: '001' } })
      case '/auth/agencias':
        return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: true, accesoTodasAgencias: true } })
      case '/catalogos/agencias':
        return route.fulfill({ json: [agencia] })
      case '/cuentas/501':
        return route.fulfill({ json: { idCuenta, idCliente: 8, idProducto: 1, idAgencia: '001', numeroCuenta: '1000000501', tipoCuenta: 'Ahorro', estado: cerrada ? 'CERRADA' : 'ACTIVA' } })
      case '/cuentas/501/saldo':
        return route.fulfill({ json: { idCuenta, saldo: 0, saldoRetenido: 0, saldoDisponible: 0, fechaConsulta: '2026-11-30T12:00:00Z' } })
      case '/cuentas/501/cierre':
        if (request.method() === 'POST') {
          expect(apta && !solicitud).toBe(true)
          expect(request.postDataJSON()).toEqual({ motivo: 'Petición del titular' })
          solicitud = true
          return route.fulfill({ status: 202, json: { idSolicitud: 12, estado: 'Pendiente', requiereAprobacion: true } })
        }
        return route.fulfill({ json: { idCuenta, puedeCerrar: apta && !solicitud, verificaciones: [
          { codigo: 'sinTarjetasVivas', resultado: apta ? 'Cumple' : 'Impide', detalle: apta ? 'Sin tarjetas activas.' : 'Hay tarjetas activas o pendientes.' },
          { codigo: 'sinInteresDevengadoImpago', resultado: apta ? 'Cumple' : 'NoVerificable', detalle: apta ? 'Sin interés pendiente.' : 'No se pudo verificar el interés pendiente.' },
          { codigo: 'sinSolicitudesPendientes', resultado: solicitud ? 'Impide' : 'Cumple', detalle: solicitud ? 'Hay una solicitud pendiente.' : 'Sin solicitudes pendientes.' },
        ] } })
      case '/cuentas/501/certificado-cierre':
        expect(cerrada).toBe(true)
        return route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.5' })
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })

  await page.goto('/cuentas/501')
  await page.getByRole('tab', { name: 'Cierre', exact: true }).click()
  await expect(page.getByText('Hay tarjetas activas o pendientes.')).toBeVisible()
  await expect(page.getByText('Por verificar', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Solicitar cierre' })).toHaveCount(0)
  apta = true
  await page.getByRole('button', { name: 'Actualizar requisitos' }).click()
  await page.getByLabel('Motivo de cierre').fill(' Petición del titular ')
  await page.getByRole('button', { name: 'Solicitar cierre' }).click()
  await expect(page.getByRole('link', { name: '#12' })).toHaveAttribute('href', '/aprobaciones/12')
  await expect(page.getByRole('button', { name: 'Solicitar cierre' })).toHaveCount(0)

  cerrada = true
  await page.reload()
  await page.getByRole('tab', { name: 'Cierre', exact: true }).click()
  const descarga = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Descargar certificado de cierre' }).click()
  expect((await descarga).suggestedFilename()).toBe('certificado-cierre-501.pdf')
})

test.describe('E7-16 · pago por orden judicial desde las retenciones', () => {
  const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
  const cuenta = { idCuenta: 501, idCliente: 8, idProducto: 1, idAgencia: '001', numeroCuenta: '1000000501', tipoCuenta: 'Ahorro', estado: 'ACTIVA' }
  const destino = { idCuenta: 777, idCliente: 9, idProducto: 1, idAgencia: '001', numeroCuenta: '1000000777', tipoCuenta: 'Ahorro', estado: 'ACTIVA', nombreTitular: 'Beneficiaria QA' }
  const retencion = (idRetencion: number, tipoRetencion: string) => ({
    idRetencion, tipoRetencion, monto: '250.00', motivo: 'Embargo', documentoReferencia: 'OJ-2026-15', origen: 'Manual',
    montoSolicitado: '300.00', montoPagado: '25.00', remanente: '225.00', pendienteOrden: '275.00',
    fechaInicio: '2026-12-01', fechaFin: null, estado: 'Activa', motivoLiberacion: null, idSolicitud: null,
  })
  const documento = 'PDF ficticio de prueba judicial'
  const evidenciaSha256 = createHash('sha256').update(documento).digest('hex')
  const documento2 = documento + ' segunda instrucción'
  const huella2 = createHash('sha256').update(documento2).digest('hex')
  const archivo = {
    nombreOriginal: 'instruccion.pdf', tipoContenido: 'application/pdf', tamanoBytes: 31,
    estadoAnalisis: 'Limpio', version: 1, reemplazado: false, idArchivoAnterior: null,
    fechaSubida: '2026-12-15T12:00:00Z',
  }

  type Opciones = { actor?: 'preparador' | 'aprobador' | 'tercero'; sinEvidencia?: boolean; ordenCompleta?: boolean; rol?: string; estadoCuenta?: string }
  type Plan = {
    codigo: string; objetivo: string; tipo: string; estado: 'Pendiente' | 'Ejecutada';
    antes: Record<string, unknown>; despues: Record<string, unknown>; aplicar: () => void
  }
  const respuestaAceptada = (idSolicitud: number) => ({ status: 202, json: { idSolicitud, estado: 'Pendiente', requiereAprobacion: true } })
  async function irARetenciones(page: import('@playwright/test').Page) {
    await page.goto('/cuentas/501')
    await page.getByRole('tab', { name: 'Retenciones' }).click()
  }

  async function aprobarEnBandeja(page: import('@playwright/test').Page, id: number, opciones: Opciones) {
    opciones.actor = 'aprobador'
    await page.goto('/aprobaciones/' + id)
    await page.getByRole('button', { name: 'Aprobar', exact: true }).click()
    const dialogo = page.getByRole('dialog')
    await dialogo.getByLabel(/Comentario/).fill('Expediente cotejado')
    await dialogo.getByRole('button', { name: 'Aprobar', exact: true }).click()
    await expect(page.getByText('Se aplicó el cambio.')).toBeVisible()
  }

  async function escenario(page: import('@playwright/test').Page, permisos: string[], respuestas: { status: number; json: unknown }[], opciones: Opciones = {}) {
    const cuerpos: unknown[] = []
    const judicial = retencion(7, 'OrdenJudicial')
    if (opciones.ordenCompleta) {
      judicial.montoSolicitado = '250.00'
      judicial.pendienteOrden = '225.00'
    }
    const solicitudes = new Map<number, Plan>()
    const movimientos: Record<string, unknown>[] = []
    const solicitante = { sujeto: 'user_fixture_pago_judicial', nombre: 'Preparador QA', idInterno: 15 }
    const clases = ['ORDEN_PAGO_JUDICIAL', 'LEVANTAMIENTO_JUDICIAL'].map(codigo =>
      ({ codigo, nombre: codigo, obligatorioNatural: false, obligatorioJuridico: false }))

    await page.route('**/api/v1/**', async route => {
      const request = route.request()
      const url = new URL(request.url())
      const recurso = url.pathname.replace('/api/v1', '')
      const ajena = opciones.actor === 'aprobador' || opciones.actor === 'tercero'
      const puedeDecidir = opciones.actor === 'aprobador'
      const coincidencia = /^\/aprobaciones\/(\d+)(\/aprobar)?$/.exec(recurso)
      if (coincidencia) {
        const idSolicitud = Number(coincidencia[1])
        const plan = solicitudes.get(idSolicitud)
        if (!plan || opciones.actor === 'tercero') return route.fulfill({ status: 404, json: { code: 'SOLICITUD_NO_ENCONTRADA' } })
        if (coincidencia[2]) {
          expect(request.postDataJSON()).toEqual({ comentario: 'Expediente cotejado' })
          if (!puedeDecidir) return route.fulfill({ status: 403, json: { code: 'APROBADOR_ES_SOLICITANTE' } })
          plan.aplicar()
          plan.estado = 'Ejecutada'
          return route.fulfill({ json: { idSolicitud, estado: plan.estado } })
        }
        const pendiente = plan.estado === 'Pendiente'
        return route.fulfill({ json: {
          idSolicitud, codigoTransaccion: plan.codigo, tipoObjetivo: plan.tipo, idObjetivo: plan.objetivo,
          idAgencia: '001', estado: plan.estado, fechaSolicitud: '2026-12-16T19:00:00Z', solicitante,
          resolutor: null, fechaResolucion: null, comentario: null, codigoError: null,
          puedeAprobar: pendiente && puedeDecidir, puedeRechazar: pendiente && puedeDecidir,
          puedeCancelar: pendiente && !ajena, antes: plan.antes, despues: plan.despues,
          eventos: [{ estadoAnterior: null, estadoNuevo: plan.estado, comentario: null, responsable: null, fechaEvento: '2026-12-16T19:00:00Z' }],
        } })
      }
      switch (recurso) {
        case '/auth/me':
          return route.fulfill({ json: { idUsuario: ajena ? 'otra_persona_qa' : solicitante.sujeto, nombre: 'Persona QA', email: 'pago@example.invalid', roles: [opciones.rol ?? 'CUMPLIMIENTO'], permisos: [...permisos, ...(opciones.sinEvidencia ? [] : ['cli-archivo-ver']), ...(puedeDecidir ? ['ret-ejecutar:aprobar'] : [])], idOrganizacion: null, idAgencia: '001' } })
        case '/auth/agencias':
          return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false } })
        case '/catalogos/agencias':
          return route.fulfill({ json: [agencia] })
        case '/cuentas/501':
          return route.fulfill({ json: { ...cuenta, estado: opciones.estadoCuenta ?? cuenta.estado } })
        case '/cuentas/501/saldo':
          return route.fulfill({ json: { idCuenta: 501, saldo: 900, saldoRetenido: 250, saldoDisponible: 650, fechaConsulta: '2026-12-15T12:00:00Z' } })
        case '/cuentas/501/retenciones':
          if (request.method() === 'POST') {
            const cuerpo = request.postDataJSON()
            cuerpos.push(cuerpo)
            solicitudes.set(90, {
              codigo: 'CTA-RETENCION', tipo: 'CuentaRetencion', objetivo: '501', estado: 'Pendiente',
              antes: { retenido: '0.00' }, despues: { montoRetenido: cuerpo.monto }, aplicar: () => {
                Object.assign(judicial, { idSolicitud: 90, monto: cuerpo.monto, montoSolicitado: cuerpo.monto, remanente: cuerpo.monto, pendienteOrden: cuerpo.monto, montoPagado: '0.00' })
              },
            })
            return route.fulfill(respuestaAceptada(90))
          }
          return route.fulfill({ json: [judicial, retencion(8, 'Administrativa')] })
        case '/cuentas/501/movimientos':
          return route.fulfill({ json: { items: movimientos, total: movimientos.length, page: 1, pageSize: 20 } })
        case '/clientes/8/archivos':
          return route.fulfill({ json: { clases, maxBytes: 1000, archivos: [
            { ...archivo, idArchivo: 5, claseDocumento: 'ORDEN_PAGO_JUDICIAL' },
            { ...archivo, idArchivo: 6, claseDocumento: 'LEVANTAMIENTO_JUDICIAL', nombreOriginal: 'levantamiento.pdf' },
            { ...archivo, idArchivo: 7, claseDocumento: 'ORDEN_PAGO_JUDICIAL', nombreOriginal: 'instruccion-2.pdf' },
            { ...archivo, idArchivo: 10, claseDocumento: 'ORDEN_PAGO_JUDICIAL', estadoAnalisis: 'Pendiente' },
            { ...archivo, idArchivo: 11, claseDocumento: 'ORDEN_PAGO_JUDICIAL', reemplazado: true },
          ] } })
        case '/clientes/8/archivos/5/contenido':
        case '/clientes/8/archivos/6/contenido':
        case '/clientes/8/archivos/7/contenido':
          return route.fulfill({ contentType: 'application/pdf', headers: { 'content-disposition': 'attachment; filename="judicial.pdf"' }, body: recurso.includes('/7/') ? documento2 : documento })
        case '/cuentas/busqueda':
          expect(request.postDataJSON()).toMatchObject({ numeroCuenta: destino.numeroCuenta })
          return route.fulfill({ json: { items: [destino], total: 1 } })
        case '/cuentas/501/retenciones/7/ejecucion': {
          expect(request.method()).toBe('POST')
          const cuerpo = request.postDataJSON()
          cuerpos.push(cuerpo)
          const respuesta = respuestas.shift() ?? { status: 500, json: { code: 'SIN_RESPUESTA' } }
          if (respuesta.status === 202) {
            const idSolicitud = (respuesta.json as { idSolicitud: number }).idSolicitud
            const saldo = (Number(judicial.remanente) - Number(cuerpo.monto)).toFixed(2)
            const acumulado = (Number(judicial.montoPagado) + Number(cuerpo.monto)).toFixed(2)
            const pendiente = (Number(judicial.montoSolicitado) - Number(acumulado)).toFixed(2)
            const estado = Number(pendiente) > 0 ? 'Activa' : 'Ejecutada'
            solicitudes.set(idSolicitud, {
              codigo: 'RET-EJECUTAR', tipo: 'Retencion', objetivo: '501:7', estado: 'Pendiente',
              antes: { estado: judicial.estado, montoPagado: judicial.montoPagado, remanente: judicial.remanente },
              despues: { ...cuerpo, estado, montoPagado: acumulado, remanente: saldo, pendienteOrden: pendiente },
              aplicar: () => {
                Object.assign(judicial, { estado, montoPagado: acumulado, remanente: saldo, pendienteOrden: pendiente })
                movimientos.unshift({
                  idMovimiento: idSolicitud, idTransaccion: idSolicitud, numeroComprobante: 'QJD-' + idSolicitud,
                  tipoTransaccion: 'Ejecucion_Retencion', tipoMovimiento: 'D', rolCuenta: 'Origen',
                  monto: Number(cuerpo.monto), saldoAnterior: 900, saldoPosterior: 900 - Number(cuerpo.monto),
                  fechaContable: '2026-12-16', fechaHoraSistema: '2026-12-16T19:05:00Z', idCanal: 1,
                })
              },
            })
          }
          return route.fulfill(respuesta)
        }
        case '/cuentas/501/retenciones/7/liberacion': {
          const cuerpo = request.postDataJSON()
          cuerpos.push(cuerpo)
          solicitudes.set(92, {
            codigo: 'CTA-LIBERACION', tipo: 'Retencion', objetivo: '501:7', estado: 'Pendiente',
            antes: { estado: 'Activa', remanente: judicial.remanente },
            despues: { ...cuerpo, estado: 'Liberada', montoLiberado: judicial.remanente, remanente: '0.00' },
            aplicar: () => Object.assign(judicial, { estado: 'Liberada', remanente: '0.00', pendienteOrden: '0.00' }),
          })
          return route.fulfill(respuestaAceptada(92))
        }
        default:
          return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
      }
    })
    await irARetenciones(page)
    return cuerpos
  }

  test('verifica el destino, explica el rechazo de la referencia y envía la solicitud a aprobación', async ({ page }) => {
    const cuerpos = await escenario(page, ['cta-retencion', 'ret-ejecutar'], [
      { status: 422, json: { code: 'REFERENCIA_JUDICIAL_INVALIDA', detail: 'La referencia no coincide con la orden.' } },
      { status: 202, json: { idSolicitud: 91, estado: 'Pendiente', requiereAprobacion: true } },
    ])
    await expect(page.getByRole('button', { name: 'Solicitar pago judicial' })).toHaveCount(1)
    await expect(page.getByText(/Orden original:.*300,00/)).toBeVisible()
    await page.getByRole('button', { name: 'Solicitar pago judicial' }).click()
    await page.getByLabel('Cuenta de destino').fill(destino.numeroCuenta)
    await page.getByLabel('Referencia de la orden judicial').fill('OJ-OTRA')
    await page.getByRole('button', { name: 'Verificar cuenta de destino' }).click()
    await expect(page.getByText('Destino: 1000000777 · Beneficiaria QA')).toBeVisible()
    await page.getByLabel('Monto del abono (USD)').fill('40.25')
    await page.getByLabel('ID del beneficiario indicado en la orden').fill('9')
    await page.getByLabel('Instrucción de pago judicial').selectOption('5')
    await page.getByRole('button', { name: 'Enviar a aprobación' }).click()
    await expect(page.getByText('La referencia no coincide con el documento de la orden judicial.')).toBeVisible()
    await page.getByLabel('Referencia de la orden judicial').fill('OJ-2026-15')
    await page.getByRole('button', { name: 'Enviar a aprobación' }).click()
    await expect(page.getByText('Solicitud #91 enviada a aprobación.')).toBeVisible()
    expect(cuerpos).toEqual([
      { medio: 'Interna', idCuentaDestino: 777, referenciaJudicial: 'OJ-OTRA', monto: '40.25', idClienteBeneficiario: 9, evidenciaSha256 },
      { medio: 'Interna', idCuentaDestino: 777, referenciaJudicial: 'OJ-2026-15', monto: '40.25', idClienteBeneficiario: 9, evidenciaSha256 },
    ])
  })

  test('avisa que la función no está habilitada mientras el backend responda 503', async ({ page }) => {
    await escenario(page, ['cta-retencion', 'ret-ejecutar'], [
      { status: 503, json: { code: 'PAGO_JUDICIAL_NO_CONFIGURADO', detail: 'Falta configurar el pago judicial.' } },
    ])
    await page.getByRole('button', { name: 'Solicitar pago judicial' }).click()
    await page.getByLabel('Cuenta de destino').fill(destino.numeroCuenta)
    await page.getByLabel('Referencia de la orden judicial').fill('OJ-2026-15')
    await page.getByRole('button', { name: 'Verificar cuenta de destino' }).click()
    await page.getByLabel('Monto del abono (USD)').fill('10')
    await page.getByLabel('ID del beneficiario indicado en la orden').fill('9')
    await page.getByLabel('Instrucción de pago judicial').selectOption('5')
    await page.getByRole('button', { name: 'Enviar a aprobación' }).click()
    await expect(page.getByText(/todavía no está habilitado en la institución/)).toBeVisible()
  })

  test('sin ret-ejecutar no se ofrece el pago', async ({ page }) => {
    await escenario(page, ['cta-retencion'], [])
    await expect(page.getByRole('button', { name: 'Solicitar liberación' })).toHaveCount(2)
    await expect(page.getByRole('button', { name: 'Solicitar pago judicial' })).toHaveCount(0)
  })

  test('rechaza un abono superior al remanente y orienta a consultar si el envío queda incierto', async ({ page }) => {
    const cuerpos = await escenario(page, ['cta-retencion', 'ret-ejecutar'], [
      { status: 500, json: { code: 'SIN_RESPUESTA' } },
    ])
    await page.getByRole('button', { name: 'Solicitar pago judicial' }).click()
    await page.getByLabel('Cuenta de destino').fill(destino.numeroCuenta)
    await page.getByLabel('Referencia de la orden judicial').fill('OJ-2026-15')
    await page.getByRole('button', { name: 'Verificar cuenta de destino' }).click()
    await page.getByLabel('Monto del abono (USD)').fill('225.01')
    await page.getByLabel('ID del beneficiario indicado en la orden').fill('9')
    await page.getByLabel('Instrucción de pago judicial').selectOption('5')
    const enviar = page.getByRole('button', { name: 'Enviar a aprobación' })
    await enviar.click()
    await expect(page.getByText('El abono supera el remanente retenido.')).toBeVisible()
    expect(cuerpos).toHaveLength(0)
    await page.getByLabel('Monto del abono (USD)').fill('225')
    await enviar.click()
    await expect(page.getByRole('link', { name: 'Consultar solicitudes antes de reintentar' })).toHaveAttribute('href', '/aprobaciones')
    await expect(enviar).toBeDisabled()
    expect(cuerpos).toHaveLength(1)
  })

  test('el levantamiento judicial exige y envía la huella de su clase documental', async ({ page }) => {
    const cuerpos = await escenario(page, ['cta-retencion'], [])
    await page.getByRole('article').filter({ hasText: 'Orden judicial' }).getByRole('button', { name: 'Solicitar liberación' }).click()
    await page.getByLabel('Motivo').fill('Orden de levantamiento verificada')
    const enviar = page.getByRole('button', { name: 'Enviar a aprobación' })
    await expect(enviar).toBeDisabled()
    await page.getByLabel('Levantamiento judicial').selectOption('6')
    await enviar.click()
    await expect(page.getByText('Solicitud #92 enviada a aprobación.')).toBeVisible()
    expect(cuerpos).toEqual([{ motivo: 'Orden de levantamiento verificada', evidenciaSha256 }])
  })

  test('el alta conserva referencia y fecha y requiere otra persona para inmovilizar fondos', async ({ page }) => {
    const opciones: Opciones = {}
    const cuerpos = await escenario(page, ['cta-retencion'], [], opciones)
    await page.getByRole('button', { name: 'Solicitar retención' }).click()
    await page.getByLabel('Monto (USD)').fill('300.75')
    await page.getByLabel('Documento de referencia').fill('OJ-2026-21')
    await page.getByLabel('Motivo').fill('Embargo judicial')
    await page.getByLabel('Fecha fin (opcional)').fill('2026-12-31')
    await page.getByRole('button', { name: 'Enviar a aprobación' }).click()
    await page.getByRole('link', { name: 'Solicitud #90' }).click()
    await expect(page.getByRole('button', { name: 'Cancelar solicitud' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Aprobar', exact: true })).toHaveCount(0)
    expect(cuerpos).toEqual([{ tipoRetencion: 'OrdenJudicial', monto: '300.75', motivo: 'Embargo judicial', documentoReferencia: 'OJ-2026-21', fechaFin: '2026-12-31' }])
    await aprobarEnBandeja(page, 90, opciones)
    await irARetenciones(page)
    await expect(page.getByRole('link', { name: 'Solicitud de retención #90' })).toBeVisible()
  })

  test('un abono parcial y el abono final conservan sus comprobantes tras E0-08', async ({ page }) => {
    test.setTimeout(90_000)
    const opciones: Opciones = { ordenCompleta: true }
    const cuerpos = await escenario(page, ['cta-retencion', 'ret-ejecutar'], [respuestaAceptada(91), respuestaAceptada(93)], opciones)
    async function solicitarAbono(importe: string, documento: string) {
      await page.getByRole('button', { name: 'Solicitar pago judicial' }).click()
      await page.getByLabel('Cuenta de destino').fill(destino.numeroCuenta)
      await page.getByLabel('Referencia de la orden judicial').fill('OJ-2026-15')
      await page.getByRole('button', { name: 'Verificar cuenta de destino' }).click()
      await page.getByLabel('Monto del abono (USD)').fill(importe)
      await page.getByLabel('ID del beneficiario indicado en la orden').fill('9')
      const archivos = page.getByLabel('Instrucción de pago judicial')
      await expect(archivos.locator('option')).toHaveCount(3)
      await archivos.selectOption(documento)
      await page.getByRole('button', { name: 'Enviar a aprobación' }).click()
    }
    await solicitarAbono('100', '5')
    await page.getByRole('link', { name: 'Solicitud #91' }).click()
    await expect(page.getByText('Huella SHA-256 de la instrucción')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Aprobar', exact: true })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Consultar movimientos y comprobantes' })).toHaveCount(0)
    opciones.actor = 'tercero'
    await page.goto('/aprobaciones/91')
    await expect(page.getByRole('button', { name: 'Aprobar', exact: true })).toHaveCount(0)
    await aprobarEnBandeja(page, 91, opciones)
    await page.getByRole('link', { name: 'Consultar movimientos y comprobantes' }).click()
    await expect(page.getByText('QJD-91')).toBeVisible()

    opciones.actor = 'preparador'
    await irARetenciones(page)
    const orden = page.getByRole('article').filter({ hasText: 'Orden judicial' })
    await expect(orden).toContainText(/Activa.*Pagado:.*125,00.*Remanente retenido:.*125,00/)
    await solicitarAbono('125', '7')
    await expect(page.getByRole('link', { name: 'Solicitud #93' })).toBeVisible()
    await aprobarEnBandeja(page, 93, opciones)
    await page.getByRole('link', { name: 'Consultar movimientos y comprobantes' }).click()
    await expect(page.getByText('QJD-93')).toBeVisible()
    await irARetenciones(page)
    await expect(orden).toContainText(/Ejecutada.*Pagado:.*250,00.*Remanente retenido:.*0,00/)
    await expect(orden.getByRole('button', { name: /Solicitar pago|Solicitar liberación/ })).toHaveCount(0)
    expect(cuerpos).toMatchObject([{ monto: '100', evidenciaSha256 }, { monto: '125', evidenciaSha256: huella2 }])
  })

  test('el levantamiento aprobado aplica solo al remanente y conserva los pagos previos', async ({ page }) => {
    const opciones: Opciones = { estadoCuenta: 'BLOQUEADA' }
    await escenario(page, ['cta-retencion', 'ret-ejecutar'], [], opciones)
    const orden = page.getByRole('article').filter({ hasText: 'Orden judicial' })
    await expect(orden.getByRole('button', { name: 'Solicitar pago judicial' })).toBeVisible()
    await orden.getByRole('button', { name: 'Solicitar liberación' }).click()
    await page.getByLabel('Motivo').fill('Levantamiento documentado')
    await page.getByLabel('Levantamiento judicial').selectOption('6')
    await page.getByRole('button', { name: 'Enviar a aprobación' }).click()
    await expect(page.getByRole('link', { name: 'Solicitud #92' })).toBeVisible()
    await expect(orden).toContainText(/Activa.*Remanente retenido:.*225,00/)
    await aprobarEnBandeja(page, 92, opciones)
    await expect(page.getByText('Huella SHA-256 del levantamiento')).toBeVisible()
    await irARetenciones(page)
    await expect(orden).toContainText(/Liberada.*Pagado:.*25,00.*Remanente retenido:.*0,00/)
    await expect(orden.getByRole('button')).toHaveCount(0)
  })

  test('el acceso a documentos es obligatorio para las acciones judiciales', async ({ page }) => {
    await escenario(page, ['cta-retencion', 'ret-ejecutar'], [], { sinEvidencia: true })
    const orden = page.getByRole('article').filter({ hasText: 'Orden judicial' })
    await expect(orden.getByText(/Necesitas acceso a los archivos del titular/)).toBeVisible()
    await expect(orden.getByRole('button')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Solicitar liberación' })).toHaveCount(1)
  })

  test('un asesor con permiso de consulta no obtiene acciones de gestión', async ({ page }) => {
    await escenario(page, ['cta-retencion', 'ret-ejecutar'], [], { rol: 'ASESOR' })
    await expect(page.getByRole('heading', { name: 'Retenciones', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: /Solicitar retención|Solicitar pago|Solicitar liberación/ })).toHaveCount(0)
  })

})
