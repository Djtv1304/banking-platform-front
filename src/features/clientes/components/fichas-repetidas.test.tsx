import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/shared/api'
import { FichasParecidas } from '@/features/clientes/components/FichasParecidas'
import { ResumenUnion } from '@/features/clientes/components/ResumenUnion'
import { TranslationScope } from '@/shared/i18n/translation-scope'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

const render = (contenido: ReactNode, idioma: 'es' | 'en' = 'es') => renderToStaticMarkup(
  <TranslationScope.Provider value={idioma}><MemoryRouter>{contenido}</MemoryRouter></TranslationScope.Provider>,
)
const nada = () => {}
const parecida = {
  idCliente: 7, nombre: 'PRUEBA Uno', identificacion: '******4065', estado: 'Activo', coincidencias: ['NACIMIENTO', 'TELEFONO', 'OTRA'],
}

describe('CLI-I02 · aviso de fichas parecidas en el alta', () => {
  it('dice en qué coincide, abre la ficha en otra pestaña y deja seguir', () => {
    const html = render(<FichasParecidas fichas={[parecida]} reintentar={nada} seguir={nada} />)
    expect(html).toContain('Ya hay una ficha parecida')
    expect(html).toContain('Coincide en: nombre, fecha de nacimiento y celular')
    expect(html).toMatch(/href="\/clientes-busqueda\/7"[^>]*target="_blank"|target="_blank"[^>]*href="\/clientes-busqueda\/7"/)
    expect(html).toContain('Seguir con el registro')
    expect(html).not.toContain('Reintentar')
  })

  it('si no se pudo comprobar lo dice y tampoco impide seguir', () => {
    const html = render(<FichasParecidas fichas={[]} error={new ApiError('x', 500, 'ERROR')} reintentar={nada} seguir={nada} />)
    expect(html).toContain('No pudimos comprobar si ya tiene una ficha.')
    expect(html).toContain('Reintentar')
    expect(html).toContain('Seguir con el registro')
  })

  it('se traduce', () => {
    const html = render(<FichasParecidas fichas={[parecida, { ...parecida, idCliente: 8 }]} reintentar={nada} seguir={nada} />, 'en')
    expect(html).toContain('2 similar records already exist')
    expect(html).toContain('Matches on: name, date of birth, and mobile phone')
  })
})

describe('CLI-I02 · lo que revisa quien aprueba la unión', () => {
  const vacias = { cuentas: 0, tarjetas: 0, creditos: 0, solicitudes: 0, garantias: 0, documentos: 0, relaciones: 0, autorizaciones: 0 }
  const antes = {
    idClienteRepetido: 10, estadoRepetida: 'Bloqueado', productosRepetida: { ...vacias, cuentas: 3 },
    idClientePrincipal: 20, estadoPrincipal: 'Activo', productosPrincipal: { ...vacias, documentos: 1 },
  }
  const despues = {
    idClienteRepetido: 10, estadoRepetida: 'Eliminado', idClientePrincipal: 20, estadoPrincipal: 'Bloqueado',
    reevaluarRiesgo: true, motivo: 'PRUEBA <b>misma persona</b>',
  }

  // REQ asvs 1.2.1 — el motivo se muestra como texto, sin interpretar marcado.
  it('muestra cuál se cierra, cuál queda, qué cambia y el motivo', () => {
    const html = render(<ResumenUnion antes={antes} despues={despues} />)
    expect(html).toContain('href="/clientes-busqueda/10"')
    expect(html).toContain('href="/clientes-busqueda/20"')
    expect(html).toContain('Cuentas')
    expect(html).not.toContain('Tarjetas')
    expect(html).toContain('La ficha #10 se cierra y todo lo suyo pasa a la #20. No se puede deshacer.')
    expect(html).toContain('La ficha que queda pasará al estado Bloqueado.')
    expect(html).toContain('Habrá que evaluar de nuevo el riesgo del cliente.')
    expect(html).toContain('PRUEBA &lt;b&gt;misma persona&lt;/b&gt;')
  })

  it('no anuncia cambios de estado ni de riesgo si no los hay', () => {
    const html = render(<ResumenUnion antes={antes} despues={{ ...despues, estadoPrincipal: 'Activo', reevaluarRiesgo: false }} />)
    expect(html).not.toContain('pasará al estado')
    expect(html).not.toContain('evaluar de nuevo')
  })

  it('con datos que no reconoce muestra la comparación común', () => {
    expect(render(<ResumenUnion antes={{ estado: 'Activo' }} despues={{ estado: 'Eliminado' }} />)).toContain('Comparación del estado anterior')
  })
})
