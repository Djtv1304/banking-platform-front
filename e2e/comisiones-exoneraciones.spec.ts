import { expect, test, type Page } from '@playwright/test'

/*
 * E7-05 / E1-12 · Asociación de comisiones a tipos de transacción y reglas de exoneración, con respuestas simuladas
 * del contrato de develop (parametros/router.py y service.py). No certifica nada contra Azure.
 */

const canales = [{ idCanal: 1, codigoCanal: 'VENT', nombreCanal: 'Ventanilla', requiereTarjeta: false, requierePin: false, requiereTerminal: false, requiereJornadaCaja: true, modo: 'Presencial' }]
const grupos = [{ idGrupoProducto: 1, codigo: 'AHORRO', nombre: 'Ahorros', naturaleza: 'Cuenta', descripcion: null, orden: 1, estado: 'A' }]
const productos = [{
  idProducto: 10, codigoProducto: 'AHO', nombreProducto: 'Ahorro a la vista', descripcion: null, tipoProducto: 'Cuenta', montoAperturaMinimo: 10,
  idTipoCredito: null, idRed: null, tipoCuenta: 'Ahorros', permiteOperacionesPresenciales: true,
  subproductos: [{ idSubProducto: 31, codigoSubProducto: 'AHO-J', nombreSubProducto: 'Ahorro joven', tipoTarjeta: null }],
}]
const descriptorComisiones = {
  clave: 'comisiones', nombre: 'Comisiones y recargos', descripcion: 'Cobros por canal', permiteCrear: false, permiteEliminar: false, ambito: 'productos',
  campos: [{ nombre: 'codigoComision', etiqueta: 'Código', tipo: 'texto', editable: false, nulo: false }],
}
const comision = {
  idComision: 5, codigoComision: 'COM-RET', tipoComision: 'Retiro', tipoCalculo: 'Fijo', valor: 0.5, montoMinimo: null, montoMaximo: null,
  idCanal: 1, descripcion: 'Retiro en ventanilla', vigenciaDesde: '2026-01-01', vigenciaHasta: null, estado: 'A', idCuentaContableIngreso: null,
  asociaciones: [{ idComisionTipoTransaccion: 1, codigoTipoTransaccion: 'Retiro', vigenciaDesde: '2026-01-01', vigenciaHasta: null, estado: 'A', registradoPor: 1 }],
}
const regla = {
  idExoneracion: 9, idComision: 5, idProducto: 10, idSubProducto: 31, tipoCliente: 'Natural', operacionesGratisMes: 2, porcentajeExonerado: '100.00',
  vigenciaDesde: '2026-06-01', vigenciaHasta: null, estado: 'A', codigo: 'JOVEN-NAT', prioridad: 10, creadoPor: 1, fechaCreacion: '2026-05-30T10:00:00',
}

async function preparar(page: Page, { roles, rechazo, web = false }: { roles: string[]; rechazo?: string; web?: boolean }) {
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00-05:00'))
  const canalWeb = { ...canales[0], idCanal: 20, codigoCanal: 'WEB', nombreCanal: 'Web' }
  const escrituras: { metodo: string; recurso: string; body: unknown }[] = []
  const reglas = [{ ...regla }]
  const ajenas: string[] = []
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const recurso = url.pathname.replace('/api/v1', '')
    const metodo = request.method()
    // Solo las escrituras del módulo: el aviso de inactividad renueva la sesión por su cuenta
    if (metodo !== 'GET' && recurso.startsWith('/parametros/')) escrituras.push({ metodo, recurso, body: request.postDataJSON() })
    switch (recurso) {
      case '/institucion':
        return route.fulfill({ json: { nombre: 'EnquoCoop', logoUrl: null, sitioWeb: null, origen: 'ENTORNO' } })
      case '/auth/me':
        return route.fulfill({ json: { idUsuario: 'qa', nombre: 'Operador QA', email: 'qa@example.invalid', roles, permisos: roles.includes('ADMIN') ? ['prd-consultar', 'prd-editar'] : ['prd-consultar'], idOrganizacion: null, idAgencia: '001' } })
      case '/auth/agencias': {
        const matriz = { idAgencia: '001', codigo: 'Matriz QA', nombre: 'Matriz QA', estado: 'A', principal: true }
        return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [matriz], agenciasPermitidas: [matriz], requiereSeleccionAgencia: false, alcanceGlobal: true, accesoTodasAgencias: true, agenciaEsMatriz: true } })
      }
      case '/aprobaciones/accesos':
        return route.fulfill({ json: { puedeVer: true, puedeSolicitar: true, pendientesParaMi: 0, diasResaltar: 5 } })
      case '/catalogos/canales':
        return route.fulfill({ json: [...canales, canalWeb] })
      case '/catalogos/productos':
        return route.fulfill({ json: productos })
      case '/productos':
        return route.fulfill({ json: [] })
      case '/productos/grupos':
        return route.fulfill({ json: grupos })
      case '/catalogos/administracion':
        return route.fulfill({ json: [descriptorComisiones] })
      case '/catalogos/administracion/comisiones':
        return route.fulfill({ json: [{ id: '5', estado: 'A', codigoComision: 'COM-RET', grupo: null }] })
      case '/contabilidad/cuentas-contables':
        return route.fulfill({ json: [] })
      case '/parametros/tema':
        if (metodo === 'GET') return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
        ajenas.push(`${metodo} ${recurso}`)
        return route.fulfill({ status: 405 })
      case '/parametros/comisiones':
        if (metodo === 'GET') return route.fulfill({ json: [web ? { ...comision, idCanal: canalWeb.idCanal } : comision] })
        if (rechazo) return route.fulfill({ status: 409, json: { code: rechazo, detail: 'Otra comisión activa ya cobra esa operación en el canal.' } })
        return route.fulfill({ status: 201, json: comision })
      case '/parametros/comisiones/5/tarifa':
        return route.fulfill({ json: { idComision: 5, valor: '0.5000', vigenciaDesde: '2026-01-01', vigenciaHasta: null } })
      case '/parametros/comisiones/5':
        return route.fulfill({ status: 202, json: { idSolicitud: 12, estado: 'Pendiente', requiereAprobacion: true } })
      case '/parametros/exoneraciones':
        if (metodo === 'GET') return route.fulfill({ json: reglas })
        // #759 · el código es único entre todas las reglas
        if (reglas.some((r) => r.codigo !== null && r.codigo === (request.postDataJSON() as { codigo: string | null }).codigo)) {
          return route.fulfill({ status: 409, json: { code: 'EXONERACION_CODIGO_DUPLICADO', detail: 'El código ya existe.' } })
        }
        reglas.push({ ...regla, ...(request.postDataJSON() as object), idExoneracion: 10 })
        return route.fulfill({ status: 201, json: reglas.at(-1) })
      case '/parametros/exoneraciones/9':
        Object.assign(reglas[0], request.postDataJSON())
        return route.fulfill({ json: reglas[0] })
      default:
        // El resto del shell (menú, avisos) no es del escenario; una ruta de parámetros sin simular sí es un fallo
        if (recurso.startsWith('/parametros/')) ajenas.push(`${metodo} ${recurso}`)
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })
  return { escrituras, ajenas }
}

async function abrirComision(page: Page, accion: 'Editar' | 'Consultar') {
  await page.goto('/productos?grupo=AHORRO')
  await page.getByRole('button', { name: 'Comisiones y recargos' }).click()
  await page.getByRole('button', { name: `${accion} registro 5` }).click()
  return page.getByRole('dialog', { name: 'COM-RET' })
}

test('el administrador asocia la comisión a un tipo de transacción en su canal', async ({ page }) => {
  const { escrituras, ajenas } = await preparar(page, { roles: ['ADMIN'] })
  const dialogo = await abrirComision(page, 'Editar')
  const seccion = dialogo.getByRole('region', { name: 'Tipos de transacción · Ventanilla' })
  await expect(seccion.getByRole('listitem').filter({ hasText: 'Retiro' })).toContainText('Activa')

  const formulario = seccion.getByRole('form', { name: 'Asociar a un tipo de transacción' })
  await formulario.getByRole('button', { name: 'Asociar' }).click()
  await expect(seccion.getByRole('alert')).toHaveText('Elige el tipo de transacción.')
  expect(escrituras).toEqual([])

  await formulario.getByLabel('Tipo de transacción').selectOption('Deposito')
  await formulario.getByLabel('Desde').fill('2027-01-01')
  await formulario.getByRole('button', { name: 'Asociar' }).click()
  await expect(seccion.getByText('Asociación registrada.')).toBeVisible()
  expect(escrituras).toEqual([{
    metodo: 'POST', recurso: '/parametros/comisiones',
    body: { idComision: 5, idCanal: 1, codigoTipoTransaccion: 'Deposito', vigenciaDesde: '2027-01-01', vigenciaHasta: null },
  }])
  expect(ajenas).toEqual([])
})

test('un solapamiento de vigencias queda visible con el detalle del backend', async ({ page }) => {
  await preparar(page, { roles: ['ADMIN'], rechazo: 'COMISION_VIGENCIA_SOLAPADA' })
  const dialogo = await abrirComision(page, 'Editar')
  const formulario = dialogo.getByRole('form', { name: 'Asociar a un tipo de transacción' })
  await formulario.getByLabel('Tipo de transacción').selectOption('Retiro')
  await formulario.getByRole('button', { name: 'Asociar' }).click()
  await expect(dialogo.getByText('Otra comisión activa ya cobra esa operación en el canal.')).toBeVisible()
})

test('impide asociar una comisión WEB a transferencias internas aunque cambie el identificador del canal', async ({ page }) => {
  const { escrituras } = await preparar(page, { roles: ['ADMIN'], web: true })
  const dialogo = await abrirComision(page, 'Editar')
  const seccion = dialogo.getByRole('region', { name: 'Tipos de transacción · Web' })
  const formulario = seccion.getByRole('form', { name: 'Asociar a un tipo de transacción' })
  await formulario.getByLabel('Tipo de transacción').selectOption('Transferencia_Enviada')
  await formulario.getByRole('button', { name: 'Asociar' }).click()
  await expect(seccion.getByRole('alert')).toContainText('Las transferencias internas por WEB no tienen comisión.')
  expect(escrituras).toHaveLength(0)
})

test('normaliza la tarifa decimal y muestra el vínculo a la solicitud de aprobación', async ({ page }) => {
  const { escrituras } = await preparar(page, { roles: ['ADMIN'] })
  const dialogo = await abrirComision(page, 'Editar')
  await dialogo.getByLabel('Nuevo valor').fill('1,2345')
  await dialogo.getByLabel('Inicio de vigencia').fill('2027-01-01')
  await dialogo.getByRole('button', { name: 'Enviar a aprobación' }).click()
  await expect(dialogo.getByRole('link', { name: 'Consultar estado en Aprobaciones' })).toHaveAttribute('href', '/aprobaciones/12')
  expect(escrituras).toEqual([{
    metodo: 'PATCH', recurso: '/parametros/comisiones/5', body: { valor: '1.2345', vigenciaDesde: '2027-01-01' },
  }])
})

test('el administrador crea una regla por subproducto y desactiva una que ya rige', async ({ page }) => {
  const { escrituras, ajenas } = await preparar(page, { roles: ['ADMIN'] })
  const dialogo = await abrirComision(page, 'Editar')
  const seccion = dialogo.getByRole('region', { name: 'Reglas de exoneración' })
  await expect(seccion.getByText('JOVEN-NAT · Ahorro joven · Persona natural')).toBeVisible()
  await expect(seccion.getByText('Prioridad 10')).toBeVisible()
  await expect(seccion.getByText('Exonera el 100,00 % · 2 operaciones gratis al mes')).toBeVisible()
  // Ya empezó a regir: el backend solo admite cambiarle el estado
  await expect(seccion.getByRole('button', { name: 'Editar' })).toHaveCount(0)

  await seccion.getByRole('button', { name: 'Nueva regla' }).click()
  const formulario = seccion.getByRole('form', { name: 'Nueva regla de exoneración' })
  await formulario.getByRole('combobox', { name: /^Producto/ }).selectOption('10')
  await formulario.getByLabel('Subproducto').selectOption('31')
  await formulario.getByLabel('Tipo de cliente').selectOption('Juridico')
  await formulario.getByLabel('Porcentaje exonerado').fill('150')
  await formulario.getByRole('button', { name: 'Guardar regla' }).click()
  await expect(formulario.getByRole('alert')).toContainText('de 0 a 100')

  await formulario.getByLabel('Porcentaje exonerado').fill('50')
  await formulario.getByLabel('Desde').fill('2027-01-01')
  await expect(formulario.getByLabel('Prioridad')).toHaveValue('100')
  const prioridad = formulario.getByLabel('Prioridad')
  await prioridad.fill('5')
  await prioridad.pressSequentially('e-+')
  await expect(prioridad).toHaveValue('5')
  const pegado = await prioridad.evaluate(input => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text', '999999')
    return input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
  })
  expect(pegado).toBe(false)
  await expect(prioridad).toHaveValue('5')
  await formulario.getByLabel('Código (opcional)').fill('joven-nat')
  await formulario.getByRole('button', { name: 'Guardar regla' }).click()
  await expect(formulario.getByRole('alert')).toHaveText('Ya existe otra regla con ese código. Usa otro o déjalo vacío.')

  await formulario.getByLabel('Código (opcional)').fill('joven-jur')
  await formulario.getByRole('button', { name: 'Guardar regla' }).click()
  await expect(seccion.getByText('Regla registrada.')).toBeVisible()
  await expect(seccion.getByText('JOVEN-JUR · Ahorro joven · Persona jurídica')).toBeVisible()

  await seccion.getByRole('listitem').filter({ hasText: 'Persona natural' }).getByRole('button', { name: 'Desactivar' }).click()
  await expect(seccion.getByText('Regla desactivada.')).toBeVisible()
  expect(escrituras).toEqual([
    ...['JOVEN-NAT', 'JOVEN-JUR'].map((codigo) => ({
      metodo: 'POST', recurso: '/parametros/exoneraciones',
      body: { idComision: 5, idProducto: 10, idSubProducto: 31, tipoCliente: 'Juridico', operacionesGratisMes: null, porcentajeExonerado: '50.00', vigenciaDesde: '2027-01-01', vigenciaHasta: null, estado: 'A', codigo, prioridad: 5 },
    })),
    { metodo: 'PATCH', recurso: '/parametros/exoneraciones/9', body: { estado: 'I' } },
  ])
  expect(ajenas).toEqual([])
})

test('el supervisor consulta asociaciones y reglas sin poder cambiarlas', async ({ page }) => {
  const { escrituras } = await preparar(page, { roles: ['SUPERVISOR'] })
  const dialogo = await abrirComision(page, 'Consultar')
  await expect(dialogo.getByText('Ahorro joven · Persona natural')).toBeVisible()
  await expect(dialogo.getByRole('form', { name: 'Asociar a un tipo de transacción' })).toHaveCount(0)
  await expect(dialogo.getByRole('button', { name: /Nueva regla|Desactivar/ })).toHaveCount(0)
  expect(escrituras).toEqual([])
})
