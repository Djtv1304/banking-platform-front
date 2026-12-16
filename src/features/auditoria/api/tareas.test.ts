import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

import { apiClient } from '@/shared/api'
import { hasAnyRole } from '@/features/auth'
import { cambiarEstadoTarea, cambiarHorarioTarea, listarEjecucionesTarea, listarTareas, reejecutarTarea } from '@/features/auditoria/api/tareas.api'
import {
  esquemaMotivoTarea,
  paginaEjecucionesSchema,
  resultadoReejecucionSchema,
  TAREAS_ROLES,
  tareasSchema,
} from '@/features/auditoria/api/tareas.contract'
import { esTareaCritica, etiquetaEstadoTarea, puedeCambiarEstadoTarea, puedeEditarHorarioTarea, puedeReejecutarTarea, validarHorarioTarea } from '@/features/auditoria/lib/tareas'

const EJECUCION_BASE = {
  idEjecucion: 42,
  codigo: 'CIERRE_NOCTURNO',
  inicioUtc: '2026-12-03T05:00:00Z',
  finUtc: '2026-12-03T05:01:12Z',
  resultado: 'Exitoso',
  procesados: 120,
  modificados: 14,
  codigoError: null,
  ejecutadaPor: null,
  motivo: null,
  duracionMs: 72000,
}

describe('E8-08 · contrato API de Monitor de tareas', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('admite tareas lanzadas a mano: ejecutadaPor es el id de identidad (texto)', () => {
    const pagina = paginaEjecucionesSchema.parse({
      items: [{ ...EJECUCION_BASE, ejecutadaPor: 'user_01HZX', motivo: 'Reintento' }], total: 1, page: 1, pageSize: 15,
    })
    expect(pagina.items[0].ejecutadaPor).toBe('user_01HZX')
  })

  it('valida la lista de tareas con última ejecución o sin ejecuciones previas', () => {
    const parsed = tareasSchema.parse([
      {
        codigo: 'CIERRE_NOCTURNO',
        descripcion: 'Cierre diario automático',
        modulo: 'Contabilidad',
        programacion: '0 0 * * *',
        estado: 'Fallido',
        permiteManual: true,
        ventanaEsperadaMin: 30,
        enCurso: false,
        ultimaEjecucion: EJECUCION_BASE,
      },
      {
        codigo: 'DEPURACION_SESIONES',
        descripcion: 'Limpieza de sesiones expiradas',
        modulo: 'Seguridad',
        programacion: '0 * * * *',
        estado: 'Activo',
        permiteManual: false,
        ventanaEsperadaMin: null,
        enCurso: true,
        ultimaEjecucion: null,
      },
    ])

    expect(parsed).toHaveLength(2)
    expect(parsed[0].ultimaEjecucion?.idEjecucion).toBe(42)
    expect(parsed[1].ultimaEjecucion).toBeNull()
  })

  it('valida la respuesta paginada de ejecuciones y el resultado de reejecución', () => {
    const pagina = paginaEjecucionesSchema.parse({
      items: [EJECUCION_BASE],
      total: 1,
      page: 1,
      pageSize: 15,
    })
    expect(pagina.items).toHaveLength(1)

    const reejecucion = resultadoReejecucionSchema.parse({
      codigo: 'CIERRE_NOCTURNO',
      resultado: 'Exitoso',
      procesados: 10,
      modificados: 2,
      errores: 0,
      ejecucion: null,
    })
    expect(reejecucion.errores).toBe(0)
  })

  it('envía las peticiones correctas y coloca el motivo únicamente en el body', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: [] })
    await listarTareas()
    expect(getSpy).toHaveBeenCalledWith('/api/v1/sistema/tareas')

    getSpy.mockResolvedValueOnce({
      data: { items: [EJECUCION_BASE], total: 1, page: 2, pageSize: 15 },
    })
    await listarEjecucionesTarea('CIERRE_NOCTURNO', 2, 15)
    expect(getSpy).toHaveBeenCalledWith('/api/v1/sistema/tareas/CIERRE_NOCTURNO/ejecuciones', {
      params: { page: 2, pageSize: 15 },
    })

    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        codigo: 'CIERRE_NOCTURNO',
        resultado: 'Exitoso',
        procesados: 5,
        modificados: 1,
        errores: 0,
        ejecucion: EJECUCION_BASE,
      },
    })
    await reejecutarTarea('CIERRE_NOCTURNO', 'Reproceso tras caída de red')
    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/sistema/tareas/CIERRE_NOCTURNO/ejecuciones',
      { motivo: 'Reproceso tras caída de red' },
    )
    expect(postSpy.mock.calls[0]?.[2]).toBeUndefined()
  })
})

describe('E8-08 · visibilidad por rol', () => {
  it('permite acceder a la pantalla únicamente a ADMIN y AUDITOR', () => {
    expect(hasAnyRole(['ADMIN'], TAREAS_ROLES)).toBe(true)
    expect(hasAnyRole(['AUDITOR'], TAREAS_ROLES)).toBe(true)
    expect(hasAnyRole(['SUPERVISOR'], TAREAS_ROLES)).toBe(false)
    expect(hasAnyRole(['CONTADOR'], TAREAS_ROLES)).toBe(false)
    expect(hasAnyRole(['CAJERO'], TAREAS_ROLES)).toBe(false)
  })

  it('habilita el botón Reejecutar solo para ADMIN y tareas con permiteManual', () => {
    expect(puedeReejecutarTarea(['ADMIN'], { permiteManual: true })).toBe(true)
    expect(puedeReejecutarTarea(['ADMIN'], { permiteManual: false })).toBe(false)
    expect(puedeReejecutarTarea(['AUDITOR'], { permiteManual: true })).toBe(false)
    expect(puedeReejecutarTarea(['SUPERVISOR'], { permiteManual: true })).toBe(false)
  })
})

describe('E8-08 · validación del motivo de reejecución (5..300 caracteres)', () => {
  it('rechaza motivos vacíos, menores a 5 caracteres o mayores a 300', () => {
    expect(esquemaMotivoTarea.safeParse({ motivo: '' }).success).toBe(false)
    expect(esquemaMotivoTarea.safeParse({ motivo: '   ' }).success).toBe(false)
    expect(esquemaMotivoTarea.safeParse({ motivo: 'abcd' }).success).toBe(false)
    expect(esquemaMotivoTarea.safeParse({ motivo: '  abcd  ' }).success).toBe(false)
    expect(esquemaMotivoTarea.safeParse({ motivo: 'x'.repeat(301) }).success).toBe(false)
  })

  it('acepta motivos entre 5 y 300 caracteres y recorta espacios extremos', () => {
    const corto = esquemaMotivoTarea.safeParse({ motivo: '  abcde  ' })
    expect(corto.success).toBe(true)
    if (corto.success) expect(corto.data.motivo).toBe('abcde')

    expect(esquemaMotivoTarea.safeParse({ motivo: 'x'.repeat(300) }).success).toBe(true)
  })
})

describe('Activar/desactivar tareas', () => {
  it('envía PATCH con estado, motivo y confirmación solo en el body', async () => {
    const spy = vi.spyOn(apiClient, 'patch').mockResolvedValueOnce({
      data: { codigo: 'CRE_X', estado: 'A', estadoAnterior: 'I', critica: false },
    })
    const r = await cambiarEstadoTarea('CRE_X', 'A', 'Reactivación acordada', false)
    expect(spy).toHaveBeenCalledWith('/api/v1/sistema/tareas/CRE_X/estado', {
      estado: 'A',
      motivo: 'Reactivación acordada',
      confirmarCritica: false,
    })
    expect(r.estado).toBe('A')
  })

  it('solo ADMIN cambia estado; reconoce críticas y etiqueta Inactiva', () => {
    expect(puedeCambiarEstadoTarea(['ADMIN'])).toBe(true)
    expect(puedeCambiarEstadoTarea(['AUDITOR'])).toBe(false)
    expect(esTareaCritica('SIS_VIGILANTE')).toBe(true)
    expect(esTareaCritica('CRE_X')).toBe(false)
    expect(etiquetaEstadoTarea('I')).toBe('Inactiva')
    expect(etiquetaEstadoTarea('A')).toBe('Activa')
  })
})

describe('Horario editable de tareas', () => {
  it('valida hora HH:MM en diarias y minutos dentro de la ventana en periódicas', () => {
    const diaria = { tipoHorario: 'diaria', ventanaEsperadaMin: 1440 } as const
    expect(validarHorarioTarea(diaria, '03:30')).toEqual({ horario: { hora: '03:30' } })
    expect(validarHorarioTarea(diaria, '24:00')).toHaveProperty('error')
    expect(validarHorarioTarea(diaria, '7:5')).toHaveProperty('error')
    const periodica = { tipoHorario: 'intervalo', ventanaEsperadaMin: 10 } as const
    expect(validarHorarioTarea(periodica, '5')).toEqual({ horario: { intervaloSegundos: 300 } })
    expect(validarHorarioTarea(periodica, '11')).toHaveProperty('error')
    expect(validarHorarioTarea(periodica, '0')).toHaveProperty('error')
    expect(validarHorarioTarea(periodica, 'abc')).toHaveProperty('error')
  })

  it('solo ADMIN edita y solo si la tarea es planificable', () => {
    expect(puedeEditarHorarioTarea(['ADMIN'], { tipoHorario: 'diaria' })).toBe(true)
    expect(puedeEditarHorarioTarea(['ADMIN'], { tipoHorario: null })).toBe(false)
    expect(puedeEditarHorarioTarea(['AUDITOR'], { tipoHorario: 'diaria' })).toBe(false)
  })

  it('envía el horario con motivo y confirmación en el body', async () => {
    const spy = vi.spyOn(apiClient, 'patch').mockResolvedValueOnce({
      data: { codigo: 'TAR_VENCER', programacion: 'diaria a las 03:30 (Ecuador)', hora: '03:30', intervaloSegundos: null, critica: false },
    })
    const r = await cambiarHorarioTarea('TAR_VENCER', { hora: '03:30' }, 'Fuera del horario pico', false)
    expect(spy).toHaveBeenCalledWith('/api/v1/sistema/tareas/TAR_VENCER/horario', {
      hora: '03:30', motivo: 'Fuera del horario pico', confirmarCritica: false,
    })
    expect(r.hora).toBe('03:30')
  })
})
