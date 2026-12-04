import { describe, expect, it } from 'vitest'

import type { FiltroCatalogo, ReporteCatalogo } from '@/features/reportes/api/reportes.contract'
import {
  agruparReportesPorModulo,
  construirFiltros,
  formatosDisponibles,
  leerFiltrosInicialesDeEstado,
  validarFiltros,
  valoresInicialesFiltros,
} from '@/features/reportes/lib/filtros'

const DEFINICION: FiltroCatalogo[] = [
  { nombre: 'desde', etiqueta: 'Desde', tipo: 'fecha', obligatorio: true, opciones: [] },
  { nombre: 'hasta', etiqueta: 'Hasta', tipo: 'fecha', obligatorio: true, opciones: [] },
  { nombre: 'agencia', etiqueta: 'Agencia', tipo: 'entero', obligatorio: false, opciones: [] },
  { nombre: 'referencia', etiqueta: 'Referencia', tipo: 'texto', obligatorio: false, opciones: [] },
  { nombre: 'estado', etiqueta: 'Estado', tipo: 'opcion', obligatorio: false, opciones: ['Activo', 'Cerrado'] },
]

describe('reportes/lib/filtros', () => {
  it('exige campos obligatorios y valida tipos fecha, entero, texto y opción', () => {
    const vacios = validarFiltros(DEFINICION, {}, 30)
    expect(vacios).toEqual({
      desde: 'Este campo es obligatorio.',
      hasta: 'Este campo es obligatorio.',
    })

    const invalidos = validarFiltros(
      DEFINICION,
      {
        desde: '2026-02-30',
        hasta: '2026-03-01',
        agencia: '12.5',
        referencia: 'a'.repeat(101),
        estado: 'Otro',
      },
      30,
    )
    expect(invalidos.desde).toBe('Ingresa una fecha válida.')
    expect(invalidos.agencia).toBe('Ingresa un número entero válido.')
    expect(invalidos.referencia).toBe('Máximo 100 caracteres.')
    expect(invalidos.estado).toBe('Selecciona una opción válida.')
  })

  it('valida orden de fechas y rangoMaximoDias entre desde y hasta', () => {
    const invertido = validarFiltros(
      DEFINICION,
      { desde: '2026-03-10', hasta: '2026-03-05' },
      30,
    )
    expect(invertido.hasta).toBe('La fecha de fin no puede ser anterior a la de inicio.')

    const excedido = validarFiltros(
      DEFINICION,
      { desde: '2026-01-01', hasta: '2026-02-15' },
      30,
    )
    expect(excedido.hasta).toBe('El rango máximo permitido es de 30 días.')

    const valido = validarFiltros(
      DEFINICION,
      { desde: '2026-01-01', hasta: '2026-01-31' },
      30,
    )
    expect(valido).toEqual({})
  })

  it('construirFiltros omite vacíos y convierte enteros a number', () => {
    const filtros = construirFiltros(DEFINICION, {
      desde: '2026-01-01',
      hasta: '2026-01-10',
      agencia: ' 12 ',
      referencia: '  ',
      estado: 'Activo',
    })

    expect(filtros).toEqual({
      desde: '2026-01-01',
      hasta: '2026-01-10',
      agencia: 12,
      estado: 'Activo',
    })
  })

  it('formatosDisponibles conserva solo formatos CSV y PDF ofrecidos', () => {
    expect(formatosDisponibles(['CSV', 'XLSX', 'pdf', 'CSV'])).toEqual(['CSV', 'PDF'])
    expect(formatosDisponibles(['PDF'])).toEqual(['PDF'])
    expect(formatosDisponibles([])).toEqual([])
  })

  it('agruparReportesPorModulo agrupa y ordena módulos y reportes', () => {
    const base = { filtros: [], columnas: [], formatos: ['CSV'], rangoMaximoDias: 30 }
    const reportes: ReporteCatalogo[] = [
      { ...base, codigo: 'CON-02', nombre: 'Mayor', modulo: 'Contabilidad' },
      { ...base, codigo: 'CLI-01', nombre: 'Clientes', modulo: 'Clientes' },
      { ...base, codigo: 'CON-01', nombre: 'Asientos', modulo: 'Contabilidad' },
    ]

    const grupos = agruparReportesPorModulo(reportes)
    expect(grupos.map((g) => g.modulo)).toEqual(['Clientes', 'Contabilidad'])
    expect(grupos[1].reportes.map((r) => r.codigo)).toEqual(['CON-01', 'CON-02'])
  })

  it('leerFiltrosInicialesDeEstado extrae filtros válidos solo para el reporte coincidente', () => {
    const reporteCta01: Pick<ReporteCatalogo, 'codigo' | 'filtros'> = {
      codigo: 'CTA-01',
      filtros: [
        { nombre: 'cuenta', etiqueta: 'Cuenta', tipo: 'entero', obligatorio: true, opciones: [] },
        { nombre: 'desde', etiqueta: 'Desde', tipo: 'fecha', obligatorio: true, opciones: [] },
        { nombre: 'hasta', etiqueta: 'Hasta', tipo: 'fecha', obligatorio: true, opciones: [] },
      ],
    }

    const prellenados = leerFiltrosInicialesDeEstado(
      { codigo: 'CTA-01', filtros: { cuenta: 42, desconocido: 'abc' } },
      reporteCta01,
    )
    expect(prellenados).toEqual({ cuenta: '42' })
    expect(valoresInicialesFiltros(reporteCta01.filtros, prellenados)).toEqual({
      cuenta: '42',
      desde: '',
      hasta: '',
    })

    expect(
      leerFiltrosInicialesDeEstado({ codigo: 'CTA-02', filtros: { cuenta: 42 } }, reporteCta01),
    ).toBeUndefined()
  })

  it('leerFiltrosInicialesDeEstado descarta formas inválidas y valores incompatibles con el tipo', () => {
    const reporte: Pick<ReporteCatalogo, 'codigo' | 'filtros'> = {
      codigo: 'CTA-01',
      filtros: DEFINICION.concat({
        nombre: 'cuenta',
        etiqueta: 'Cuenta',
        tipo: 'entero',
        obligatorio: true,
        opciones: [],
      }),
    }

    for (const estadoInvalido of [null, undefined, 'CTA-01', 123, [], {}, { codigo: 'CTA-01' }, { codigo: 'CTA-01', filtros: [] }]) {
      expect(leerFiltrosInicialesDeEstado(estadoInvalido, reporte)).toBeUndefined()
    }

    const resultado = leerFiltrosInicialesDeEstado(
      {
        codigo: 'CTA-01',
        filtros: {
          cuenta: 15,
          agencia: '12.5',
          desde: '2026-02-30',
          estado: 'Invalido',
          referencia: { nested: true },
          extra: 'ignorado',
        },
      },
      reporte,
    )
    expect(resultado).toEqual({ cuenta: '15' })
  })
})
