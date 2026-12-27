import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'

import { TareasPage } from '@/features/auditoria/pages/TareasPage'
import { TranslationScope } from '@/shared/i18n/translation-scope'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/features/auth', () => ({
  hasAnyRole: (roles: string[], allowed: string[]) => roles.some(role => allowed.includes(role)),
  useAuthStore: (selector: (state: { user: { roles: string[] } }) => unknown) => selector({ user: { roles: ['ADMIN'] } }),
}))

it.each(['es', 'en'] as const)('Tareas %s · títulos, permisos y datos externos', idioma => {
  const client = new QueryClient()
  client.setQueryData(['sistema', 'tareas'], [{
    codigo: 'QA_007', descripcion: 'Guardar', modulo: 'auditoria', programacion: 'Cada 10 minutos QA',
    estado: 'A', permiteManual: true, ventanaEsperadaMin: 15, enCurso: false, tipoHorario: 'intervalo',
    ultimaEjecucion: { inicioUtc: null, resultado: 'Demorado', procesados: 10, modificados: 2 },
  }])
  const html = renderToStaticMarkup(
    <TranslationScope.Provider value={idioma}>
      <QueryClientProvider client={client}><MemoryRouter><TareasPage /></MemoryRouter></QueryClientProvider>
    </TranslationScope.Provider>,
  )
  client.clear()
  expect(html).toContain(idioma === 'en' ? 'Task monitor' : 'Monitor de tareas')
  expect(html).toContain(idioma === 'en' ? 'Edit schedule' : 'Editar horario')
  expect(html).toContain(idioma === 'en' ? 'Rerun' : 'Reejecutar')
  expect(html).toContain(idioma === 'en' ? 'Deactivate' : 'Desactivar')
  expect(html).toContain('Guardar')
  expect(html).toContain('Cada 10 minutos QA')
  expect(html).toContain('Demorado')
  expect(html).toContain('QA_007')
})
