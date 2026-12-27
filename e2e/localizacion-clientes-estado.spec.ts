import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

const base = '/api/v1/clientes/42'
async function entorno(page: Page, inicial: string, modo: string) {
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  let cliente = { idCliente: 42, identificacion: '******4065', tipoDocumento: 'C', tipoCliente: 'Natural', nombres: 'Ana QA', apellidos: 'Prueba', razonSocial: null, estado: inicial, motivoEstado: 'Motivo propio Activo ñ', email: 'a***@example.invalid', emailVerificado: false, telefonoCelular: '******4567', telefonoConvencional: null, nombreComercial: null, estadoCivil: 'Soltero', idActividadEconomica: null, fechaNacimiento: null, fechaNacimientoEnmascarada: '2000', fechaRegistro: '2025-01-15T10:00:00Z', direcciones: [], idAgenciaRegistro: '001' }
  const writes: { path: string; body: unknown }[] = [], blocked: string[] = [], documents: string[] = []
  page.on('request', req => { if (req.isNavigationRequest() && req.resourceType() === 'document' && req.frame() === page.mainFrame()) documents.push(req.url()) })
  await page.route('**/*', route => { const req = route.request(); if (new URL(req.url()).origin === 'http://127.0.0.1:5176' && ['GET', 'HEAD'].includes(req.method())) return route.continue(); blocked.push(req.method() + ' ' + req.url()); return route.abort() })
  await page.route('**/api/v1/**', async route => {
    const req = route.request(), path = new URL(req.url()).pathname, method = req.method()
    if (path === '/api/v1/auth/refresh' && method === 'POST') return route.fulfill({ status: 204 })
    if (path === '/api/v1/auth/me') return route.fulfill({ json: { idUsuario: 'qa-estado', nombre: 'Personal QA', email: 'qa@example.invalid', roles: ['ASESOR'], permisos: [], autorizacion: { activa: true, version: 'a'.repeat(64), funciones: ['clientes.consultar', ...(modo === 'lectura' ? [] : ['clientes.cambiarEstado'])], rutas: [] }, idOrganizacion: null, idAgencia: '001' } })
    if (path === '/api/v1/auth/agencias') { const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }; return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, agenciaEsMatriz: true } }) }
    if (method !== 'GET') {
      if (path === base + '/estado' && method === 'PATCH' && modo !== 'lectura') {
        const body = req.postDataJSON(); writes.push({ path, body })
        if (modo === 'inmediato') {
          if (writes.length === 1) return route.fulfill({ status: 400, json: { codigo: 'EXTERNO_QA', detail: 'Activo' } })
          cliente = { ...cliente, estado: body.estado, motivoEstado: body.motivo }
          return route.fulfill({ json: cliente })
        }
        return route.fulfill({ status: 202, json: { idSolicitud: 456, estado: 'Pendiente', requiereAprobacion: true } })
      }
      if (path === '/api/v1/clientes/reincorporaciones' && modo === 'reincorporacion' && method === 'POST') {
        writes.push({ path, body: req.postDataJSON() })
        if (writes.length === 1) return route.fulfill({ status: 409, json: { codigo: 'REINCORPORACION_PENDIENTE', detail: 'Ya existe una solicitud de reincorporación pendiente para este cliente.' } })
        if (writes.length === 2) return route.fulfill({ status: 400, json: { codigo: 'EXTERNO_QA', detail: 'Activo' } })
        return route.fulfill({ status: 202, json: { idSolicitud: 789, estado: 'Pendiente', requiereAprobacion: true } })
      }
      blocked.push(method + ' ' + path); return route.fulfill({ status: 405, json: {} })
    }
    if (path === base) return route.fulfill({ json: cliente })
    if (path === '/api/v1/catalogos/tipos-antecedente') return route.fulfill({ json: [] })
    if (path === '/api/v1/catalogos/agencias' || path === '/api/v1/catalogos/paises' || path === '/api/v1/catalogos/tipos-documento') return route.fulfill({ json: [] })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return { writes, blocked, documents }
}
function aislado(api: Awaited<ReturnType<typeof entorno>>) { expect(api.blocked).toEqual([]); expect(api.documents).toHaveLength(1) }
const motivo = 'Motivo propio ñ / Activo'
test('estado inmediato conserva cliente, destino y motivo tras idioma y error', async ({ page }, info) => {
  const api = await entorno(page, 'Activo', 'inmediato')
  await page.goto('/clientes-busqueda/42')
  await page.getByRole('button', { name: 'Inactivar', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('#cliente-motivo-estado').fill(motivo)
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('heading', { name: 'Change status', exact: true })).toBeVisible()
  await expect(dialog.locator('#cliente-nuevo-estado')).toHaveValue('Inactivo')
  await expect(dialog.locator('#cliente-motivo-estado')).toHaveValue(motivo)
  await expect(dialog).toContainText('#42')
  await switchLanguage(page, 'es')
  await dialog.getByRole('button', { name: 'Confirmar cambio de estado', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Activo')
  await switchLanguage(page, 'en')
  await expect(dialog.getByRole('alert')).toHaveText('Activo')
  await expect(dialog.locator('#cliente-motivo-estado')).toHaveValue(motivo)
  await page.screenshot({ path: info.outputPath('estado-borrador-english.png'), fullPage: true })
  await dialog.getByRole('button', { name: 'Confirm status change', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('Status updated.')
  await switchLanguage(page, 'es')
  await expect(page.getByRole('status')).toContainText('Estado actualizado.')
  expect(api.writes.map(w => w.body)).toEqual([{ estado: 'Inactivo', motivo }, { estado: 'Inactivo', motivo }])
  aislado(api)
})
test('desbloquear conserva motivo y solo crea solicitud pendiente', async ({ page }) => {
  const api = await entorno(page, 'Bloqueado', 'aprobacion')
  await page.goto('/clientes-busqueda/42')
  await page.getByRole('button', { name: 'Desbloquear', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('#cliente-motivo-estado').fill(motivo)
  await switchLanguage(page, 'en')
  await expect(dialog.locator('#cliente-nuevo-estado')).toHaveValue('Activo')
  await expect(dialog.locator('#cliente-motivo-estado')).toHaveValue(motivo)
  await expect(dialog).toContainText('This change takes effect after a supervisor or administrator approves it.')
  await switchLanguage(page, 'es')
  await dialog.getByRole('button', { name: 'Enviar a aprobación', exact: true }).click()
  await expect(dialog).toContainText('Solicitud #456 pendiente de aprobación.')
  await switchLanguage(page, 'en')
  await expect(dialog).toContainText('Request #456 is awaiting approval.')
  expect(api.writes.map(w => w.body)).toEqual([{ estado: 'Activo', motivo }])
  aislado(api)
})
test('eliminar traduce advertencia sin cambiar token ELIMINAR ni aprobación', async ({ page }) => {
  const api = await entorno(page, 'Activo', 'aprobacion')
  await page.goto('/clientes-busqueda/42')
  await page.getByRole('button', { name: 'Eliminar cliente', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('#cliente-motivo-estado').fill(motivo)
  await dialog.locator('#cliente-confirmar-eliminar').fill('DELETE')
  await switchLanguage(page, 'en')
  await expect(dialog.getByText('To confirm, type ELIMINAR', { exact: true })).toBeVisible()
  await expect(dialog.locator('button[type="submit"]')).toBeDisabled()
  await dialog.locator('#cliente-confirmar-eliminar').fill('ELIMINAR')
  await switchLanguage(page, 'es')
  await expect(dialog.locator('#cliente-confirmar-eliminar')).toHaveValue('ELIMINAR')
  await expect(dialog.locator('#cliente-motivo-estado')).toHaveValue(motivo)
  await expect(dialog.locator('button[type="submit"]')).toBeEnabled()
  expect(api.writes).toEqual([])
  await dialog.locator('button[type="submit"]').click()
  await expect(dialog).toContainText('Solicitud #456 pendiente de aprobación.')
  expect(api.writes.map(w => w.body)).toEqual([{ estado: 'Eliminado', motivo }])
  aislado(api)
})
for (const estado of ['Bloqueado', 'Eliminado']) test('consulta sin permisos mantiene estado ' + estado, async ({ page }) => {
  const api = await entorno(page, estado, 'lectura')
  await page.goto('/clientes-busqueda/42')
  for (const idioma of ['en', 'es'] as const) {
    await switchLanguage(page, idioma)
    await expect(page.getByRole('button', { name: /Inactivar|Reactivar|Bloquear|Desbloquear|Eliminar cliente|Deactivate|Reactivate|Unblock|Remove client/ })).toHaveCount(0)
    await expect(page.getByText('Motivo propio Activo ñ', { exact: false }).first()).toBeVisible()
  }
  expect(api.writes).toEqual([]); aislado(api)
})

async function wizard(page: Page, sinRiesgo = false) {
  const api = await entorno(page, 'Eliminado', 'reincorporacion')
  // Harness local del componente existente con los puntos de entrada de sus pruebas.
  // No simula el registro completo ni altera archivos de producción.
  await page.route('**/qa-reincorporacion', route => route.fulfill({ contentType: 'text/html', body: '<html lang="es"><meta charset="UTF-8"><div id="root"></div><script type="module">import R from "/@react-refresh";R.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>t=>t;window.__vite_plugin_react_preamble_installed__=true;</script><script type="module" src="/@vite/client"></script><script type="module">' + [
    'import React from "/node_modules/.vite/deps/react.js";',
    'import ReactDOM from "/node_modules/.vite/deps/react-dom_client.js";const {createRoot}=ReactDOM;',
    'import {QueryClient,QueryClientProvider} from "/node_modules/.vite/deps/@tanstack_react-query.js";',
    'import {createBrowserRouter,RouterProvider} from "/node_modules/.vite/deps/react-router.js";',
    'import {RegistroClienteWizard} from "/src/features/clientes/components/RegistroClienteWizard.tsx";',
    'import {LanguageMenu} from "/src/shared/ui/language-menu.tsx";',
    'import {initLanguage} from "/src/shared/i18n/language-store.ts";',
    'import {useAuthStore} from "/src/features/auth/store/auth.store.ts";',
    'import {ApiError} from "/src/shared/api/index.ts";',
    'import {DATOS_CLIENTE_VACIOS,datosClienteSchema,actividadSchema,direccionesSchema} from "/src/features/clientes/schemas/registro-cliente.schema.ts";',
    'import "/src/styles/index.css";',
    'initLanguage();useAuthStore.getState().setSession({idUsuario:"qa",nombre:"QA",email:"qa@example.invalid",roles:["ASESOR"],permisos:[],autorizacion:{activa:true,version:"a".repeat(64),funciones:["clientes.registrar"],rutas:[]}});',
    'const h=React.createElement;',
    'let payload;try{payload={cliente:{...datosClienteSchema.parse({...DATOS_CLIENTE_VACIOS,identificacion:"1710034065",nombres:"María",apellidos:"Prueba",fechaNacimiento:"1992-05-14",genero:"F",estadoCivil:"UNION_HECHO",telefonoCelular:"991234567",email:"qa@example.invalid"}),...actividadSchema.parse({idActividadEconomica:"1",consentimientoDatos:true})},direcciones:direccionesSchema.parse({direcciones:[{tipoDireccion:"CORRESPONDENCIA",codigoPais:"COL",provincia:"Cundinamarca",idCiudad:"3",sector:"",calleDireccion:"Calle ficticia 123",referenciaUbicacion:"QA",codigoPostal:"",esPrincipal:true}]}).direcciones' + (sinRiesgo ? '' : ',riesgo:{esPEP:false,antecedentes:[],observaciones:"Fuente propia ñ"}') + '};window.__seedPayload=payload;}catch(e){window.__harnessError=JSON.stringify(e.issues??String(e));throw e;}',
    'const element=h(React.Fragment,null,h("header",null,h(LanguageMenu)),h("main",{className:"mx-auto max-w-4xl p-6"},h(RegistroClienteWizard,{initialError:new ApiError("Cliente eliminado",409,"CLIENTE_ELIMINADO"),initialPayload:payload})));',
    'createRoot(document.getElementById("root")).render(h(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}})},h(RouterProvider,{router:createBrowserRouter([{path:"/qa-reincorporacion",element}])})));',
  ].join(String.fromCharCode(10)) + '</script></html>' }))
  const diagnostico: string[] = []
  page.on('pageerror', error => diagnostico.push(error.message))
  page.on('console', msg => { if (msg.type() === 'error') diagnostico.push(msg.text()) })
  await page.goto('/qa-reincorporacion')
  try { await page.getByRole('button', { name: 'Idioma', exact: true }).waitFor({ timeout: 10000 }) } catch { throw new Error('Harness de reincorporación: ' + diagnostico.join(' | ') + ' SEED=' + await page.evaluate('window.__harnessError')) }
  return api
}
test('reincorporación usa datos originales, errores por código y solicitud pendiente', async ({ page }) => {
  const api = await wizard(page)
  await switchLanguage(page, 'en')
  await expect(page.getByRole('button', { name: 'Request reinstatement', exact: true })).toBeVisible()
  await switchLanguage(page, 'es')
  await page.getByRole('button', { name: 'Solicitar reincorporación', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Ya existe una solicitud de reincorporación pendiente')
  await switchLanguage(page, 'en')
  await expect(page.getByRole('alert')).toHaveText('A reinstatement request is already pending for this client.')
  await page.getByRole('button', { name: 'Request reinstatement', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Activo')
  await switchLanguage(page, 'es')
  await expect(page.getByRole('alert')).toHaveText('Activo')
  await page.getByRole('button', { name: 'Solicitar reincorporación', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Solicitud #789 pendiente de aprobación.')
  await switchLanguage(page, 'en')
  await expect(page.getByRole('status')).toContainText('Request #789 is awaiting approval.')
  expect(api.writes).toHaveLength(3)
  for (const w of api.writes) expect(w.body).toMatchObject({ identificacion: '1710034065', nombres: 'María', apellidos: 'Prueba', riesgo: { esPEP: false, antecedentes: [], observaciones: 'Fuente propia ñ' } })
  aislado(api)
})
test('reincorporación sin antecedentes conserva borrador al cambiar idioma, sin enviar', async ({ page }) => {
  const api = await wizard(page, true)
  await page.getByRole('button', { name: 'Solicitar reincorporación', exact: true }).click()
  await page.locator('#riesgo-observaciones').fill('Fuente ficticia propia ñ')
  await switchLanguage(page, 'en')
  await expect(page.locator('#riesgo-observaciones')).toHaveValue('Fuente ficticia propia ñ')
  await expect(page.getByRole('button', { name: 'Review and submit', exact: true })).toBeVisible()
  await expect(page.getByText('This is submitted with the reinstatement request. One approval covers both.', { exact: false })).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(page.locator('#riesgo-observaciones')).toHaveValue('Fuente ficticia propia ñ')
  expect(api.writes).toEqual([]); aislado(api)
})