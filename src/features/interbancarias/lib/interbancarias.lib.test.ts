import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// El barril de auth trae componentes que leen el tema de `window` al cargarse
vi.mock('@/shared/theme', () => ({ useThemeStore: () => ({}) }))

import { ApiError } from '@/shared/api'
import { calcularAcceso } from '@/features/interbancarias/lib/acceso'
import { useAuthStore } from '@/features/auth'
import { claveParaOperacion, esIncierta, hayClavePendiente, serializarEstable, sha256Hex } from '@/features/interbancarias/lib/idempotencia'
import { corteConZona, formatearMonto, mensajeError, montoParaApi, ordenEnCurso, revisarCsv } from '@/features/interbancarias/lib/presentacion'
import { accionesPermitidas } from '@/shared/lib/permisos'

const csv = (texto: string) => new TextEncoder().encode(texto)
const CABECERA = 'cuenta_destino,monto,ordenante,referencia\n'

const sesion = (idUsuario: string, idOrganizacion: string | null = 'org_1') =>
  useAuthStore.getState().setSession({ idUsuario, nombre: 'QA', email: 'qa@example.invalid', idOrganizacion, roles: ['CAJERO'], permisos: [], idAgencia: '001' })

describe('idempotencia', () => {
  beforeEach(() => sesion('user_a'))
  afterEach(() => vi.useRealTimers())

  it('reutiliza la clave tras una respuesta incierta y la libera con una definitiva', () => {
    const primera = claveParaOperacion('001', 'orden', 'h1')
    expect(primera.clave).toMatch(/^[a-zA-Z0-9_.:-]{1,80}$/)
    primera.cerrar(new ApiError('Sin conexión', null, 'network_error'))
    const reintento = claveParaOperacion('001', 'orden', 'h1')
    expect(reintento.clave).toBe(primera.clave)
    reintento.cerrar()
    expect(claveParaOperacion('001', 'orden', 'h1').clave).not.toBe(primera.clave)
  })

  it('otra agencia, otro contenido, otro usuario u otra organización no comparten clave', () => {
    const a = claveParaOperacion('001', 'orden', 'h2').clave
    expect(claveParaOperacion('002', 'orden', 'h2').clave).not.toBe(a)
    expect(claveParaOperacion('001', 'orden', 'h3').clave).not.toBe(a)
    sesion('user_b')
    expect(claveParaOperacion('001', 'orden', 'h2').clave).not.toBe(a)
    sesion('user_a', 'org_2')
    expect(claveParaOperacion('001', 'orden', 'h2').clave).not.toBe(a)
  })

  it('cerrar la sesión o cambiar de usuario borra las claves pendientes', () => {
    claveParaOperacion('001', 'resultado:15', 'h4').cerrar(new ApiError('x', 503, 'http_503'))
    expect(hayClavePendiente('001', 'resultado:15')).toBe(true)
    useAuthStore.getState().clearSession()
    sesion('user_a')
    expect(hayClavePendiente('001', 'resultado:15')).toBe(false)
    claveParaOperacion('001', 'resultado:15', 'h4').cerrar(new ApiError('x', 503, 'http_503'))
    sesion('user_b')
    sesion('user_a')
    expect(hayClavePendiente('001', 'resultado:15')).toBe(false)
  })

  it('sin sesión no se emiten claves', () => {
    useAuthStore.getState().clearSession()
    expect(() => claveParaOperacion('001', 'orden', 'h5')).toThrow(/sesión/)
    expect(hayClavePendiente('001', 'orden')).toBe(false)
  })

  it('las claves caducan a las 12 horas', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-14T08:00:00Z'))
    const a = claveParaOperacion('001', 'orden', 'h6')
    a.cerrar(new ApiError('x', null, 'network_error'))
    vi.setSystemTime(new Date('2026-12-14T20:00:01Z'))
    expect(claveParaOperacion('001', 'orden', 'h6').clave).not.toBe(a.clave)
  })

  it('clasifica las respuestas inciertas', () => {
    expect(esIncierta(new ApiError('x', 503, 'http_503'))).toBe(true)
    expect(esIncierta(new ApiError('x', 409, 'RECEPCION_OCUPADA'))).toBe(true)
    expect(esIncierta(new ApiError('x', 503, 'CONFIGURACION_INTERBANCARIA_INCOMPLETA'))).toBe(false)
    expect(esIncierta(new ApiError('x', 409, 'CARGA_DUPLICADA'))).toBe(false)
    expect(esIncierta(new ApiError('x', 404, 'FUNCION_NO_DISPONIBLE'))).toBe(false)
  })

  it('la huella no depende del orden de las claves', async () => {
    expect(serializarEstable({ b: 1, a: { d: 2, c: 3 } })).toBe(serializarEstable({ a: { c: 3, d: 2 }, b: 1 }))
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
})

describe('presentación', () => {
  it('formatea y convierte montos sin coma flotante', () => {
    expect(formatearMonto('1234567.5')).toBe('$1.234.567,50')
    expect(formatearMonto('9999999999999999.99')).toBe('$9.999.999.999.999.999,99')
    expect(montoParaApi('1.234,56')).toBe('1234.56')
    expect(montoParaApi('0')).toBeNull()
    expect(montoParaApi('12,345')).toBeNull()
  })

  it('el corte lleva la zona de Ecuador', () => {
    expect(corteConZona('2026-12-14', '15:30')).toBe('2026-12-14T15:30:00-05:00')
    expect(corteConZona('2026-13-40', '15:30')).toBeNull()
  })

  it('sigue la orden mientras haya un proceso pendiente', () => {
    expect(ordenEnCurso({ estado: 'Enviada', estadoResultado: 'Pendiente' })).toBe(true)
    expect(ordenEnCurso({ estado: 'Confirmada', estadoResultado: 'Hecho' })).toBe(false)
  })

  it('explica la bandera apagada y la configuración incompleta', () => {
    expect(mensajeError(new ApiError('La funcion no esta disponible.', 404, 'FUNCION_NO_DISPONIBLE'))).toMatch(/no está habilitada/)
    expect(mensajeError(new ApiError('x', 503, 'CONFIGURACION_INTERBANCARIA_INCOMPLETA'))).toMatch(/configuración/)
    expect(mensajeError(new ApiError('Revise el formato del registro 7.', 422, 'ARCHIVO_RECIBIDO_INVALIDO'))).toBe('Revise el formato del registro 7.')
  })
})

describe('revisión del CSV', () => {
  it('acepta un archivo válido con BOM, comillas y total exacto', () => {
    const r = revisarCsv('r.csv', csv(`\uFEFF${CABECERA}1234567890,10.10,"Pérez, Ana",REF-1\r\n0987654321,0.20,Banco Uno,REF-2\n`))
    expect(r).toEqual({ lineas: 2, errores: [], total: '10.30' })
  })

  it('no impone el piloto de 100 líneas: el límite efectivo lo aplica el servidor', () => {
    const filas = Array.from({ length: 150 }, (_, i) => `12345${String(i).padStart(5, '0')},1.00,Ordenante,R${i}`).join('\n')
    expect(revisarCsv('r.csv', csv(CABECERA + filas))).toMatchObject({ lineas: 150, errores: [], total: '150.00' })
  })

  it('rechaza cabecera, extensión, montos y referencias fuera de contrato', () => {
    expect(revisarCsv('r.txt', csv(CABECERA)).errores[0]).toMatch(/\.csv/)
    expect(revisarCsv('r.csv', csv('cuenta,monto\n1,1')).errores[0]).toMatch(/primera fila/)
    expect(revisarCsv('r.csv', csv(`${CABECERA}12345,1.5,A,R1\n`)).errores[0]).toMatch(/Registro 1: monto/)
    expect(revisarCsv('r.csv', csv(`${CABECERA}12345,01.50,A,R1\n`)).errores[0]).toMatch(/monto/)
    expect(revisarCsv('r.csv', csv(`${CABECERA}12345,1.50,A,R 1\n`)).errores[0]).toMatch(/referencia/)
    expect(revisarCsv('r.csv', csv(CABECERA)).errores).toContain('El archivo no tiene registros.')
    expect(revisarCsv('r.csv', new Uint8Array(1_048_577)).errores[0]).toMatch(/máximo técnico/)
    expect(revisarCsv('r.csv', new Uint8Array([0xff, 0xfe])).errores[0]).toMatch(/UTF-8/)
  })
})

describe('acceso', () => {
  const acceso = (roles: string[], permisos: string[]) => calcularAcceso(accionesPermitidas(roles, permisos), roles)

  it('sin permisos tib- no se ve nada, aunque el rol sea ADMIN', () => {
    expect(Object.values(acceso(['ADMIN'], [])).some(Boolean)).toBe(false)
  })

  it('crear exige el permiso y un rol ASESOR o CAJERO', () => {
    expect(acceso(['CAJERO'], ['tib-orden-crear'])).toMatchObject({ consultarEnviadas: true, crearOrden: true, operarLote: false })
    expect(acceso(['SUPERVISOR'], ['tib-orden-crear']).crearOrden).toBe(false)
  })

  it('aprobar no da creación ni operación de lotes', () => {
    expect(acceso(['SUPERVISOR'], ['tib-monetaria:aprobar', 'tib-orden:aprobar'])).toMatchObject({ consultarEnviadas: true, crearOrden: false, operarLote: false })
  })

  it('preparar recibidas exige CONTADOR o SUPERVISOR; aprobar solo consulta', () => {
    expect(acceso(['CONTADOR'], ['tib-recibidas-preparar'])).toMatchObject({ consultarRecibidas: true, prepararRecibidas: true })
    expect(acceso(['CAJERO'], ['tib-recibidas-preparar']).prepararRecibidas).toBe(false)
    expect(acceso(['SUPERVISOR'], ['tib-recibidas:aprobar'])).toMatchObject({ consultarRecibidas: true, prepararRecibidas: false })
  })
})
