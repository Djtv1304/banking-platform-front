import { describe, expect, it } from 'vitest'
import { etiquetaContable, presentacionSolicitudPlantilla } from '@/features/contabilidad/lib/etiquetas'

describe('presentación contable reutilizada por Aprobaciones', () => {
  it('mantiene la presentación original sin idioma explícito', () => {
    expect(presentacionSolicitudPlantilla.campo('RET_EFECTIVO_CAJA')).toBe(etiquetaContable('RET_EFECTIVO_CAJA'))
    expect(presentacionSolicitudPlantilla.valor('codigoplantilla', 'RET_EFECTIVO_CAJA', {})).toBe(etiquetaContable('RET_EFECTIVO_CAJA'))
  })
  it('localiza un código reconocido fuera del mapa de campos', () => {
    expect(presentacionSolicitudPlantilla.campo('RET_EFECTIVO_CAJA', 'en')).toBe('Cash withdrawal at teller window')
    expect(presentacionSolicitudPlantilla.campo('RET_EFECTIVO_CAJA', 'es')).toBe(etiquetaContable('RET_EFECTIVO_CAJA'))
  })
  it('conserva campos y nombres personalizados', () => {
    expect(presentacionSolicitudPlantilla.campo('Texto propio ñ', 'en')).toBe('Texto propio ñ')
    expect(presentacionSolicitudPlantilla.valor('codigoplantilla', 'RET_EFECTIVO_CAJA', { nombre: 'Nombre propio ñ' }, 'en')).toBe('Nombre propio ñ')
  })
})