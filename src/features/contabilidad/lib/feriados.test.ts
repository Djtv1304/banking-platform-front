import { describe, expect, it } from 'vitest'

import { ApiError } from '@/shared/api'
import type { Feriado } from '@/features/contabilidad/api/feriados.contract'
import {
  aEntrada,
  aParche,
  diasDelRango,
  esLocal,
  esModificable,
  feriadoFormSchema,
  feriadoFormSchemaDesde,
  mensajeErrorFeriados,
  rangoFeriado,
  valoresIniciales,
  type FeriadoFormInput,
} from '@/features/contabilidad/lib/feriados'
import { MENSAJE_NO_DISPONIBLE } from '@/features/contabilidad/lib/mensajes'

const feriado = (cambios: Partial<Feriado> = {}): Feriado => ({
  idFeriado: 7,
  nombre: 'Navidad',
  fechaDesde: '2026-12-25',
  fechaHasta: '2026-12-25',
  fechaOriginal: null,
  esTrasladado: false,
  motivoTraslado: null,
  festivaNacional: true,
  idCiudad: null,
  ...cambios,
})

const formulario = (cambios: Partial<FeriadoFormInput> = {}): FeriadoFormInput => ({
  nombre: 'Navidad',
  fechaDesde: '2026-12-25',
  fechaHasta: '2026-12-25',
  local: false,
  idCiudad: '',
  trasladado: false,
  fechaOriginal: '',
  motivoTraslado: '',
  ...cambios,
})

const errores = (valores: FeriadoFormInput) => {
  const resultado = feriadoFormSchema.safeParse(valores)
  return resultado.success ? {} : Object.fromEntries(resultado.error.issues.map((i) => [i.path.join('.'), i.message]))
}

describe('feriadoFormSchema', () => {
  it('acepta un feriado de un día y recorta el nombre', () => {
    const resultado = feriadoFormSchema.parse(formulario({ nombre: '  Navidad  ' }))
    expect(resultado.nombre).toBe('Navidad')
  })

  it('exige nombre y las dos fechas', () => {
    expect(errores(formulario({ nombre: ' ', fechaDesde: '', fechaHasta: '' }))).toEqual({
      nombre: 'Escribe el nombre del feriado.',
      fechaDesde: 'Elige el primer día de descanso.',
      fechaHasta: 'Elige el último día de descanso.',
    })
  })

  it('rechaza un rango invertido o de más de 15 días', () => {
    expect(errores(formulario({ fechaHasta: '2026-12-24' })).fechaHasta).toMatch(/anterior al primero/)
    expect(errores(formulario({ fechaDesde: '2026-12-20', fechaHasta: '2027-01-04' })).fechaHasta).toMatch(/15 días/)
    expect(diasDelRango('2026-12-20', '2027-01-03')).toBe(15)
    expect(errores(formulario({ fechaDesde: '2026-12-20', fechaHasta: '2027-01-03' }))).toEqual({})
  })

  it('rechaza años anteriores a 1900, que el backend guarda pero no deja consultar', () => {
    expect(errores(formulario({ fechaDesde: '0009-02-20', fechaHasta: '0009-02-20' }))).toEqual({
      fechaDesde: 'Revisa el año: desde 1900, con 4 dígitos.',
      fechaHasta: 'Revisa el año: desde 1900, con 4 dígitos.',
    })
    expect(errores(formulario({ trasladado: true, fechaOriginal: '0202-12-23', motivoTraslado: 'Ley' })).fechaOriginal).toMatch(/desde 1900/)
  })

  it('con la fecha vigente, el descanso tiene que empezar después de ella', () => {
    const conVigente = (valores: ReturnType<typeof formulario>) => feriadoFormSchemaDesde('2026-12-02').safeParse(valores)
    expect(conVigente(formulario({ fechaDesde: '2026-12-02', fechaHasta: '2026-12-02' })).error?.issues.map((i) => i.message)).toEqual([
      'Elige un día posterior a la fecha contable vigente.',
    ])
    expect(conVigente(formulario({ fechaDesde: '2025-06-10', fechaHasta: '2025-06-10' })).success).toBe(false)
    expect(conVigente(formulario()).success).toBe(true)
  })

  it('un feriado local necesita su ciudad', () => {
    expect(errores(formulario({ local: true }))).toEqual({ idCiudad: 'Elige la ciudad.' })
    expect(errores(formulario({ local: true, idCiudad: '3' }))).toEqual({})
  })

  it('un traslado necesita el día original fuera del descanso y el motivo', () => {
    expect(errores(formulario({ trasladado: true }))).toEqual({
      fechaOriginal: 'Indica el día en que caía el feriado.',
      motivoTraslado: 'Explica por qué se trasladó.',
    })
    expect(errores(formulario({ trasladado: true, fechaOriginal: '2026-12-25', motivoTraslado: 'Ley' })).fechaOriginal).toMatch(
      /dentro del descanso/,
    )
    expect(errores(formulario({ trasladado: true, fechaOriginal: '2026-12-23', motivoTraslado: 'Ley' }))).toEqual({})
  })
})

describe('cuerpos del POST y del PATCH', () => {
  it('el alta solo manda el traslado si está marcado', () => {
    const datos = feriadoFormSchema.parse(formulario({ fechaOriginal: '2026-12-23', motivoTraslado: 'x' }))
    expect(aEntrada(datos)).toEqual({ nombre: 'Navidad', fechaDesde: '2026-12-25', fechaHasta: '2026-12-25' })
    const trasladado = feriadoFormSchema.parse(formulario({ trasladado: true, fechaOriginal: '2026-12-23', motivoTraslado: 'Ley' }))
    expect(aEntrada(trasladado)).toMatchObject({ fechaOriginal: '2026-12-23', motivoTraslado: 'Ley' })
  })

  it('el alta lleva la ciudad solo si el feriado es local', () => {
    expect(aEntrada(feriadoFormSchema.parse(formulario({ local: true, idCiudad: '3' })))).toEqual({
      nombre: 'Navidad', fechaDesde: '2026-12-25', fechaHasta: '2026-12-25', idCiudad: 3,
    })
    expect(aEntrada(feriadoFormSchema.parse(formulario({ idCiudad: '3' })))).not.toHaveProperty('idCiudad')
  })

  it('un feriado local pasa a otra ciudad y uno nacional nunca lleva ciudad', () => {
    const local = feriado({ festivaNacional: false, idCiudad: 3 })
    expect(valoresIniciales(local)).toMatchObject({ local: true, idCiudad: '3' })
    expect(aParche(local, feriadoFormSchema.parse(valoresIniciales(local)))).toBeNull()
    expect(aParche(local, feriadoFormSchema.parse({ ...valoresIniciales(local), idCiudad: '5' }))).toEqual({ idCiudad: 5 })
    expect(aParche(feriado(), feriadoFormSchema.parse(formulario({ idCiudad: '5' })))).toBeNull()
  })

  it('el parche lleva solo lo que cambió y null para quitar el traslado', () => {
    const guardado = feriado()
    expect(aParche(guardado, feriadoFormSchema.parse(valoresIniciales(guardado)))).toBeNull()
    expect(aParche(guardado, feriadoFormSchema.parse(formulario({ fechaHasta: '2026-12-26' })))).toEqual({ fechaHasta: '2026-12-26' })

    const trasladado = feriado({ esTrasladado: true, fechaOriginal: '2026-12-23', motivoTraslado: 'Ley' })
    expect(aParche(trasladado, feriadoFormSchema.parse(formulario()))).toEqual({ fechaOriginal: null, motivoTraslado: null })
    expect(
      aParche(trasladado, feriadoFormSchema.parse(formulario({ trasladado: true, fechaOriginal: '2026-12-23', motivoTraslado: 'Decreto' }))),
    ).toEqual({ fechaOriginal: '2026-12-23', motivoTraslado: 'Decreto' })
  })
})

describe('utilidades', () => {
  it('cuenta los días del rango incluyendo los extremos', () => {
    expect(diasDelRango('2026-12-25', '2026-12-25')).toBe(1)
    expect(diasDelRango('2026-12-31', '2027-01-02')).toBe(3)
  })

  it('un feriado, nacional o local, se cambia mientras no empieza', () => {
    const local = feriado({ festivaNacional: false, idCiudad: 3 })
    expect(esLocal(feriado())).toBe(false)
    expect(esLocal(local)).toBe(true)
    for (const uno of [feriado(), local]) {
      expect(esModificable(uno, '2026-12-02', true)).toBe(true)
      expect(esModificable(uno, uno.fechaDesde, true)).toBe(false)
    }
  })

  it('sin el permiso de plataforma solo se tocan los locales y el alta nace local', () => {
    const local = feriado({ festivaNacional: false, idCiudad: 3 })
    expect(esModificable(feriado(), '2026-12-02', false)).toBe(false)
    expect(esModificable(local, '2026-12-02', false)).toBe(true)
    expect(valoresIniciales(null)).toMatchObject({ local: false })
    expect(valoresIniciales(null, true)).toMatchObject({ local: true, idCiudad: '' })
  })

  it('muestra un día o un rango', () => {
    expect(rangoFeriado(feriado(), (iso) => iso)).toBe('2026-12-25')
    expect(rangoFeriado(feriado({ fechaHasta: '2026-12-26' }), (iso) => iso)).toBe('2026-12-25 – 2026-12-26')
  })
})

describe('mensajeErrorFeriados', () => {
  const mensaje = (status: number, code: string, operacion: 'consulta' | 'mantenimiento' = 'mantenimiento') =>
    mensajeErrorFeriados(new ApiError('del servidor', status, code), operacion)

  it('traduce las reglas del calendario', () => {
    expect(mensaje(409, 'FECHA_EN_CURSO')).toMatch(/posteriores a la fecha contable vigente/)
    expect(mensaje(409, 'FECHA_CON_MOVIMIENTOS')).toMatch(/asientos u operaciones/)
    expect(mensaje(409, 'FERIADO_DUPLICADO')).toMatch(/Se cruza con otro feriado/)
    expect(mensaje(403, 'ACCESO_EXCLUSIVO_MATRIZ')).toMatch(/agencia Matriz/)
  })

  it('el 403 genérico depende de la operación y lo desconocido usa el mensaje del servidor', () => {
    expect(mensaje(403, 'SIN_PERMISO', 'consulta')).toBe('Tu rol no tiene acceso a los feriados.')
    expect(mensaje(403, 'SIN_PERMISO')).toBe('Tu rol no puede cambiar los feriados.')
    expect(mensaje(500, 'ERROR_INTERNO')).toBe('del servidor')
    // El servidor nombra a la cooperativa que lo impide: su mensaje se muestra tal cual
    expect(mensaje(409, 'OTRA_COOPERATIVA_LO_IMPIDE')).toBe('del servidor')
    expect(mensaje(404, 'HTTP_404', 'consulta')).toBe(MENSAJE_NO_DISPONIBLE)
  })
})
