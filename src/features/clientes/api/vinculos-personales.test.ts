import { afterEach, describe, expect, it, vi } from 'vitest'
import { listarVinculosPersonales } from '@/features/clientes/api/vinculos-personales'
import { apiClient } from '@/shared/api'

afterEach(() => vi.restoreAllMocks())

describe('contrato de vínculos personales', () => {
  it('acepta los vínculos que intervienen en la aprobación de crédito junto con las referencias previas', async () => {
    const tipos = ['SujetoCupo', 'Vinculado', 'Referencia', 'Consanguinidad']
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: tipos.map((tipo, indice) => ({
        idRelacion: indice + 1, idClienteRelacionado: 123, tipo, nombre: 'Persona QA',
        grado: tipo === 'Consanguinidad' ? 2 : null, fechaInicio: '2026-12-20', fechaFin: null,
      })),
    })
    const vinculos = await listarVinculosPersonales(45)
    expect(vinculos.map(vinculo => vinculo.tipo)).toEqual(tipos)
    expect(vinculos.at(-1)?.grado).toBe(2)
  })
})
