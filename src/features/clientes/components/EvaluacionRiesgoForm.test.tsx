import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { EvaluacionRiesgoForm } from '@/features/clientes/components/EvaluacionRiesgoForm'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({
    data: [
      { idTipoAntecedente: 2, nombre: 'Lavado de activos', categoria: 'Critico', puedeImpedirVinculacion: true },
      { idTipoAntecedente: 4, nombre: 'Estafa', categoria: 'EnRevision', puedeImpedirVinculacion: false },
    ],
    isPending: false, isError: false, isSuccess: true,
  }),
}))

const render = (reevaluacion = false) =>
  renderToStaticMarkup(
    <EvaluacionRiesgoForm nombre="Juan Pérez" ocupado={false} error={null} guardar={vi.fn()} cancelar={vi.fn()} reevaluacion={reevaluacion} />,
  )

describe('EvaluacionRiesgoForm · evaluación automática (E5-06)', () => {
  it('lista todos los antecedentes como casillas y ofrece "Ninguno"', () => {
    const html = render()
    expect(html.match(/role="checkbox"/g)).toHaveLength(3)
    expect(html).toContain('Lavado de activos')
    expect(html).toContain('Estafa')
    expect(html).toContain('Ninguno: el cliente no registra antecedentes')
    expect(html).toContain('type="radio"')
  })

  it('no deja elegir nivel ni resultado ni anticipa qué pasará', () => {
    const html = render()
    expect(html).not.toContain('Nivel de riesgo LAFT')
    expect(html).not.toContain('Resultado de la evaluación')
    expect(html).not.toContain('puede impedir la vinculación')
    expect(html).not.toContain('requiere la aprobación')
    expect(html).not.toContain('quedará bloqueado')
  })

  it('el envío pasa por una confirmación', () => {
    expect(render()).toContain('Revisar y enviar')
  })
})
