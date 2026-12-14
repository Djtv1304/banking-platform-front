import { expect, test } from '@playwright/test'

test.use({ locale: 'es-EC' })

test('la ficha empresarial muestra las versiones y conserva la evidencia original', async ({ page }) => {
  const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
  const empresa = {
    idCliente: 42, identificacion: '*********0001', tipoDocumento: 'R', tipoCliente: 'Juridico',
    nombres: 'Taller Andino', apellidos: null, razonSocial: 'Taller Andino S.A.S.',
    nombreComercial: null, estadoCivil: null, idActividadEconomica: null,
    estado: 'Pendiente', email: 'q***@example.invalid',
    telefonoCelular: '******4567', telefonoConvencional: null, fechaNacimiento: null,
    fechaConstitucion: '2020-01-01', fechaRegistro: '2026-11-06T10:00:00Z',
    direcciones: [], emailVerificado: false, idAgenciaRegistro: '001',
  }
  const respaldo = { tipo: 'Nombramiento', referencia: 'NOM-01-v1' }
  const integrante = { idCliente: 7, cargo: 'Representante', fechaNombramiento: '2026-11-01', respaldo, idArchivoSoporte: 101 }
  const anterior = {
    idVersion: 1, fechaInicio: '2026-11-01', fechaFin: '2026-11-19', minimoFirmantes: 1,
    registradoPor: 9, fechaRegistro: '2026-11-06T10:00:00Z', nombres: { 7: 'Laura QA' },
    representantes: [integrante], obligatorios: [7],
    consentimiento: {
      versionTexto: 'QA-v1', firmas: [{
        idFirmante: 7, fechaFirma: '2026-11-06', respaldo: { tipo: 'Consentimiento', referencia: 'CONS-01-v1' },
      }],
    },
  }
  const vigente = {
    ...anterior, idVersion: 2, fechaInicio: '2026-11-20', fechaFin: null, consentimiento: null,
    nombres: { 8: 'Elena QA' }, obligatorios: [], representantes: [{
      ...integrante, idCliente: 8, respaldo: { ...respaldo, referencia: 'NOM-02-v1' }, idArchivoSoporte: 106,
    }],
  }
  await page.route('**/api/v1/**', route => {
    switch (new URL(route.request().url()).pathname) {
      case '/api/v1/auth/me':
        return route.fulfill({ json: { idUsuario: 'qa_empresas', nombre: 'Admin QA', email: 'admin@example.invalid', roles: ['ADMIN'], permisos: ['cli-archivo-ver'], idOrganizacion: null, idAgencia: '001' } })
      case '/api/v1/auth/agencias':
        return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: true, accesoTodasAgencias: true } })
      case '/api/v1/catalogos/agencias':
        return route.fulfill({ json: [agencia] })
      case '/api/v1/clientes/42':
        return route.fulfill({ json: empresa })
      case '/api/v1/clientes/42/relaciones/representacion':
        return route.fulfill({ json: [vigente, anterior] })
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })
  await page.goto('/clientes-busqueda/42')
  await expect(page.getByText('Fecha de constitución', { exact: true })).toBeVisible()
  await page.getByRole('tab', { name: 'Relacionados', exact: true }).click()
  await expect(page.getByText(/Elena QA.*NOM-02-v1/)).toBeVisible()
  await expect(page.getByText(/Elena QA.*Archivo #106/)).toBeVisible()
  await expect(page.getByText(/Laura QA.*Archivo #101/)).toBeVisible()
  await expect(page.getByText(/Laura QA.*CONS-01-v1/)).toBeVisible()
})
