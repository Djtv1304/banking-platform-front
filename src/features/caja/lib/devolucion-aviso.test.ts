import { describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

import { etiquetaAutorizador } from '@/features/caja/lib/dotacion'
import { jornadaSuperoCorte } from '@/features/caja/lib/formato'

describe('etiquetaAutorizador', () => {
  it('distingue homónimos por rol y, si coinciden, por número', () => {
    const lista = [
      { idUsuario: 8, nombreCompleto: 'Hugo Boss', rol: 'ADMIN' },
      { idUsuario: 9, nombreCompleto: 'Hugo Boss', rol: 'SUPERVISOR' },
      { idUsuario: 10, nombreCompleto: 'Ana', rol: 'SUPERVISOR' },
      { idUsuario: 11, nombreCompleto: 'Ana', rol: 'SUPERVISOR' },
    ]
    expect(etiquetaAutorizador(lista[0], lista)).toBe('Hugo Boss · Administrador')
    expect(etiquetaAutorizador(lista[1], lista)).toBe('Hugo Boss · Supervisor')
    expect(etiquetaAutorizador(lista[2], lista)).toBe('Ana · Supervisor (n.º 10)')
  })
})

describe('jornadaSuperoCorte', () => {
  const jornada = { estado: 'ABIERTA' as const, fechaHoraApertura: '2026-12-10T15:00:00-05:00' }
  it('avisa si se abrió otro día contable', () => {
    expect(jornadaSuperoCorte(jornada, new Date('2026-12-11T15:00:00-05:00'))).toBe(true)
    expect(jornadaSuperoCorte(jornada, new Date('2026-12-10T20:00:00-05:00'))).toBe(false)
  })
})
