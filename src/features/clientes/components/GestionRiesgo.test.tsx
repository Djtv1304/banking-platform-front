import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import { GestionRiesgo } from '@/features/clientes/components/GestionRiesgo'
import { mensajeResultado } from '@/features/clientes/api/riesgo'
import type { EstadoEvaluacion, Riesgo } from '@/features/clientes/api/riesgo'

const mockQueryState = vi.hoisted(() => ({
  data: [] as Riesgo[],
  isPending: false,
  isError: false,
  isSuccess: true,
}))
const mockEstado = vi.hoisted(() => ({ data: { puedeEvaluar: true, motivo: 'PRIMERA_EVALUACION' } as EstadoEvaluacion, isError: false }))
const mockTipos = vi.hoisted(() => ({ data: [{ idTipoAntecedente: 3, nombre: 'Lavado de activos' }, { idTipoAntecedente: 5, nombre: 'Narcotráfico' }] }))

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/features/clientes/components/DialogoFicha', () => ({
  DialogoFicha: ({ children }: { children: React.ReactNode }) => children,
}))
vi.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: readonly unknown[] }) =>
    queryKey.at(-1) === 'estado' ? mockEstado : queryKey[0] === 'catalogos' ? mockTipos : mockQueryState,
  useMutation: () => ({ isPending: false, error: null, reset: vi.fn(), mutateAsync: vi.fn() }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@/features/auth', () => ({
  useAuthStore: () => ['ASESOR'],
  usePermisos: () => ['clientesRiesgo'],
  usePuedeFuncion: () => true,
}))
vi.mock('react-router', () => ({
  Link: ({ to, children, className }: { to: string; children: React.ReactNode; className?: string }) => (
    <a href={to} className={className}>{children}</a>
  ),
}))

const evaluacionBase: Riesgo = {
  idEvaluacion: 101,
  idCliente: 42,
  fechaEvaluacion: '2026-11-01T10:00:00Z',
  evaluador: 5,
  nivelRiesgoLAFT: 'Bajo',
  esPEP: false,
  tieneAntecedentes: false,
  idTipoAntecedente: null,
  antecedentes: [],
  resultadoEvaluacion: 'Aprobado',
  observaciones: 'Evaluación inicial satisfactoria.',
  esVigente: true,
  vigenteHasta: '2027-11-01',
  idSolicitud: null,
}

describe('GestionRiesgo', () => {
  it('localiza estados conocidos y preserva observaciones y antecedentes', () => {
    mockQueryState.data = [{ ...evaluacionBase, observaciones: 'Observación personalizada', antecedentes: [3], tieneAntecedentes: true }]
    mockEstado.data = { puedeEvaluar: true, motivo: 'PRIMERA_EVALUACION' }
    const html = renderToStaticMarkup(<TranslationScope.Provider value="en"><GestionRiesgo id={42} nombre="Ana Torres" mostrarHistorialInicial /></TranslationScope.Provider>)
    expect(html).toContain('Risk assessment')
    expect(html).toContain('Approved')
    expect(html).toContain('Observación personalizada')
    expect(html).toContain('Lavado de activos')
  })

  it('E5-06: la primera vez ofrece evaluar; ya evaluado solo deja solicitar reevaluación', () => {
    mockQueryState.data = [evaluacionBase]
    mockEstado.data = { puedeEvaluar: true, motivo: 'PRIMERA_EVALUACION' }
    let html = renderToStaticMarkup(<GestionRiesgo id={42} nombre="Ana Torres" />)
    expect(html).toContain('Evaluar riesgo')
    expect(html).not.toContain('Solicitar reevaluación')

    mockEstado.data = { puedeEvaluar: false, motivo: 'REQUIERE_REEVALUACION' }
    html = renderToStaticMarkup(<GestionRiesgo id={42} nombre="Ana Torres" />)
    expect(html).toContain('Solicitar reevaluación')
    expect(html).not.toContain('Evaluar riesgo')

    mockEstado.data = { puedeEvaluar: true, motivo: 'REEVALUACION_AUTORIZADA', idApertura: 4 }
    html = renderToStaticMarkup(<GestionRiesgo id={42} nombre="Ana Torres" />)
    expect(html).toContain('Realizar reevaluación')
  })

  it('un cliente eliminado no ofrece evaluar ni reevaluar', () => {
    mockEstado.data = { puedeEvaluar: true, motivo: 'PRIMERA_EVALUACION' }
    const html = renderToStaticMarkup(<GestionRiesgo id={42} nombre="Ana Torres" estado="Eliminado" />)
    expect(html).not.toContain('Evaluar riesgo')
    expect(html).not.toContain('Solicitar reevaluación')
  })

  it('en el historial nombra todos los antecedentes marcados', () => {
    mockQueryState.data = [{ ...evaluacionBase, resultadoEvaluacion: 'Rechazado', tieneAntecedentes: true, idTipoAntecedente: 3, antecedentes: [3, 5] }]
    const html = renderToStaticMarkup(<GestionRiesgo id={42} nombre="Ana Torres" mostrarHistorialInicial />)
    expect(html).toContain('Lavado de activos, Narcotráfico')
  })

  it.each([
    ['Aprobado', 'puede registrarse'],
    ['Observado', 'no puede registrarse por ahora'],
    ['Rechazado', 'no puede registrarse'],
  ] as const)('el resultado %s se informa al enviar', (resultadoEvaluacion, texto) => {
    expect(mensajeResultado({ resultadoEvaluacion, estadoCliente: 'Activo' })).toContain(texto)
  })

  it('muestra la evaluación vigente con validez "Vigente hasta dd/mm/aaaa"', () => {
    mockQueryState.data = [{ ...evaluacionBase, vigenteHasta: '2027-12-31' }]
    const html = renderToStaticMarkup(<GestionRiesgo id={42} nombre="Ana Torres" />)

    expect(html).toContain('Aprobado')
    expect(html).toContain('Riesgo LAFT Bajo')
    expect(html).toContain('Vigente hasta 31/12/2027')
  })

  it('muestra "Vencida" cuando la fecha de vigencia ya pasó', () => {
    mockQueryState.data = [{ ...evaluacionBase, vigenteHasta: '2020-01-15' }]
    const html = renderToStaticMarkup(<GestionRiesgo id={42} nombre="Ana Torres" />)

    expect(html).toContain('Vencida')
    expect(html).not.toContain('Vigente hasta')
  })

  it('muestra mensaje cuando el cliente carece de evaluación vigente', () => {
    mockQueryState.data = [{ ...evaluacionBase, esVigente: false }]
    const html = renderToStaticMarkup(<GestionRiesgo id={42} nombre="Ana Torres" />)

    expect(html).toContain('El cliente carece de una evaluación vigente.')
  })

  it('en el historial incluye la columna "Vigente hasta" y el enlace a la solicitud cuando idSolicitud existe', () => {
    mockQueryState.data = [
      {
        ...evaluacionBase,
        idEvaluacion: 202,
        nivelRiesgoLAFT: 'Alto',
        vigenteHasta: '2027-06-15',
        idSolicitud: 789,
      },
    ]
    const html = renderToStaticMarkup(<GestionRiesgo id={42} nombre="Ana Torres" mostrarHistorialInicial />)

    expect(html).toContain('Vigente hasta')
    expect(html).toContain('15/06/2027')
    expect(html).toContain('Aprobada en la solicitud #789')
    expect(html).toContain('href="/aprobaciones/789"')
  })

  it('en el historial sin solicitud no muestra enlace de aprobación', () => {
    mockQueryState.data = [
      {
        ...evaluacionBase,
        idEvaluacion: 203,
        idSolicitud: null,
        vigenteHasta: null,
      },
    ]
    const html = renderToStaticMarkup(<GestionRiesgo id={42} nombre="Ana Torres" mostrarHistorialInicial />)

    expect(html).toContain('Vigente hasta')
    expect(html).toContain('—')
    expect(html).not.toContain('Aprobada en la solicitud #')
  })
})
