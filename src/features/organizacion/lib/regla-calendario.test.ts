import { describe, expect, it } from 'vitest'

import type { OpcionesRegla, ReglaCalendario, ReglaRegistrada } from '@/features/organizacion/api/regla-calendario.contract'
import {
  aReglaNueva,
  camposEditables,
  camposVisibles,
  etiquetaCampoRegla,
  etiquetaValor,
  mensajeErrorRegla,
  reglaFormSchemaDesde,
  soloRegla,
  valoresInicialesRegla,
} from '@/features/organizacion/lib/regla-calendario'
import { ApiError } from '@/shared/api'

const CREDITO: OpcionesRegla = { desplazamientos: ['NINGUNO', 'SIGUIENTE', 'ANTERIOR'], basesDias: [360], conteosMeses: ['COMPLETOS', 'REALES'] }
const CUENTA: OpcionesRegla = { desplazamientos: ['NINGUNO'], basesDias: [360, 365], conteosMeses: ['COMPLETOS'] }

const registrada = (datos: Partial<ReglaRegistrada>): ReglaRegistrada => ({
  idRegla: 1,
  vigenciaDesde: '2027-01-01',
  revision: 1,
  estado: 'Programada',
  responsable: 'Ana QA(7)',
  fechaCreacion: '2026-12-29T10:00:00Z',
  desplazamiento: 'SIGUIENTE',
  baseDias: 360,
  conteoMeses: 'COMPLETOS',
  ...datos,
})
const regla = (historial: ReglaRegistrada[] = []): ReglaCalendario => ({
  fechaConsulta: '2026-12-29',
  vigente: { desplazamiento: 'NINGUNO', baseDias: 360, conteoMeses: 'COMPLETOS' },
  opciones: CREDITO,
  historial,
  solicitudPendiente: null,
})
const igual = (mensaje: string) => mensaje

describe('lo que cada tipo de producto deja elegir (#869)', () => {
  it('en créditos se eligen el vencimiento y los meses; la base sólo se lee', () => {
    expect(camposEditables(CREDITO).map((c) => c.campo)).toEqual(['desplazamiento', 'conteoMeses'])
    expect(camposVisibles(CREDITO)).toEqual(['desplazamiento', 'conteoMeses', 'baseDias'])
  })

  it('en cuentas sólo aplica la base de cálculo', () => {
    expect(camposEditables(CUENTA)).toEqual([{ campo: 'baseDias', opciones: ['360', '365'] }])
    expect(camposVisibles(CUENTA)).toEqual(['baseDias'])
  })
})

describe('el formulario', () => {
  it('parte de la regla vigente, o de la última programada para no deshacerla', () => {
    expect(valoresInicialesRegla(regla())).toMatchObject({ vigenciaDesde: '', desplazamiento: 'NINGUNO', baseDias: '360' })
    const historial = [
      registrada({ idRegla: 3, vigenciaDesde: '2027-03-01', desplazamiento: 'ANTERIOR' }),
      registrada({ idRegla: 2, vigenciaDesde: '2027-02-01' }),
      registrada({ idRegla: 1, vigenciaDesde: '2027-04-01', estado: 'Reemplazada', desplazamiento: 'NINGUNO' }),
    ]
    expect(valoresInicialesRegla(regla(historial)).desplazamiento).toBe('ANTERIOR')
  })

  it('exige una fecha y no acepta una anterior a hoy', () => {
    const esquema = reglaFormSchemaDesde('2026-12-29')
    const datos = { desplazamiento: 'SIGUIENTE', conteoMeses: 'COMPLETOS', baseDias: '360' }
    expect(esquema.safeParse({ ...datos, vigenciaDesde: '' }).error?.issues.map((i) => i.message)).toEqual(['Elige una fecha.'])
    expect(esquema.safeParse({ ...datos, vigenciaDesde: '2026-12-28' }).error?.issues[0].message).toBe('La fecha no puede ser anterior a hoy.')
    expect(aReglaNueva(esquema.parse({ ...datos, vigenciaDesde: '2026-12-29' }))).toEqual({
      vigenciaDesde: '2026-12-29',
      desplazamiento: 'SIGUIENTE',
      conteoMeses: 'COMPLETOS',
      baseDias: 360,
    })
  })
})

describe('los textos', () => {
  it('nombra campos y valores, y deja tal cual lo que no conoce', () => {
    expect(etiquetaValor(360, igual)).toBe('360 días')
    expect(etiquetaValor('SIGUIENTE', igual)).toBe('Pasa al siguiente día hábil')
    expect(etiquetaValor('OTRO', igual)).toBe('OTRO')
    expect(etiquetaCampoRegla('baseDias', igual)).toBe('Base de cálculo')
    expect(etiquetaCampoRegla('otro', igual)).toBe('otro')
  })

  it('de la solicitud toma sólo los campos de la regla', () => {
    expect(soloRegla({ subproducto: 'Consumo', vigenciaDesde: '2027-01-01', baseDias: 360, desplazamiento: 'SIGUIENTE', conteoMeses: null })).toEqual({
      baseDias: '360',
      desplazamiento: 'SIGUIENTE',
    })
  })

  it('explica los rechazos y avisa si el back aún no tiene las reglas', () => {
    expect(mensajeErrorRegla(new ApiError('', 422, 'SIN_CAMBIOS'), igual)).toContain('ya es la que rige')
    const sinHabilitar = 'Las reglas de calendario todavía no están habilitadas.'
    expect(mensajeErrorRegla(new ApiError('', 503, 'REGLAS_CALENDARIO_NO_DISPONIBLES'), igual)).toBe(sinHabilitar)
    expect(mensajeErrorRegla(new ApiError('Not Found', 404, 'NOT_FOUND'), igual)).toBe(sinHabilitar)
    expect(mensajeErrorRegla(new ApiError('', 404, 'SUBPRODUCTO_NO_ENCONTRADO'), igual)).toContain('ya no existe')
    expect(mensajeErrorRegla(new ApiError('', 403, 'FORBIDDEN'), igual)).toContain('No tienes permiso')
  })
})
