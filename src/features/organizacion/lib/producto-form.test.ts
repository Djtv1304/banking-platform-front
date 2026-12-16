import { describe, expect, it } from 'vitest'

import { ApiError } from '@/shared/api'
import type { GrupoProducto, ProductoAdmin } from '@/features/organizacion/api/productos.contract'
import {
  CATALOGOS_POR_NATURALEZA,
  condicionesDe,
  filtrarProductos,
  mensajeErrorProducto,
  payloadCrear,
  payloadEdicion,
  productoFormSchema,
  rutaGrupo,
  segmentosAgrupados,
  subProductoFormSchema,
  subproductosDelGrupo,
  VALORES_NUEVO,
} from '@/features/organizacion/lib/producto-form'

const grupo = (idGrupoProducto: number, naturaleza: GrupoProducto['naturaleza']) => ({ idGrupoProducto, naturaleza })
const CUENTAS = grupo(1, 'Cuenta')
const TARJETAS = grupo(2, 'Tarjeta')
const CREDITOS = grupo(3, 'Credito')
const INVERSIONES = grupo(4, 'Inversion')

const cuenta = { ...VALORES_NUEVO, codigoProducto: 'aho', nombreProducto: 'Ahorros', tipoCuenta: 'Ahorro', montoAperturaMinimo: '10.50' }

describe('formulario de subproducto (Ahorros, Débito, Hipotecarios…)', () => {
  it('Cuenta: arma solo los campos de cuenta, con el grupo y el código en mayúsculas', () => {
    const datos = productoFormSchema('Cuenta').parse({ ...cuenta, idRed: '2' })
    expect(payloadCrear(datos, CUENTAS)).toEqual({
      idGrupoProducto: 1,
      codigoProducto: 'AHO',
      nombreProducto: 'Ahorros',
      tipoProducto: 'Cuenta',
      tipoCuenta: 'Ahorro',
      montoAperturaMinimo: 10.5,
      permiteOperacionesPresenciales: true,
    })
  })

  it('exige lo propio de cada naturaleza', () => {
    expect(productoFormSchema('Cuenta').safeParse({ ...cuenta, tipoCuenta: '' }).success).toBe(false)
    expect(productoFormSchema('Credito').safeParse(cuenta).success).toBe(false)
    expect(productoFormSchema('Tarjeta').safeParse({ ...cuenta, idRed: '2' }).success).toBe(false)
    const tarjeta = productoFormSchema('Tarjeta').parse({ ...cuenta, idRed: '2', tipoTarjeta: 'Debito' })
    expect(payloadCrear(tarjeta, TARJETAS)).toMatchObject({ tipoProducto: 'Tarjeta', idRed: 2, tipoTarjeta: 'Debito' })
    expect(payloadCrear(tarjeta, TARJETAS)).not.toHaveProperty('tipoCuenta')
    const credito = productoFormSchema('Credito').parse({ ...cuenta, segmentoCredito: 'IN' })
    expect(payloadCrear(credito, CREDITOS)).toMatchObject({ idGrupoProducto: 3, segmentoCredito: 'IN' })
    const inversion = productoFormSchema('Inversion').parse({ ...cuenta, codigoProducto: 'ipf' })
    expect(payloadCrear(inversion, INVERSIONES)).toEqual({
      idGrupoProducto: 4,
      codigoProducto: 'IPF',
      nombreProducto: 'Ahorros',
      tipoProducto: 'Inversion',
      permiteOperacionesPresenciales: true,
    })
  })

  it('conserva el tipo de cuenta de certificados en el alta de APO001', () => {
    const datos = productoFormSchema('Cuenta').parse({
      ...cuenta, codigoProducto: 'apo001', nombreProducto: 'Certificado de aportación', tipoCuenta: 'CERTIFICADO_APORTACION',
    })
    const solicitud = payloadCrear(datos, CUENTAS, 37)
    expect(solicitud).toMatchObject({
      idGrupoProducto: 1, codigoProducto: 'APO001', tipoProducto: 'Cuenta', idTipoProducto: 37,
    })
    expect(solicitud).not.toHaveProperty('tipoCuenta')
  })

  it('el código admite guiones', () => {
    expect(productoFormSchema('Cuenta').parse({ ...cuenta, codigoProducto: 'cta-aho' }).codigoProducto).toBe('CTA-AHO')
  })

  it('rechaza códigos y montos inválidos', () => {
    expect(productoFormSchema('Cuenta').safeParse({ ...cuenta, codigoProducto: 'A$' }).success).toBe(false)
    expect(productoFormSchema('Cuenta').safeParse({ ...cuenta, montoAperturaMinimo: '1,5' }).success).toBe(false)
  })

  it('la edición envía solo lo que cambió, null al vaciar la descripción y el segmento en crédito', () => {
    const inicial = { ...cuenta, codigoProducto: 'AHO', descripcion: 'Antes', montoAperturaMinimo: '10.5' }
    const datos = productoFormSchema('Cuenta').parse({ ...inicial, descripcion: '' })
    expect(payloadEdicion(inicial, datos, 'Cuenta')).toEqual({ descripcion: null })
    expect(payloadEdicion(inicial, productoFormSchema('Cuenta').parse(inicial), 'Cuenta')).toEqual({})
    const credito = { ...VALORES_NUEVO, codigoProducto: 'CHI', nombreProducto: 'Hipotecarios', segmentoCredito: 'IN' }
    const cambio = productoFormSchema('Credito').parse({ ...credito, segmentoCredito: 'VI' })
    expect(payloadEdicion(credito, cambio, 'Credito')).toEqual({ segmentoCredito: 'VI' })
  })
})

describe('formulario de modelo comercial', () => {
  it('el prefijo TDB/TCR solo se exige en tarjetas sin tipo propio', () => {
    expect(subProductoFormSchema('Tarjeta', true).safeParse({ codigoSubProducto: 'xyz-mc', nombreSubProducto: 'Sin prefijo' }).success).toBe(false)
    expect(subProductoFormSchema('Tarjeta').parse({ codigoSubProducto: 'tvdb', nombreSubProducto: 'Visa Basic', idBin: 3 })).toMatchObject({ codigoSubProducto: 'TVDB', idBin: 3 })
  })

  it('en cuentas acepta cualquier código válido', () => {
    expect(subProductoFormSchema('Cuenta').safeParse({ codigoSubProducto: 'CDA', nombreSubProducto: 'Cuenta Digital' }).success).toBe(true)
  })

  it('rechaza máxima menor que mínima y permite edades de menores', () => {
    const schema = subProductoFormSchema('Cuenta')
    const sub = { codigoSubProducto: 'AHO-MN', nombreSubProducto: 'Ahorro menores' }
    expect(schema.safeParse({ ...sub, edadMinima: 18, edadMaxima: 17 }).success).toBe(false)
    expect(schema.parse({ ...sub, edadMinima: 0, edadMaxima: 17, tipoClientePermitido: 'Natural', requiereTutor: true, maximoPorCliente: 1 })).toMatchObject({ edadMinima: 0, edadMaxima: 17, requiereTutor: true, maximoPorCliente: 1 })
    expect(schema.safeParse({ ...sub, maximoPorCliente: 0 }).success).toBe(false)
  })
})

it('traduce los errores del backend', () => {
  expect(mensajeErrorProducto(new ApiError('x', 409, 'PRODUCTO_SIN_SUBPRODUCTOS'))).toContain('al menos un subproducto')
  expect(mensajeErrorProducto(new ApiError('x', 403, 'SIN_PERMISO'))).toContain('permiso')
  expect(mensajeErrorProducto(new ApiError('x', 422, 'COMISION_NO_APLICA_CREDITO'))).toContain('solo recargos')
})

const producto = (id: number, codigo: string, nombre: string, extra: Partial<ProductoAdmin> = {}): ProductoAdmin => ({
  idProducto: id,
  codigoProducto: codigo,
  nombreProducto: nombre,
  tipoProducto: 'Credito',
  permiteOperacionesPresenciales: true,
  estado: 'I',
  estadoCatalogo: 'Borrador',
  subproductos: [{ idSubProducto: id, idProducto: id, codigoSubProducto: `${codigo}-1`, nombreSubProducto: `Modelo ${nombre}`, estado: 'I', estadoCatalogo: 'Borrador', fechaRegistro: '' }],
  ...extra,
})

it('el buscador ignora tildes y mayúsculas y busca también en modelos comerciales', () => {
  const productos = [producto(1, 'CCO', 'Crédito de consumo'), producto(2, 'CHI', 'Hipotecarios')]
  expect(filtrarProductos(productos, 'CREDITO DE').map((x) => x.codigoProducto)).toEqual(['CCO'])
  expect(filtrarProductos(productos, 'modelo hipo').map((x) => x.codigoProducto)).toEqual(['CHI'])
  expect(filtrarProductos(productos, '  ')).toHaveLength(2)
})

it('agrupa los segmentos de crédito en el orden del catálogo', () => {
  const grupos = segmentosAgrupados([
    { codigo: 'CO', nombre: 'Consumo', grupo: 'CONSUMO', orden: 40 },
    { codigo: 'EP', nombre: 'Productivo empresarial', grupo: 'PRODUCTIVO', orden: 20 },
    { codigo: 'CP', nombre: 'Productivo corporativo', grupo: 'PRODUCTIVO', orden: 10 },
  ])
  expect(grupos.map((g) => g.etiqueta)).toEqual(['Productivo', 'Consumo'])
  expect(grupos[0].segmentos.map((s) => s.codigo)).toEqual(['CP', 'EP'])
})

describe('pestañas por grupo', () => {
  it('separa certificados incluso sin grupo histórico', () => {
    const apo = { ...grupo(7, 'Cuenta'), codigo: 'APO' }
    const productos = [
      producto(1, 'APO001', 'Certificado', { tipoProducto: 'Cuenta', idGrupoProducto: 7 }),
      producto(2, 'ANT', 'Anterior', { tipoProducto: 'Cuenta', codigoTipoProducto: 'CERTIFICADO_APORTACION' }),
      producto(3, 'AHO', 'Ahorros', { tipoProducto: 'Cuenta' }),
    ]
    expect(subproductosDelGrupo(productos, apo)).toEqual(productos.slice(0, 2))
    expect(subproductosDelGrupo(productos, CUENTAS)).toEqual([productos[2]])
  })

  it('cada pestaña lista los subproductos de su grupo (o, sin grupo, de su naturaleza)', () => {
    const productos = [
      producto(1, 'CHI', 'Hipotecarios', { idGrupoProducto: 3 }),
      producto(2, 'AHO', 'Ahorros', { tipoProducto: 'Cuenta', idGrupoProducto: 1 }),
      producto(3, 'CRE001', 'Consumo anterior'),
    ]
    expect(subproductosDelGrupo(productos, CREDITOS).map((p) => p.codigoProducto)).toEqual(['CHI', 'CRE001'])
    expect(subproductosDelGrupo(productos, CUENTAS).map((p) => p.codigoProducto)).toEqual(['AHO'])
    expect(subproductosDelGrupo(productos, CREDITOS, 'Activo')).toEqual([])
  })

  it('los catálogos de crédito no ofrecen comisiones, solo recargos', () => {
    expect(CATALOGOS_POR_NATURALEZA.Credito).toContain('recargos')
    expect(CATALOGOS_POR_NATURALEZA.Credito).not.toContain('comisiones')
    expect(CATALOGOS_POR_NATURALEZA.Tarjeta).toEqual(expect.arrayContaining(['comisiones', 'redes', 'bines']))
  })

  it('arma la ruta de la pestaña y describe cada subproducto', () => {
    expect(rutaGrupo('CRE')).toBe('/productos?grupo=CRE')
    expect(rutaGrupo(null)).toBe('/productos')
    expect(condicionesDe(producto(1, 'CHI', 'Hipotecarios', { segmentoCredito: 'IN', nombreSegmento: 'Inmobiliario' }))).toBe('Crédito · IN – Inmobiliario')
    expect(condicionesDe(producto(2, 'TDB', 'Débito', { tipoProducto: 'Tarjeta', tipoTarjeta: 'Debito', nombreRed: 'Visa' }))).toBe('Tarjeta de débito Visa')
    expect(condicionesDe(producto(3, 'IPF', 'Plazo Fijo', { tipoProducto: 'Inversion' }))).toBe('Depósito a plazo')
  })
})
