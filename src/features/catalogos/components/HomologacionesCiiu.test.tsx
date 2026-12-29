import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { HomologacionesCiiu } from '@/features/catalogos/components/HomologacionesCiiu'

const estado = vi.hoisted(() => ({
  idOrganizacion: 'org_a',
  idUsuario: 'user_a',
}))

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

vi.mock('@/features/auth', () => ({
  useAuthStore: (selector: (store: { user: typeof estado }) => unknown) => selector({ user: estado }),
}))

const actividad = { idActividadEconomica: 42, codigoCiiu: 'A01', descripcion: 'Actividad de prueba' }
const clave = ['catalogos', 'homologaciones-ciiu', 'org_a', 'user_a', 42]
const fila = {
  idHomologacion: 1, sistema: 'SEPS', codigoExterno: 'SINTETICO-42', vigenciaDesde: '2026-12-28', vigenciaHasta: null,
}

function renderizar(puedeConsultar: boolean, puedeCrear: boolean) {
  const cliente = new QueryClient()
  cliente.setQueryData(clave, [fila])
  return renderToStaticMarkup(
    <QueryClientProvider client={cliente}>
      <HomologacionesCiiu actividad={actividad} puedeConsultar={puedeConsultar} puedeCrear={puedeCrear} />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  estado.idOrganizacion = 'org_a'
  estado.idUsuario = 'user_a'
})

describe('panel de homologaciones CIIU', () => {
  it('no muestra los datos si falta el permiso de consulta', () => {
    expect(renderizar(false, true)).toBe('')
  })

  it('muestra las equivalencias al lector sin controles de registro', () => {
    const html = renderizar(true, false)
    expect(html).toContain('SINTETICO-42')
    expect(html).toContain('name="anio"')
    expect(html).not.toContain('name="codigoExterno"')
  })

  it('habilita el registro al usuario con permiso de escritura', () => {
    const html = renderizar(true, true)
    expect(html).toContain('SINTETICO-42')
    expect(html).toContain('name="codigoExterno"')
    expect(html).toContain('ASEGURADORA')
  })

  it('aísla los resultados almacenados por organización y usuario', () => {
    estado.idOrganizacion = 'org_b'
    expect(renderizar(true, true)).not.toContain('SINTETICO-42')
    estado.idOrganizacion = 'org_a'
    estado.idUsuario = 'user_b'
    expect(renderizar(true, true)).not.toContain('SINTETICO-42')
  })
})
