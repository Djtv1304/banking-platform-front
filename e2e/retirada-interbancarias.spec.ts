import { expect, test } from '@playwright/test'

import { respuestaVentanilla } from './ventanilla-simulada'

test('las rutas retiradas vuelven al inicio con permisos interbancarios históricos', async ({ page }) => {
  await page.route('**/api/v1/**', async (route) => {
    const recurso = new URL(route.request().url()).pathname.replace('/api/v1', '')
    if (recurso === '/auth/me') {
      return route.fulfill({ json: {
        idUsuario: 'usuario_qa', nombre: 'Usuario QA', email: 'usuario@example.invalid',
        roles: ['ADMIN'], permisos: ['tib-orden-crear', 'tib-recibidas:aprobar'],
        idAgencia: '001', idOrganizacion: null,
      } })
    }
    return route.fulfill({ json: respuestaVentanilla(recurso) ?? {} })
  })

  for (const ruta of [
    '/interbancarias/enviadas',
    '/interbancarias/enviadas/123',
    '/interbancarias/recibidas',
    '/interbancarias/recibidas/lotes/456',
  ]) {
    await page.goto(ruta)
    await expect(page).toHaveURL('/')
  }
  await expect(page.getByRole('navigation').getByRole('link', { name: /enviadas|recibidas/i })).toHaveCount(0)
})
