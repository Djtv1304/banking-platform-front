import { expect, it } from 'vitest'
import { presentarReporte, textoOpcion } from '@/features/reportes/lib/presentacion'
import type { ReporteCatalogo } from '@/features/reportes/api/reportes.contract'

const reporte: ReporteCatalogo = {
  codigo: 'CTA-01', nombre: 'Reporte propio', modulo: 'Cuenta', rangoMaximoDias: 30, formatos: ['PDF'],
  filtros: [
    { nombre: 'cuenta', etiqueta: 'Cuenta', tipo: 'texto', obligatorio: true, opciones: [] },
    { nombre: 'desde', etiqueta: 'Cliente', tipo: 'fecha', obligatorio: true, opciones: [] },
  ],
  columnas: [
    { clave: 'saldo', titulo: 'Saldo', tipo: 'numero', total: true },
    { clave: 'fecha', titulo: 'Cuenta', tipo: 'fecha', total: false },
  ],
}

it('exige código, campo y original exactos. Conserva campos personalizados, claves y DTO', () => {
  const ingles = presentarReporte('en', reporte)
  expect(ingles.filtros.map(f => f.etiqueta)).toEqual(['Account', 'Cliente'])
  expect(ingles.columnas.map(c => c.titulo)).toEqual(['Balance', 'Cuenta'])
  expect(ingles.nombre).toBe(reporte.nombre)
  expect(ingles.modulo).toBe(reporte.modulo)
  expect(ingles.filtros[0].nombre).toBe('cuenta')
  expect(reporte.filtros[0].etiqueta).toBe('Cuenta')
  expect(presentarReporte('es', reporte)).toBe(reporte)
  const propio = { ...reporte, codigo: 'QA' }
  expect(presentarReporte('en', propio)).toBe(propio)
})

it('reconoce nombre y módulo originales de forma independiente', () => {
  const base = { ...reporte, nombre: 'Estado de cuenta', modulo: 'cuentas' }
  expect(presentarReporte('en', base)).toMatchObject({ nombre: 'Account statement', modulo: 'Accounts' })
  expect(presentarReporte('en', { ...base, nombre: 'Todos' })).toMatchObject({ nombre: 'Todos', modulo: 'Accounts' })
})

it('traduce únicamente opciones documentadas del filtro correspondiente', () => {
  expect(textoOpcion('en', 'SIS-01', 'resultado', 'Exitoso')).toBe('Successful')
  expect(textoOpcion('en', 'SIS-01', 'estado', 'Exitoso')).toBe('Exitoso')
  expect(textoOpcion('en', 'SIS-01', 'resultado', 'Todos')).toBe('Todos')
})
