import { afterEach, describe, expect, it, vi } from 'vitest'
import { agenciaConsultada, destinosAlcance, etiquetaAlcance, opcionesAgencia } from '@/features/parametros/lib/alcance'
import * as api from '@/features/parametros/api/parametros.api'
import { apiClient } from '@/shared/api'

const permitidas = [
  { idAgencia: '001', codigo: 'MAT', estado: 'A' },
  { idAgencia: '002', codigo: 'NORTE', estado: 'A' },
  { idAgencia: '003', codigo: 'SUR', estado: 'I' },
]
const agencias = opcionesAgencia(permitidas, [{ idAgencia: '001', tipoAgencia: 'Matriz' }, { idAgencia: '002', tipoAgencia: 'Sucursal' }])

describe('alcance de parametros', () => {
  afterEach(() => { vi.restoreAllMocks() })

  it('conserva el alcance explicito, incluido Global, al navegar al detalle', () => {
    expect(agenciaConsultada(new URLSearchParams(), '002')).toBe('002')
    expect(agenciaConsultada(new URLSearchParams('idAgencia='), '002')).toBeNull()
    expect(agenciaConsultada(new URLSearchParams('idAgencia=001'), '002')).toBe('001')
  })

  it('solo ofrece agencias activas y marca la matriz', () => {
    expect(agencias).toEqual([{ idAgencia: '001', codigo: 'MAT', esMatriz: true }, { idAgencia: '002', codigo: 'NORTE', esMatriz: false }])
    expect(opcionesAgencia(permitidas).every(a => !a.esMatriz)).toBe(true)
  })

  it('resuelve los destinos de cada modo', () => {
    expect(destinosAlcance('global', ['002'], agencias)).toEqual({ destinos: [null] })
    expect(destinosAlcance('matriz', [], agencias)).toEqual({ destinos: ['001'] })
    expect(destinosAlcance('una', ['002'], agencias)).toEqual({ destinos: ['002'] })
    expect(destinosAlcance('varias', ['002', '001', '002', '999'], agencias)).toEqual({ destinos: ['002', '001'] })
  })

  it('exige seleccion valida', () => {
    expect(destinosAlcance('una', [], agencias)).toHaveProperty('error')
    expect(destinosAlcance('una', ['001', '002'], agencias)).toHaveProperty('error')
    expect(destinosAlcance('varias', ['999'], agencias)).toHaveProperty('error')
    expect(destinosAlcance('matriz', [], agencias.filter(a => !a.esMatriz))).toHaveProperty('error')
  })

  it('etiqueta el alcance para el usuario', () => {
    expect(etiquetaAlcance(null, agencias)).toBe('Global')
    expect(etiquetaAlcance('001', agencias)).toBe('Agencia MAT (001) · Matriz')
    expect(etiquetaAlcance('002', agencias)).toBe('Agencia NORTE (002)')
    expect(etiquetaAlcance('050')).toBe('Agencia 050')
  })

  it('registra un valor por agencia y reporta cada resultado sin detenerse en un fallo', async () => {
    const post = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ data: { idParametroValor: 7, estado: 'Registrado' }, status: 201 })
      .mockRejectedValueOnce(new Error('fallo'))
      .mockResolvedValueOnce({ data: { idSolicitud: 9, estado: 'Pendiente', requiereAprobacion: true }, status: 202 })
    const r = await api.programarEnAlcance('LIMITE', '10', '2026-12-01', ['001', '002', null])
    expect(post.mock.calls.map(c => (c[1] as { idAgencia: string | null }).idAgencia)).toEqual(['001', '002', null])
    expect(r.map(x => x.tipo)).toEqual(['registrado', 'error', 'pendiente'])
  })
})
