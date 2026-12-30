import { describe, expect, it } from 'vitest'

import { csvRechazadas, leerColumnas } from '@/features/lotes/lib/lotes'

describe('archivos por lotes', () => {
  it('lee las columnas con su tipo y si son opcionales', () => {
    expect(leerColumnas('idCliente:entero\nnota?\n')).toEqual([
      { nombre: 'idCliente', tipo: 'ENTERO', obligatoria: true },
      { nombre: 'nota', tipo: 'TEXTO', obligatoria: false },
    ])
    expect(leerColumnas('a:OTRO')).toBeNull()
    expect(leerColumnas('1mal')).toBeNull()
    expect(leerColumnas('  ')).toBeNull()
  })

  it('descarga solo las rechazadas y neutraliza fórmulas', () => {
    const csv = csvRechazadas([
      { numeroFila: 1, estado: 'APLICADA', motivo: null, referencia: '7', datos: { idCliente: 1 } },
      { numeroFila: 2, estado: 'RECHAZADA', motivo: 'Falta idSubProducto.', referencia: null, datos: { idCliente: '=1+1' } },
    ])
    expect(csv).toBe("fila;motivo;idCliente\r\n2;Falta idSubProducto.;'=1+1")
  })
})
