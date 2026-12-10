import { expect, test } from '@playwright/test'
import { simularSesionCredito } from './sesion-credito'

const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Agencia QA', estado: 'A', principal: true }
const cliente = {
  idCliente: 42, identificacion: '******4065', tipoDocumento: 'C', tipoCliente: 'Natural',
  nombres: 'Ana QA', apellidos: 'Prueba', razonSocial: null, estado: 'Activo',
  email: 'a***@example.invalid', telefonoCelular: '******4567', telefonoConvencional: null,
  nombreComercial: null, estadoCivil: 'Soltero', idActividadEconomica: null,
  fechaNacimiento: null, fechaNacimientoEnmascarada: '2000', fechaRegistro: '2026-11-06T10:00:00Z',
  direcciones: [], emailVerificado: false, idAgenciaRegistro: '001',
}

test('simula sin crear una solicitud y conserva las condiciones en la ficha del cliente', async ({ page }) => {
  let solicitudes = 0
  await page.route('**/api/v1/**', async route => {
    const request = route.request()
    const recurso = new URL(request.url()).pathname
    switch (recurso) {
      case '/api/v1/catalogos/productos':
        return route.fulfill({ json: [{
          idProducto: 9, codigoProducto: 'CRE', nombreProducto: 'Consumo QA', tipoProducto: 'Credito',
          idTipoCredito: 1, montoAperturaMinimo: null, idRed: null, tipoCuenta: null,
          permiteOperacionesPresenciales: true,
          subproductos: [{ idSubProducto: 41, codigoSubProducto: 'CRE-QA', nombreSubProducto: 'Consumo individual', tipoTarjeta: null }],
        }] })
      case '/api/v1/creditos/simulaciones':
        expect(request.postDataJSON()).toMatchObject({ idSubProducto: 41, monto: '500', plazoMeses: 6 })
        return route.fulfill({ json: {
          cuotaReferencial: '85.00', totalIntereses: '10.00', totalSeguros: '0.00', totalImpuestos: '0.00',
          costoTotal: '510.00', tasaNominalAnual: '0.12',
          plan: [{ numero: 1, vencimiento: '2027-01-09', capital: '83.33', interes: '1.67', valor: '85.00' }],
        } })
      case '/api/v1/creditos/solicitudes':
        if (request.method() === 'POST') solicitudes++
        return route.fulfill({ json: [] })
      case '/api/v1/clientes/busqueda':
        return route.fulfill({ json: { items: [cliente], page: 1, pageSize: 10, total: 1 } })
      case '/api/v1/clientes/42':
        return route.fulfill({ json: cliente })
      case '/api/v1/reportes':
        return route.fulfill({ json: [] })
      default:
        return route.fulfill({ status: 404 })
    }
  })
  await simularSesionCredito(page, { idUsuario: 'asesor_qa', nombre: 'Asesor QA', email: 'asesor@example.invalid', roles: ['ASESOR'], permisos: [] }, agencia)
  await page.goto('/creditos')
  await expect(page.getByRole('heading', { name: 'Resumen de créditos' })).toBeVisible()
  const resumen = page.getByRole('region', { name: 'Resumen de créditos' })
  await expect(resumen.getByRole('link', { name: /Desembolsos/ })).toHaveCount(0)
  await resumen.getByRole('link', { name: /Simulador/ }).click()
  await page.getByLabel('Subproducto').selectOption('41')
  await page.getByLabel('Monto (USD)').fill('500')
  await page.getByLabel('Plazo en meses').fill('6')
  await page.getByRole('button', { name: 'Simular', exact: true }).click()
  await expect(page.getByRole('table', { name: 'Tabla de amortización' })).toBeVisible()
  await page.getByRole('link', { name: 'Crear solicitud con esta simulación' }).click()
  await page.getByLabel('Nombre o razón social').fill('Ana QA')
  await page.getByRole('link', { name: 'Ana QA Prueba' }).click()
  await expect(page).toHaveURL(/clientes-busqueda\/42#ficha-solicitudes$/)
  await expect(page.getByLabel('Monto (USD)')).toHaveValue('500')
  await expect(page.getByLabel('Plazo en meses')).toHaveValue('6')
  await expect(page.getByLabel('Subproducto')).toHaveValue('41')
  expect(solicitudes).toBe(0)
})

test('abre CRE-01 desde Créditos y exporta el mismo conjunto de filtros', async ({ page }) => {
  await page.route('**/api/v1/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.pathname === '/api/v1/reportes') return route.fulfill({ json: [{
      codigo: 'CRE-01', nombre: 'Cartera de créditos', modulo: 'Créditos',
      filtros: [{ nombre: 'corte', etiqueta: 'Fecha contable cerrada', tipo: 'fecha', obligatorio: true, opciones: [] }],
      columnas: [{ clave: 'agencia', titulo: 'Agencia', tipo: 'texto', total: false },
        { clave: 'capital', titulo: 'Capital pendiente', tipo: 'numero', total: true }],
      formatos: ['CSV', 'PDF'], rangoMaximoDias: 1,
    }] })
    if (url.pathname === '/api/v1/reportes/CRE-01/vista') {
      expect(request.postDataJSON().filtros).toEqual({ corte: '2026-12-09' })
      return route.fulfill({ json: {
        items: [{ agencia: '001', capital: 5175 }], totales: { capital: 5175 }, total: 1, page: 1, pageSize: 50,
      } })
    }
    if (url.pathname === '/api/v1/reportes/CRE-01/exportacion') {
      expect(request.postDataJSON()).toEqual({ filtros: { corte: '2026-12-09' } })
      expect(url.searchParams.get('formato')).toBe('CSV')
      return route.fulfill({ contentType: 'text/csv', headers: { 'content-disposition': 'attachment; filename="cartera.csv"' }, body: 'Agencia,Capital\n001,5175.00\n' })
    }
    return route.fulfill({ status: 404 })
  })
  await simularSesionCredito(page, {
    idUsuario: 'contador_qa', nombre: 'Contador QA', email: 'contador@example.invalid',
    roles: ['CONTADOR'], permisos: ['org-exportar', 'cre-exportar'],
  }, agencia)
  await page.goto('/creditos')
  await page.getByRole('region', { name: 'Resumen de créditos' }).getByRole('link', { name: /Cartera de créditos/ }).click()
  await expect(page).toHaveURL(/reportes\/CRE-01$/)
  await page.getByLabel('Fecha contable cerrada').fill('2026-12-09')
  await page.getByRole('button', { name: 'Generar vista previa' }).click()
  await expect(page.getByRole('table').getByRole('cell', { name: '001' })).toBeVisible()
  const [archivo] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar CSV' }).click(),
  ])
  expect(archivo.suggestedFilename()).toBe('cartera.csv')
})


test('lleva al aprobador desde el resumen a la bandeja autorizada y conserva la vista al volver', async ({ page }) => {
  let consultaResumen = false
  let consultasCondiciones = 0
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/v1/creditos/solicitudes') {
      if (url.searchParams.get('limite') === '1') consultaResumen = true
      return route.fulfill({ json: [{ idSolicitud: 59, numeroSolicitud: 'QA-59', monto: '500', plazoMeses: 12 }] })
    }
    if (url.pathname === '/api/v1/creditos/refinanciaciones/pendientes') {
      consultasCondiciones++
      return route.fulfill({ json: [] })
    }
    return route.fulfill({ status: 404 })
  })
  await simularSesionCredito(page, {
    idUsuario: 'aprobador_qa', nombre: 'Aprobador QA', email: 'aprobador@example.invalid',
    roles: ['APROBADOR_CREDITO'], permisos: ['cre-solicitar:aprobar'],
  }, agencia)
  await page.goto('/creditos')
  await expect(page.getByText('Agencia operativa 001')).toBeVisible()
  await page.getByRole('link', { name: 'Hay solicitudes de crédito por revisar' }).click()
  await expect(page).toHaveURL(/aprobaciones\?vista=solicitudes/)
  expect(consultaResumen).toBeTruthy()
  await expect(page.getByRole('button', { name: /QA-59/ })).toBeVisible()
  expect(consultasCondiciones).toBe(0)
  const vistas = page.getByRole('navigation', { name: 'Vistas de aprobaciones' })
  await expect(vistas.getByRole('link', { name: 'Solicitudes de crédito' })).toHaveAttribute('aria-current', 'page')
  await vistas.getByRole('link', { name: 'Revisiones de condiciones' }).click()
  await expect(page).toHaveURL(/aprobaciones\?vista=condiciones/)
  await expect(page.getByText('No tienes revisiones pendientes en esta agencia.')).toBeVisible()
  await expect(page.getByRole('button', { name: /QA-59/ })).toHaveCount(0)
  await page.goBack()
  await expect(page.getByRole('button', { name: /QA-59/ })).toBeVisible()
})
