import { expect, test } from '@playwright/test'

test.use({ locale: 'es-EC' })

test('conserva la ficha si almacenamiento no responde y limita las descargas a archivos limpios', async ({ page }) => {
  const cliente = {
    idCliente: 42, identificacion: '******4065', tipoDocumento: 'C', tipoCliente: 'Natural',
    nombres: 'Maria', apellidos: 'QA', razonSocial: null, nombreComercial: null, estadoCivil: 'Soltero',
    idActividadEconomica: null, estado: 'Activo', email: 'm***@example.invalid',
    telefonoCelular: '******4567', telefonoConvencional: null, fechaNacimiento: '1992-05-14',
    fechaRegistro: '2026-11-06T10:00:00Z', direcciones: [], emailVerificado: false, idAgenciaRegistro: '001',
  }
  const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
  const archivo = {
    idArchivo: 9, claseDocumento: 'OTRO', nombreOriginal: 'limpio.pdf', tipoContenido: 'application/pdf',
    tamanoBytes: 100, estadoAnalisis: 'Limpio', version: 1, reemplazado: false,
    idArchivoAnterior: null, fechaSubida: '2026-11-30T20:00:00Z',
  }
  await page.route('**/api/v1/**', async route => {
    switch (new URL(route.request().url()).pathname) {
      case '/api/v1/auth/me':
        return route.fulfill({ json: { idUsuario: 'user_archivos_qa', nombre: 'Admin QA', email: 'admin@example.invalid', roles: ['ADMIN'], permisos: ['cli-archivo-ver'], idOrganizacion: null, idAgencia: '001' } })
      case '/api/v1/auth/agencias':
        return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: true, accesoTodasAgencias: true } })
      case '/api/v1/catalogos/agencias':
        return route.fulfill({ json: [agencia] })
      case '/api/v1/clientes/42':
        return route.fulfill({ json: cliente })
      case '/api/v1/clientes/42/archivos':
        return route.fulfill({ json: { clases: [], maxBytes: 5242880, archivos: [archivo, { ...archivo, idArchivo: 10, nombreOriginal: 'rechazado.pdf', estadoAnalisis: 'Rechazado' }] } })
      case '/api/v1/clientes/42/archivos/9/contenido':
        return route.fulfill({ status: 503, json: { code: 'ALMACENAMIENTO_NO_DISPONIBLE' } })
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })
  await page.goto('/clientes-busqueda/42')
  await page.getByRole('tab', { name: 'Archivos', exact: true }).click()
  const lista = page.getByRole('list', { name: 'Archivos de la ficha' })
  const rechazado = lista.getByRole('listitem').filter({ hasText: 'rechazado.pdf' })
  await expect(rechazado.getByRole('button', { name: 'Descargar' })).toHaveCount(0)
  await lista.getByRole('listitem').filter({ hasText: 'limpio.pdf' }).getByRole('button', { name: 'Descargar' }).click()
  await expect(page.getByText(/No se pudo abrir el archivo/)).toBeVisible()
  await page.getByRole('tab', { name: 'Contacto', exact: true }).click()
  await expect(page.getByText('m***@example.invalid', { exact: true })).toBeVisible()
})
