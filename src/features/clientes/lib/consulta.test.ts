import { describe, expect, it } from 'vitest'

import { FILTRO_REQUERIDO } from '@/features/clientes/api/clientes.contract'
import { armarBusqueda, FILTROS_INICIALES, formatearFecha } from '@/features/clientes/lib/consulta'

describe('E5-05 · armarBusqueda', () => {
  it('sin filtro (o solo con tipo) no hay búsqueda y se avisa', () => {
    expect(armarBusqueda(FILTROS_INICIALES, 1)).toEqual({ params: null, aviso: FILTRO_REQUERIDO })
    expect(armarBusqueda({ ...FILTROS_INICIALES, tipoCliente: 'Juridico' }, 1).params).toBeNull()
  })

  it('omite los vacíos y recorta el texto', () => {
    expect(armarBusqueda({ ...FILTROS_INICIALES, nombre: '  perez ', idAgenciaRegistro: '002', tipoCliente: 'Natural' }, 2)).toEqual({
      params: { page: 2, pageSize: 20, sort: 'fechaRegistro,desc', nombre: 'perez', idAgenciaRegistro: '002', tipoCliente: 'Natural' },
      aviso: null,
    })
  })

  it('el teléfono basta como filtro y se pide completo (CLI-I02)', () => {
    expect(armarBusqueda({ ...FILTROS_INICIALES, telefono: ' +593 99-000 0000 ' }, 1).params).toMatchObject({ telefono: '+593 99-000 0000' })
    expect(armarBusqueda({ ...FILTROS_INICIALES, telefono: '099-000' }, 1).aviso).toContain('7 dígitos')
    expect(armarBusqueda({ ...FILTROS_INICIALES, telefono: '099000000x' }, 1).aviso).toContain('solo puede tener números')
  })

  it('avisa si el nombre tiene menos de 3 letras', () => {
    expect(armarBusqueda({ ...FILTROS_INICIALES, nombre: 'pe' }, 1).aviso).toContain('al menos 3')
  })
})

describe('formatearFecha', () => {
  it('muestra el día de Ecuador de un instante en UTC, con zona o sin ella', () => {
    expect(formatearFecha('2027-01-02T01:16:00.123456')).toBe('1 de enero de 2027')
    expect(formatearFecha('2027-01-02T01:16:00Z')).toBe('1 de enero de 2027')
    expect(formatearFecha('2027-01-02T05:00:00Z', 'en-US')).toBe('January 2, 2027')
  })

  it('un día sin hora no se mueve y lo ilegible queda igual', () => {
    expect(formatearFecha('1990-01-15')).toBe('15 de enero de 1990')
    expect(formatearFecha('Tres de enero')).toBe('Tres de enero')
  })
})
