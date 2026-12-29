import { describe, expect, it } from 'vitest'

import { ApiError } from '@/shared/api'
import { agenciaSchema } from '@/features/catalogos/api/catalogos.contract'
import { actividadOficinaSchema, type ActividadOficina, type SituacionCierre } from '@/features/organizacion/api/agencias.contract'
import { filasDelTipo, normalizarFilas, TRANSACCIONES_MATRIZ } from '@/features/organizacion/lib/actividades'
import {
  agenciaFormSchema, cambioEstadoAgenciaFormSchema, mensajeOficina, payloadCrear, problemaOficinaActiva, VALORES_NUEVA,
} from '@/features/organizacion/lib/agencia-form'
import { bloqueosPrevios, cierreSchema, faltaReasignar, payloadCierre, restarDias } from '@/features/organizacion/lib/cierre'
import { segmentoVigente } from '@/features/organizacion/hooks/useSegmentos'
import { cambiosEntidad, datosCrearEntidad, valoresEntidad, valoresEntidadInicial } from '@/features/organizacion/lib/entidad-form'
import type { Entidad } from '@/features/organizacion/api/entidad'

describe('PAR-005 · oficinas', () => {
  it('crea «Agencia Norte» como ventanilla con sus datos de control', () => {
    const datos = agenciaFormSchema.parse({ ...VALORES_NUEVA, codigo: 'agencia-norte', tipoAgencia: 'Ventanilla', idCiudad: '17', codigoSeps: 'seps-7', responsable: 'Ana Paz' })
    expect(payloadCrear(datos)).toEqual({ codigo: 'AGENCIA-NORTE', tipoAgencia: 'Ventanilla', idCiudad: 17, codigoSeps: 'SEPS-7', responsable: 'Ana Paz' })
  })

  it('el catálogo común admite los tipos nuevos', () => {
    for (const tipoAgencia of ['Agencia', 'Ventanilla', 'Movil', 'CNB']) {
      expect(agenciaSchema.shape.tipoAgencia.safeParse(tipoAgencia).success).toBe(true)
    }
  })

  it('en una oficina activa el tipo cambia solo y con motivo, y no se borran sus autorizaciones', () => {
    expect(problemaOficinaActiva({ tipoAgencia: 'CNB' }, 'Nuevo local')).toBeNull()
    expect(problemaOficinaActiva({ tipoAgencia: 'CNB' }, undefined)).toContain('motivo')
    expect(problemaOficinaActiva({ tipoAgencia: 'CNB', codigo: 'X' }, 'm')).toContain('por separado')
    expect(problemaOficinaActiva({ permisoFuncionamiento: null }, undefined)).toContain('permiso')
  })

  it('suspender exige el aviso con 5 días, salvo disposición del control', () => {
    const esquema = cambioEstadoAgenciaFormSchema('desactivar', '2026-12-29')
    const base = { motivo: 'Obras', confirmacion: '', fechaAviso: '', dispuestoPorControl: false }
    expect(esquema.safeParse(base).success).toBe(false)
    expect(esquema.safeParse({ ...base, fechaAviso: '2026-12-25' }).success).toBe(false)
    expect(esquema.safeParse({ ...base, fechaAviso: '2026-12-24' }).success).toBe(true)
    expect(esquema.safeParse({ ...base, dispuestoPorControl: true }).success).toBe(true)
    expect(mensajeOficina(new ApiError('x', 422, 'AVISO_SUSPENSION_REQUERIDO'))).toContain('5 días')
  })
})

describe('PAR-005 · cierre', () => {
  const situacion: SituacionCierre = { idAgencia: '002', totalCuentas: 3, cuentas: [], totalCreditos: 1, diferenciasSaldo: [], bloqueos: ['créditos vigentes', 'bóvedas activas'] }

  it('pide reasignar antes de cerrar y distingue los pendientes que no resuelve el traspaso', () => {
    expect(faltaReasignar(situacion)).toBe(true)
    expect(faltaReasignar({ ...situacion, totalCuentas: 0, totalCreditos: 0 })).toBe(false)
    expect(bloqueosPrevios(situacion)).toEqual(['bóvedas activas'])
  })

  const cierre = { fechaCierre: '2026-12-29', resolucionCierre: 'RES-1', motivo: 'Cierre', fechaAvisoCierre: '2026-12-20', cierreDispuestoPorControl: false, fechaInformeAsambleaCierre: '' }
  const esquema = cierreSchema('2026-12-29', '2026-01-01')

  it('valida fecha y aviso como el backend', () => {
    expect(restarDias('2026-03-01', 1)).toBe('2026-02-28')
    expect(payloadCierre(esquema.parse(cierre))).toEqual({ fechaCierre: '2026-12-29', resolucionCierre: 'RES-1', motivo: 'Cierre', fechaAvisoCierre: '2026-12-20', cierreDispuestoPorControl: false })
    expect(esquema.safeParse({ ...cierre, fechaCierre: '2026-12-30' }).success).toBe(false)
    expect(esquema.safeParse({ ...cierre, fechaCierre: '2026-11-01' }).success).toBe(false)
    expect(esquema.safeParse({ ...cierre, fechaAvisoCierre: '2026-12-26' }).success).toBe(false)
    expect(esquema.safeParse({ ...cierre, fechaAvisoCierre: '', cierreDispuestoPorControl: true }).success).toBe(true)
  })
})

describe('PAR-006 · matriz por tipo', () => {
  const fila = (codigoTransaccion: string, permitida: boolean, idProducto: number | null = null) =>
    actividadOficinaSchema.parse({ tipoAgencia: 'Ventanilla', codigoTransaccion, idProducto, permitida }) as ActividadOficina

  it('sin configurar muestra todo permitido', () => {
    expect(filasDelTipo([], 'Ventanilla', ['Transferencia_SPI']).filas).toContainEqual({ codigoTransaccion: 'Transferencia_SPI', idProducto: null, permitida: true })
    const { configurado, filas } = filasDelTipo([], 'Ventanilla')
    expect(configurado).toBe(false)
    expect(filas).toHaveLength(TRANSACCIONES_MATRIZ.length)
    expect(filas.every((f) => f.permitida)).toBe(true)
  })

  it('configurada: lo que no figura está bloqueado y las reglas por producto se conservan', () => {
    const { filas } = filasDelTipo([fila('Deposito', true), fila('Retiro', false, 4), fila('Otra', true)], 'Ventanilla')
    expect(filas.find((f) => f.codigoTransaccion === 'Desembolso_Credito')?.permitida).toBe(false)
    expect(filas).toContainEqual({ codigoTransaccion: 'Retiro', idProducto: 4, permitida: false })
    expect(filas).toContainEqual({ codigoTransaccion: 'Otra', idProducto: null, permitida: true })
  })

  it('lee el detalle de la solicitud en snake_case y camelCase', () => {
    const esperado = [{ codigoTransaccion: 'Retiro', idProducto: 4, permitida: true }]
    expect(normalizarFilas([{ codigo_transaccion: 'Retiro', id_producto: 4, permitida: true }])).toEqual(esperado)
    expect(normalizarFilas([{ codigoTransaccion: 'Retiro', idProducto: 4, permitida: true }])).toEqual(esperado)
  })
})

describe('PAR-003 · ficha y segmento', () => {
  const entidad = {
    idEntidad: 1, ruc: '1790000000001', razonSocial: 'Cooperativa', nombreComercial: null, tipoOrganizacion: 'COAC', segmento: null,
    numeroResolucionSeps: null, fechaConstitucion: '2000-01-15', representanteLegal: 'Ana', identificacionRepresentante: '1710034065',
    telefono: null, email: null, sitioWeb: null, estado: 'A', fechaRegistro: '2026-11-12T12:00:00', modificadoPor: 1,
    codigosControl: { SEPS: '10' },
  } as Entidad

  it('envía solo los datos ampliados que cambiaron; vaciar la lista la borra', () => {
    const valores = valoresEntidad(entidad)
    expect(cambiosEntidad(entidad, valores)).toEqual({})
    expect(cambiosEntidad(entidad, { ...valores, codigoInterno: 'C-1', codigosControl: [] })).toEqual({ codigoInterno: 'C-1', codigosControl: null })
    expect(cambiosEntidad(entidad, { ...valores, datosAdicionales: [{ clave: 'Gremio', valor: 'UCACSUR' }] })).toEqual({ datosAdicionales: { Gremio: 'UCACSUR' } })
  })

  it('el alta no envía los campos ampliados vacíos', () => {
    const datos = datosCrearEntidad({ ...valoresEntidadInicial(), ruc: '1790016919001', razonSocial: 'C', fechaConstitucion: '2000-01-01', representanteLegal: 'Ana', identificacionRepresentante: '1710034065' })
    expect(datos).not.toHaveProperty('codigosControl')
    expect(datos).not.toHaveProperty('tipoCooperativa')
  })

  it('el segmento vigente sale del historial por fecha', () => {
    const historial = [{ anio: 2026, fechaCorte: '2025-12-31', activosCorte: '1', segmento: 3, vigenteDesde: '2026-06-01', vigenteHasta: null }]
    expect(segmentoVigente(historial, '2026-12-29')).toBe(3)
    expect(segmentoVigente(historial, '2026-05-31')).toBeUndefined()
  })
})

describe('#860 · el segmento no llega a clientes ni público', () => {
  // Quedan fuera las pantallas internas que sí lo usan: ficha, catálogo de productos, contabilidad y sus textos
  it('ningún otro fuente del front lo referencia, comprobantes incluidos', () => {
    const fuentes = import.meta.glob([
      '/src/**/*.{ts,tsx}', '!/src/**/*.test.*', '!/src/features/{organizacion,contabilidad}/**',
      '!/src/shared/i18n/**', '!/src/shared/ui/comparador-cambios.tsx',
    ], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    for (const comprobante of ['/caja/components/BotonComprobante.tsx', '/transacciones/components/DetalleTransaccionDialog.tsx', '/credito/DesembolsoCredito.tsx']) {
      expect(Object.keys(fuentes).some((ruta) => ruta.endsWith(comprobante))).toBe(true)
    }
    expect(Object.entries(fuentes).filter(([, codigo]) => /\bsegmento\b|idSegmento|segmentoEntidad/i.test(codigo)).map(([ruta]) => ruta)).toEqual([])
  })
})
