import type { Page } from '@playwright/test'

type Agencia = { idAgencia: string; codigo: string; nombre: string; estado: string; principal: boolean }
type Identidad = { idUsuario: string; nombre: string; email: string; roles: string[]; permisos: string[] }

export async function simularSesionCredito(page: Page, identidad: Identidad, agencia: Agencia) {
  await page.route('**/api/v1/auth/me', route => route.fulfill({
    json: { ...identidad, idAgencia: agencia.idAgencia, idOrganizacion: null },
  }))
  await page.route('**/api/v1/auth/refresh', route => route.fulfill({ status: 204 }))
  await page.route('**/api/v1/auth/agencias', route => route.fulfill({ json: {
    idAgencia: agencia.idAgencia, idAgenciaPrincipal: agencia.idAgencia,
    agenciasAsignadas: [agencia], agenciasPermitidas: [agencia],
    requiereSeleccionAgencia: false, alcanceGlobal: false,
  } }))
  await page.route('**/api/v1/catalogos/agencias', route => route.fulfill({ json: [agencia] }))
}
