import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

test.use({ locale: 'es-EC' })

const campo = (nombre: string, etiqueta: string, editable = true) => ({ nombre, etiqueta, tipo: 'texto', editable, nulo: false })
const canales = {
  clave: 'canales', nombre: 'Canales',
  descripcion: 'Ventanilla, cajero, banca web… Sus requisitos de seguridad no se editan aquí.',
  permiteCrear: false, permiteEliminar: true, requiereConfirmacion: false, ambito: 'general',
  campos: [campo('codigo', 'Código', false), campo('nombre', 'Nombre'), campo('descripcion', 'Descripción')], camposAlta: [],
}
const tasas = {
  clave: 'tasas-interes',
  nombre: 'Tasas de interés',
  descripcion: 'Tasas de crédito, ahorro y tarjeta, con rango de monto y vigencia. Se vinculan a productos y subproductos desde Productos.',
  permiteCrear: true,
  ambito: 'productos',
  campos: [
    {"nombre": "tipoTasa", "etiqueta": "Tipo de tasa", "tipo": "texto", "editable": false, "nulo": false},
    {"nombre": "nombreTipoCredito", "etiqueta": "Tipo de crédito", "tipo": "texto", "editable": false, "nulo": false},
    {"nombre": "tasaNominalAnual", "etiqueta": "Tasa anual", "tipo": "porcentaje", "editable": true, "nulo": false},
    {"nombre": "recargoMoraSobreTasa", "etiqueta": "Recargo por mora", "tipo": "porcentaje", "editable": true, "nulo": false},
    {"nombre": "montoMinimo", "etiqueta": "Monto mínimo", "tipo": "dinero", "editable": true, "nulo": true},
    {"nombre": "montoMaximo", "etiqueta": "Monto máximo", "tipo": "dinero", "editable": true, "nulo": true},
    {"nombre": "plazoMaximoMeses", "etiqueta": "Plazo máximo (meses)", "tipo": "entero", "editable": true, "nulo": true, "minimo": 1, "maximo": 600},
    {"nombre": "vigenciaDesde", "etiqueta": "Vigente desde", "tipo": "fecha", "editable": false, "nulo": false},
    {"nombre": "vigenciaHasta", "etiqueta": "Vigente hasta", "tipo": "fecha", "editable": true, "nulo": true},
  ],
  camposAlta: [],
}
const comisiones = {
  clave: 'comisiones',
  nombre: 'Comisiones y recargos',
  descripcion: 'Cobros por canal (fijos o en %). Se vinculan a productos y subproductos; un subproducto puede quedar exonerado.',
  permiteCrear: false,
  ambito: 'productos',
  campos: [
    {"nombre": "codigo", "etiqueta": "Código", "tipo": "texto", "editable": false, "nulo": false},
    {"nombre": "grupo", "etiqueta": "Producto", "tipo": "texto", "editable": false, "nulo": false},
    {"nombre": "naturaleza", "etiqueta": "Naturaleza", "tipo": "texto", "editable": false, "nulo": false},
    {"nombre": "tipoComision", "etiqueta": "Tipo", "tipo": "texto", "editable": false, "nulo": false},
    {"nombre": "tipoCalculo", "etiqueta": "Cálculo", "tipo": "texto", "editable": false, "nulo": false},
    {"nombre": "valor", "etiqueta": "Valor", "tipo": "numero", "editable": false, "nulo": false, "minimo": 0},
    {"nombre": "categoria", "etiqueta": "Categoría del servicio", "tipo": "opcion", "editable": true, "nulo": false, "opciones": ["BASICO", "CARGO_MAXIMO", "DIFERENCIADO", "ENTRE_ENTIDADES"]},
    {"nombre": "valorMaximo", "etiqueta": "Cargo máximo autorizado", "tipo": "numero", "editable": true, "nulo": true, "minimo": 0},
    {"nombre": "cuentaIngreso", "etiqueta": "Cuenta de ingreso", "tipo": "texto", "editable": false, "nulo": false},
    {"nombre": "nombreCanal", "etiqueta": "Canal", "tipo": "texto", "editable": false, "nulo": false},
    {"nombre": "descripcion", "etiqueta": "Descripción", "tipo": "texto", "editable": true, "nulo": false, "maximo": 250},
    {"nombre": "vigenciaDesde", "etiqueta": "Vigente desde", "tipo": "fecha", "editable": false, "nulo": false},
    {"nombre": "vigenciaHasta", "etiqueta": "Vigente hasta", "tipo": "fecha", "editable": false, "nulo": true},
  ],
  camposAlta: [
    {"nombre": "codigo", "etiqueta": "Código", "tipo": "texto", "editable": true, "nulo": false, "maximo": 10},
    {"nombre": "grupo", "etiqueta": "Producto", "tipo": "opcion", "editable": true, "nulo": false, "opciones": ["CTA"]},
    {"nombre": "naturaleza", "etiqueta": "Naturaleza", "tipo": "opcion", "editable": true, "nulo": false, "opciones": ["COMISION", "RECARGO"]},
    {"nombre": "tipoComision", "etiqueta": "Tipo", "tipo": "opcion", "editable": true, "nulo": false, "opciones": ["Retiro", "Transferencia", "Consulta", "Mantenimiento", "Emision Tarjeta", "Reposicion Tarjeta", "Chequera", "Certificado", "Cheque Protestado", "Gastos Cobranza", "Precancelacion", "Otro"]},
    {"nombre": "tipoCalculo", "etiqueta": "Cálculo", "tipo": "opcion", "editable": true, "nulo": false, "opciones": ["Fijo", "Porcentaje"]},
    {"nombre": "valor", "etiqueta": "Valor (USD o %)", "tipo": "numero", "editable": true, "nulo": false, "minimo": 0},
    {"nombre": "categoria", "etiqueta": "Categoría del servicio", "tipo": "opcion", "editable": true, "nulo": false, "opciones": ["BASICO", "CARGO_MAXIMO", "DIFERENCIADO", "ENTRE_ENTIDADES"]},
    {"nombre": "valorMaximo", "etiqueta": "Cargo máximo autorizado", "tipo": "numero", "editable": true, "nulo": true, "minimo": 0},
    {"nombre": "montoMinimo", "etiqueta": "Cobro mínimo (solo %)", "tipo": "dinero", "editable": true, "nulo": true, "minimo": 0},
    {"nombre": "montoMaximo", "etiqueta": "Cobro máximo (solo %)", "tipo": "dinero", "editable": true, "nulo": true, "minimo": 0},
    {"nombre": "codigoCanal", "etiqueta": "Canal", "tipo": "opcion", "editable": true, "nulo": false, "opciones": ["VEN"]},
    {"nombre": "descripcion", "etiqueta": "Descripción", "tipo": "texto", "editable": true, "nulo": false, "maximo": 250},
    {"nombre": "vigenciaDesde", "etiqueta": "Vigente desde", "tipo": "fecha", "editable": true, "nulo": false},
  ],
}
const denominaciones = {
  clave: 'denominaciones', nombre: 'Denominaciones', descripcion: 'Billetes y monedas que se cuentan en caja y bóveda.',
  permiteCrear: false, permiteEliminar: true, requiereConfirmacion: true, ambito: 'general',
  campos: [campo('descripcion', 'Descripción')], camposAlta: [],
}
const fila = { id: '1', estado: 'A', codigo: 'VEN', nombre: 'Ventanilla personalizada', descripcion: 'Texto personalizado' }
const comision = {
  idComision: 1, codigoComision: 'RET', tipoComision: 'Retiro', tipoCalculo: 'Fijo', valor: 2,
  montoMinimo: null, montoMaximo: null, idCanal: 1, descripcion: 'Descripción propia ñ',
  vigenciaDesde: '2026-01-01', vigenciaHasta: null, estado: 'A', idCuentaContableIngreso: null, asociaciones: [],
}
const documento = {
  codigo: 'CED', nombre: 'Cédula personalizada', algoritmo: 'EC_CEDULA', patronCaracteres: 'DIGITOS',
  longitudMinima: 10, longitudMaxima: 10, aplicaNatural: true, aplicaJuridico: false,
  digitoVerificadorBloquea: true, requierePais: false, requiereVencimiento: false,
  permitePrincipal: true, accionAlVencer: 'Avisar', activo: true, version: '1',
}

const grupo = { idGrupoProducto: 1, codigo: 'CTA', nombre: 'Cuentas QA', naturaleza: 'Cuenta', descripcion: 'Descripción conservada QA', orden: 10, estado: 'A' }
const producto = { idProducto: 1, codigoProducto: 'AHO001', nombreProducto: 'Ahorro QA', tipoProducto: 'Cuenta', tipoCuenta: 'Ahorro', montoAperturaMinimo: 20, permiteOperacionesPresenciales: true, estado: 'A', estadoCatalogo: 'Activo', idGrupoProducto: 1, codigoGrupo: 'CTA', subproductos: [{ idSubProducto: 1, idProducto: 1, codigoSubProducto: 'AHO001-PN', nombreSubProducto: 'Persona natural QA', estado: 'A', fechaRegistro: '2026-12-09T10:00:00Z' }] }
const aprobacion = { idSolicitud: 42, codigoTransaccion: 'PAR-COMISION', tipoObjetivo: 'Comision', idObjetivo: '1', idAgencia: '001', estado: 'Pendiente', fechaSolicitud: '2026-12-15T10:00:00Z', solicitante: { sujeto: 'qa', nombre: 'Admin QA', idInterno: 1 }, resolutor: null, fechaResolucion: null, comentario: null, codigoError: null, puedeAprobar: false, puedeRechazar: false, puedeCancelar: false, antes: {}, despues: {}, eventos: [] }

async function preparar(page: Page) {
  const escrituras: string[] = []
  const solicitudes: string[] = []
  let comisionActual = { ...comision }
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  await page.route('**/api/v1/**', async route => {
    const req = route.request()
    const ruta = new URL(req.url()).pathname.replace('/api/v1', '')
    const metodo = req.method()
    if (ruta === '/auth/refresh') return route.fulfill({ status: 204 })
    if (metodo !== 'GET') {
      if (ruta === '/catalogos/administracion/denominaciones/confirmacion' && metodo === 'POST') {
        return route.fulfill({ json: { codigo: 'AB12', token: 'simulado', venceEnSegundos: 300, advertencia: 'Advertencia simulada' } })
      }
      if (ruta === '/parametros/comisiones/1' && metodo === 'PATCH') {
        const body = req.postDataJSON() as { descripcion?: string; estado?: 'A' | 'I'; valor?: string }
        solicitudes.push(metodo + ' ' + ruta)
        if (body.valor !== undefined) return route.fulfill({ status: 202, json: { idSolicitud: 42, estado: 'Pendiente', requiereAprobacion: true } })
        comisionActual = { ...comisionActual, ...(body.descripcion !== undefined && { descripcion: body.descripcion }), ...(body.estado && { estado: body.estado }) }
        return route.fulfill({ json: comisionActual })
      }
      solicitudes.push(metodo + ' ' + ruta)
      if (ruta === '/catalogos/administracion/denominaciones/1' && metodo === 'DELETE') {
        return route.fulfill({ status: 202, json: { idSolicitud: 42, estado: 'Pendiente', requiereAprobacion: true } })
      }
      escrituras.push(metodo + ' ' + ruta)
      return route.fulfill({ status: 405 })
    }
    const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
    const respuestas: Record<string, unknown> = {
      '/auth/me': { idUsuario: 'qa', nombre: 'Admin QA', email: 'qa@example.invalid', idOrganizacion: null, idAgencia: '001', roles: ['ADMIN'], permisos: ['prd-consultar', 'prd-editar'], administradorPlataforma: true },
      '/auth/agencias': { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: true },
      '/productos/grupos': [grupo], '/productos': [producto],
      '/parametros/comisiones': [comisionActual], '/parametros/comisiones/1/tarifa': { idComision: 1, valor: '2', vigenciaDesde: '2026-01-01', vigenciaHasta: null }, '/aprobaciones/42': aprobacion,
      '/catalogos/agencias': [agencia],
      '/aprobaciones/accesos': { puedeVer: true, puedeSolicitar: true, pendientesParaMi: 0, diasResaltar: 3 },
      '/catalogos/administracion': [canales, tasas, comisiones, denominaciones],
      '/catalogos/administracion/canales': [fila],
      '/catalogos/administracion/tasas-interes': [],
      '/catalogos/administracion/comisiones': [{ id: '1', estado: 'A', codigo: 'RET', grupo: 'CTA', naturaleza: 'COMISION', tipoComision: 'Retiro', tipoCalculo: 'Fijo', valor: 2, categoria: 'BASICO', valorMaximo: null, cuentaIngreso: null, nombreCanal: 'Ventanilla personalizada', descripcion: 'Descripción propia ñ', vigenciaDesde: '2026-01-01', vigenciaHasta: null }],
      '/catalogos/administracion/denominaciones': [{ id: '1', estado: 'A', descripcion: 'Billete propio' }],
      '/catalogos/tipos-credito': [{ idTipoCredito: 1, codigoTipoCredito: 'CON', nombre: 'Consumo personalizado' }],
      '/catalogos/tipos-documento': [documento],
    }
    if (Object.hasOwn(respuestas, ruta)) return route.fulfill({ json: respuestas[ruta] })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return { escrituras, solicitudes }
}

test('el alta de ciudad renueva los países vigentes sin recargar la pantalla', async ({ page }) => {
  await preparar(page)
  await page.clock.install()
  let paises = ['AAA', 'BBB']
  await page.route('**/api/v1/catalogos/administracion', route => route.fulfill({ json: [{
    clave: 'ciudades', nombre: 'Ciudades', descripcion: 'Ciudades de prueba',
    permiteCrear: true, soloPlataforma: true, ambito: 'general', campos: [campo('nombre', 'Nombre')],
    camposAlta: [{ ...campo('codigoPais', 'País'), tipo: 'opcion', opciones: paises }],
  }] }))
  await page.route('**/api/v1/catalogos/administracion/ciudades', route => route.fulfill({ json: [] }))
  await page.goto('/catalogos?catalogo=ciudades')
  await page.getByRole('button', { name: 'Nuevo', exact: true }).click()
  const pais = page.getByRole('dialog').getByLabel('País')
  await expect(pais.locator('option[value=BBB]')).toHaveCount(1)

  paises = ['AAA', 'CCC']
  await page.clock.fastForward(61_000)
  await expect(pais.locator('option[value=BBB]')).toHaveCount(0)
  await expect(pais.locator('option[value=CCC]')).toHaveCount(1)
})

test('la revisión de una edición oficial muestra filas y bloquea la publicación con errores', async ({ page }) => {
  await preparar(page)
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: {
    idUsuario: 'publicador-qa', nombre: 'Publicador QA', email: 'qa@example.invalid',
    idOrganizacion: 'org_qa', idAgencia: '001', roles: ['ADMIN'],
    permisos: [], administradorPlataforma: true,
  } }))
  let sePublico = false
  const edicion = { catalogo: 'profesiones', version: 'ces-qa', fuente: 'https://gaceta.ces.gob.ec/', vigenciaDesde: '2026-12-16', vigenciaHasta: null }
  await page.route('**/api/v1/catalogos/oficiales/**', async route => {
    const req = route.request()
    const url = new URL(req.url())
    const ruta = url.pathname
    if (ruta.endsWith('/importaciones/7/aplicar')) {
      sePublico = true
      return route.fulfill({ json: { filasAplicadas: 16 } })
    }
    if (req.method() === 'POST' && ruta.endsWith('/importaciones')) {
      const invalido = req.postData()?.includes('ARCHIVO-INVALIDO') ?? false
      return route.fulfill({ status: 201, json: {
        idImportacion: 7,
        edicion,
        filas: Array.from({ length: 16 }, (_, i) => ({
          fila: i + 2, codigo: `QA-${i + 1}`, nombre: `Profesión QA ${i + 1}`, padre: null,
          error: invalido && i === 15 ? 'CODIGO_DUPLICADO' : null,
        })),
      } })
    }
    if (sePublico && ruta.endsWith('/profesiones/ediciones')) return route.fulfill({ json: [edicion] })
    if (sePublico && ruta.endsWith('/profesiones/valores') && url.searchParams.get('version') === edicion.version) {
      return route.fulfill({ json: { valores: [{ codigo: 'QA-1', nombre: 'Profesión publicada', padre: null }], siguiente: null } })
    }
    return route.fulfill({ json: ruta.endsWith('/ediciones') ? [] : { valores: [], siguiente: null } })
  })
  await page.route('**/api/v1/catalogos/oficiales', route => route.fulfill({ json: ['profesiones'] }))

  await page.goto('/catalogos?catalogo=oficiales')
  await page.getByLabel('Familia').selectOption('profesiones')
  await page.getByLabel('Versión', { exact: true }).fill('ces-qa')
  await page.getByLabel('Vigente desde').fill('2026-12-16')
  await page.getByLabel('Enlace a la fuente oficial').fill('https://gaceta.ces.gob.ec/')
  const archivo = page.getByLabel('Archivo CSV')
  const revisar = page.getByRole('button', { name: 'Revisar archivo' })
  const publicar = page.getByRole('button', { name: 'Publicar edición' })
  await archivo.setInputFiles({ name: 'profesiones.csv', mimeType: 'text/csv', buffer: Buffer.from('ARCHIVO-INVALIDO') })
  await revisar.click()
  const revision = page.getByRole('region', { name: 'Revisión de edición oficial' })
  await expect(revision.getByText('Profesiones · ces-qa')).toBeVisible()
  await expect(revision.getByText('2026-12-16')).toBeVisible()
  await expect(revision.getByText('Profesión QA 16', { exact: true })).toHaveCount(0)
  await revision.getByRole('button', { name: 'Siguiente' }).click()
  await expect(revision.getByText('Profesión QA 16', { exact: true })).toBeVisible()
  await revision.getByRole('checkbox').check()
  await expect(revision.getByText('El código se repite.')).toBeVisible()
  await expect(publicar).toBeDisabled()
  expect(sePublico).toBe(false)
  await archivo.setInputFiles({ name: 'profesiones.csv', mimeType: 'text/csv', buffer: Buffer.from('ARCHIVO-VALIDO') })
  await expect(revision).toHaveCount(0)
  await revisar.click()
  await publicar.click()
  await expect(page.getByText('16 valores en la edición publicada.')).toBeVisible()
  expect(sePublico).toBe(true)
  await expect(page.getByLabel('Catálogo oficial')).toHaveValue('ciiu')
  await page.getByRole('button', { name: 'Ver edición publicada' }).click()
  await expect(page.getByLabel('Catálogo oficial')).toHaveValue(edicion.catalogo)
  await expect(page.getByRole('combobox', { name: 'Edición', exact: true })).toHaveValue(edicion.version)
  await expect(page.getByRole('row', { name: /Profesión publicada/ })).toBeVisible()
})

test('consulta la equivalencia SEPS de la división elegida en CIIU oficial', async ({ page }) => {
  await preparar(page)
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: {
    idUsuario: 'lector-qa', nombre: 'Lector QA', email: 'qa@example.invalid',
    idOrganizacion: 'org_qa', idAgencia: '001', roles: ['ASESOR'], permisos: [],
    administradorPlataforma: false,
  } }))
  await page.route('**/api/v1/catalogos/oficiales', route => route.fulfill({ json: ['ciiu'] }))
  await page.route('**/api/v1/catalogos/oficiales/ciiu/ediciones', route => route.fulfill({ json: [] }))
  await page.route('**/api/v1/catalogos/oficiales/ciiu/valores', route => route.fulfill({ json: {
    valores: [{ codigo: 'A02', nombre: 'Silvicultura', padre: 'A' }, { codigo: 'A0210', nombre: 'Detalle', padre: 'A021' }],
    siguiente: null,
  } }))
  await page.route('**/api/v1/catalogos/actividades-economicas', route => route.fulfill({ json: [
    { idActividadEconomica: 42, codigoCiiu: '02', descripcion: 'Silvicultura', areaActividad: 'Agricultura' },
  ] }))
  await page.route('**/api/v1/catalogos/ciiu/homologaciones/42', route => route.fulfill({ json: [
    { idHomologacion: 17, sistema: 'SEPS', codigoExterno: 'SEPS-02-ENTIDAD-QA', vigenciaDesde: '2026-12-01', vigenciaHasta: null },
  ] }))

  await page.goto('/catalogos?catalogo=oficiales')
  await expect(page.getByRole('row', { name: /A02 Silvicultura/ })).toBeVisible()
  await expect(page.getByRole('row', { name: /A0210/ }).getByRole('link')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Revisar archivo' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Consultar equivalencias vigentes de la división 02' }).click()
  await expect(page).toHaveURL(/catalogo=actividades-economicas&division=02$/)
  await expect(page.getByRole('combobox', { name: 'Equivalencias CIIU', exact: true })).toHaveValue('42')
  await expect(page.getByRole('row', { name: /SEPS-02-ENTIDAD-QA/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Registrar equivalencia' })).toHaveCount(0)
})

test('Plataforma programa un motivo de bloqueo conservando el código oficial', async ({ page }) => {
  const { escrituras } = await preparar(page)
  const clave = 'motivos-bloqueo-cuenta'
  const descriptor = {
    clave, nombre: 'Motivos de bloqueo de cuenta',
    descripcion: 'Motivos disponibles al bloquear una cuenta. El historial conserva el motivo registrado.',
    permiteCrear: false, soloPlataforma: true, ambito: 'general',
    campos: [campo('codigo', 'Código', false), campo('nombre', 'Nombre', false),
      { ...campo('vigenciaDesde', 'Vigente desde'), tipo: 'fecha', nulo: true },
      { ...campo('vigenciaHasta', 'Vigente hasta'), tipo: 'fecha', nulo: true }],
  }
  const original = { id: 'QA', codigo: 'QA', estado: 'A', nombre: 'Motivo oficial QA', vigenciaDesde: null, vigenciaHasta: null }
  const inicio = '2026-12-30'
  let cambios: unknown
  await page.route('**/api/v1/catalogos/administracion', route => route.fulfill({ json: [descriptor] }))
  await page.route(`**/api/v1/catalogos/administracion/${clave}`, route => route.fulfill({
    json: [cambios ? { ...original, vigenciaDesde: inicio } : original],
  }))
  await page.route(`**/api/v1/catalogos/administracion/${clave}/QA`, route => {
    cambios = route.request().postDataJSON()
    return route.fulfill({ json: { ...original, vigenciaDesde: inicio } })
  })
  await page.goto(`/catalogos?catalogo=${clave}`)
  await page.getByRole('button', { name: 'Editar registro QA' }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Vigente desde').fill(inicio)
  await switchLanguage(page, 'en')
  await expect(dialogo.getByLabel('Effective from')).toHaveValue(inicio)
  await dialogo.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialogo).toBeHidden()
  await expect(page.getByText('Motivo oficial QA', { exact: true })).toBeVisible()
  expect(cambios).toEqual({ vigenciaDesde: inicio })
  expect(escrituras).toEqual([])
})

test('Plataforma programa la vigencia de una institución sin cambiar su código', async ({ page }) => {
  const { escrituras } = await preparar(page)
  const catalogo = {
    clave: 'instituciones-financieras', nombre: 'Instituciones financieras',
    descripcion: 'Vigencia para nuevas órdenes. Las órdenes ya registradas conservan la institución asignada.',
    permiteCrear: false, soloPlataforma: true, ambito: 'general',
    campos: [campo('codigo', 'Código', false), campo('nombre', 'Institución', false),
      { ...campo('vigenciaDesde', 'Vigente desde'), tipo: 'fecha', nulo: true },
      { ...campo('vigenciaHasta', 'Vigente hasta'), tipo: 'fecha', nulo: true }],
  }
  const original = { id: '2', estado: 'A', codigo: 'QA-2', nombre: 'Institución QA', vigenciaDesde: null, vigenciaHasta: null }
  const inicio = '2026-12-30', fin = '2027-01-15'
  let cambios: unknown
  await page.route('**/api/v1/catalogos/administracion', route => route.fulfill({ json: [catalogo] }))
  await page.route('**/api/v1/catalogos/administracion/instituciones-financieras', route => route.fulfill({ json: [
    cambios ? { ...original, vigenciaDesde: inicio, vigenciaHasta: fin } : original,
  ] }))
  await page.route('**/api/v1/catalogos/administracion/instituciones-financieras/2', route => {
    cambios = route.request().postDataJSON()
    return route.fulfill({ json: { ...original, vigenciaDesde: inicio, vigenciaHasta: fin } })
  })
  await page.goto('/catalogos?catalogo=instituciones-financieras')
  await page.getByRole('button', { name: 'Editar registro 2' }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Vigente desde').fill(inicio)
  await dialogo.getByLabel('Vigente hasta').fill(fin)
  await switchLanguage(page, 'en')
  await expect(dialogo.getByLabel('Effective from')).toHaveValue(inicio)
  await dialogo.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialogo).toBeHidden()
  await expect(page.getByText('QA-2', { exact: true })).toBeVisible()
  expect(cambios).toEqual({ vigenciaDesde: inicio, vigenciaHasta: fin })
  expect(escrituras).toEqual([])
})

test('Canales conserva filtro, borrador y error al alternar sin recargar', async ({ page }, testInfo) => {
  const { escrituras, solicitudes } = await preparar(page)
  await page.goto('/catalogos?catalogo=canales')
  const documento = await page.evaluateHandle(() => document)
  const filtro = page.getByRole('main').getByRole('searchbox')
  await filtro.fill('Ventanilla')
  await page.getByRole('button', { name: 'Editar registro 1' }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.locator('#reg-nombre').fill('')
  await dialogo.locator('#reg-descripcion').fill('Borrador exacto ñ / 123')
  await dialogo.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(dialogo.getByText('Es obligatorio.', { exact: true })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(dialogo.getByText('This field is required.', { exact: true })).toBeVisible()
  await expect(page.locator('main h1')).toHaveText('Catalogs')
  await expect(dialogo.locator('#reg-nombre')).toHaveValue('')
  await expect(dialogo.locator('#reg-descripcion')).toHaveValue('Borrador exacto ñ / 123')
  await page.screenshot({ path: testInfo.outputPath('canales-edicion-english.png') })
  await switchLanguage(page, 'es')
  await expect(dialogo.getByText('Es obligatorio.', { exact: true })).toBeVisible()
  await dialogo.getByRole('button', { name: 'Cerrar', exact: true }).click()
  await expect(filtro).toHaveValue('Ventanilla')
  await expect(page.getByText('Texto personalizado', { exact: true })).toBeVisible()
  expect(await page.evaluate(d => d === document, documento)).toBe(true)
  expect(escrituras).toEqual([])
  expect(solicitudes).toEqual([])
})

test('Tasa de ahorro en Productos conserva borrador y validación', async ({ page }) => {
  const { escrituras, solicitudes } = await preparar(page)
  await page.goto('/productos?grupo=CTA')
  await page.getByRole('button', { name: 'Tasas de interés', exact: true }).click()
  await page.getByRole('button', { name: 'Nueva tasa', exact: true }).click()
  const dialogo = page.getByRole('dialog').last()
  await dialogo.locator('#tasa-valor').fill('0')
  await dialogo.locator('#tasa-plazo').fill('12')
  await dialogo.getByRole('button', { name: 'Crear tasa' }).click()
  await expect(dialogo.locator('#tasa-valor')).toHaveAttribute('aria-invalid', 'true')
  await switchLanguage(page, 'en')
  await expect(dialogo.getByText('Rate type', { exact: true })).toBeVisible()
  await expect(dialogo.locator('#tasa-valor')).toHaveValue('0')
  await expect(dialogo.locator('#tasa-plazo')).toHaveValue('12')
  await expect(dialogo.locator('#tasa-valor')).toHaveAttribute('aria-invalid', 'true')
  await switchLanguage(page, 'es')
  await expect(dialogo.getByText('Tipo de tasa', { exact: true })).toBeVisible()
  expect(escrituras).toEqual([])
  expect(solicitudes).toEqual([])
})

test('Comisión en Productos conserva metadatos y muestra estado de aprobación', async ({ page }) => {
  const { escrituras, solicitudes } = await preparar(page)
  await page.goto('/productos?grupo=CTA')
  await page.getByRole('button', { name: 'Comisiones y recargos', exact: true }).click()
  await page.getByRole('button', { name: 'Editar registro 1' }).click()
  const dialogo = page.getByRole('dialog').last()
  await dialogo.locator('input[name="descripcion"]').fill('Cambio propio ñ')
  await switchLanguage(page, 'en')
  await expect(dialogo.getByText('Fixed', { exact: false })).toBeVisible()
  await expect(dialogo.locator('input[name="descripcion"]')).toHaveValue('Cambio propio ñ')
  await dialogo.getByRole('button', { name: 'Save metadata' }).click()
  await expect(dialogo.getByText('Metadata saved.')).toBeVisible()
  await dialogo.locator('input[name="valor"]').fill('3')
  await dialogo.locator('input[name="vigenciaDesde"]').fill('2026-12-20')
  await dialogo.getByRole('button', { name: 'Submit for approval' }).click()
  await expect(dialogo.getByText('Request 42 · Pending')).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(dialogo.getByText('Solicitud 42 · Pendiente')).toBeVisible()
  expect(solicitudes).toEqual(['PATCH /parametros/comisiones/1', 'PATCH /parametros/comisiones/1'])
  expect(escrituras).toEqual([])
})

test('Alta de comisión conserva opciones y borrador', async ({ page }) => {
  const { escrituras } = await preparar(page)
  await page.goto('/productos?grupo=CTA')
  await page.getByRole('button', { name: 'Comisiones y recargos', exact: true }).click()
  await page.getByRole('button', { name: 'Nuevo', exact: true }).click()
  const dialogo = page.getByRole('dialog').last()
  await dialogo.locator('#reg-codigo').fill('QA1')
  await dialogo.locator('#reg-descripcion').fill('Texto propio ñ')
  await dialogo.locator('#reg-categoria').selectOption('BASICO')
  await switchLanguage(page, 'en')
  await expect(dialogo.locator('#reg-codigo')).toHaveValue('QA1')
  await expect(dialogo.locator('#reg-descripcion')).toHaveValue('Texto propio ñ')
  await expect(dialogo.locator('#reg-categoria')).toHaveValue('BASICO')
  await switchLanguage(page, 'es')
  await expect(dialogo.locator('#reg-categoria')).toHaveValue('BASICO')
  expect(escrituras).toEqual([])
})

test('Tipos de documento conserva formulario y opciones', async ({ page }) => {
  const { escrituras } = await preparar(page)
  await page.goto('/catalogos?catalogo=tipos-documento')
  await page.getByRole('button', { name: 'Editar', exact: true }).click()
  await page.getByLabel('Nombre', { exact: true }).fill('Nombre propio ñ')
  await page.getByLabel('Motivo', { exact: true }).fill('Borrador de prueba')
  await switchLanguage(page, 'en')
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Nombre propio ñ')
  await expect(page.getByLabel('Reason', { exact: true })).toHaveValue('Borrador de prueba')
  await switchLanguage(page, 'es')
  await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('Nombre propio ñ')
  expect(escrituras).toEqual([])
})

test('Eliminar solicita confirmación y diferencia solicitud pendiente', async ({ page }) => {
  const { escrituras, solicitudes } = await preparar(page)
  await page.goto('/catalogos?catalogo=denominaciones')
  await page.getByRole('button', { name: 'Eliminar registro 1' }).click()
  await page.getByRole('button', { name: 'Sí, eliminar registro 1' }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Ingresa el código').fill('AB12')
  await switchLanguage(page, 'en')
  await expect(dialogo.locator('#confirmacion-codigo')).toHaveValue('AB12')
  await dialogo.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(dialogo).toBeHidden()
  await expect(page.getByText(/Request 42 was submitted for approval/)).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(page.getByText(/Enviamos la solicitud 42 a aprobación/)).toBeVisible()
  expect(solicitudes).toEqual(['DELETE /catalogos/administracion/denominaciones/1'])
  expect(escrituras).toEqual([])
})
