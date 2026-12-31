import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { SelectorAgencia } from '@/features/auth/components/SelectorAgencia'
import { describe, expect, it, vi } from 'vitest'
vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
import { getPestanasConfigurables, getRoleNavigation, getVisibleSections } from '@/app/navigation/navigation'
import { getAccessProfile, PERMISOS } from '@/features/auth'
import { ROLES_USUARIO } from '@/features/usuarios'

const opciones = (rol: string) => getRoleNavigation(rol).flatMap((s) => s.opciones.map((o) => o.titulo))

describe('vista de roles y menú comparten la configuración', () => {
  it('muestra Reclasificación contable después de Fecha contable y respeta el rol, permiso y agencia', () => {
    const ruta = '/contabilidad/reclasificacion'
    const opcionesCorte = (rol: string, acciones: string[], matriz: boolean) => getVisibleSections(
      getAccessProfile([rol]), [rol], acciones, undefined,
      { version: 'a'.repeat(64), habilitadas: ['/contabilidad/fecha-contable'] }, { matriz },
    ).flatMap(s => s.items.map(i => i.to))
    for (const rutas of [opcionesCorte('ADMIN', [], true), opcionesCorte('CONTADOR', [PERMISOS.corteAcceder], true)]) {
      expect(rutas).toContain(ruta)
      expect(rutas[rutas.indexOf(ruta) - 1]).toBe('/contabilidad/fecha-contable')
    }
    expect(opcionesCorte('ADMIN', [], false)).not.toContain(ruta)
    expect(opcionesCorte('CONTADOR', [PERMISOS.corteAcceder], false)).not.toContain(ruta)
    expect(opcionesCorte('CONTADOR', [], true)).not.toContain(ruta)
    expect(opcionesCorte('AUDITOR', [], true)).not.toContain(ruta)
    expect(getPestanasConfigurables().map(p => p.to)).not.toContain(ruta)
  })

  it('reserva Contabilidad y Auditoría a la agencia operativa matriz', () => {
    const roles = ['ADMIN']
    const consultar = (matriz: boolean) => getVisibleSections(getAccessProfile(roles), roles, [], undefined, undefined, { matriz }).flatMap(section => section.items.map(item => item.to))
    expect(consultar(true)).toEqual(expect.arrayContaining(['/auditoria', '/contabilidad']))
    expect(consultar(false).filter(ruta => /^\/(contabilidad|auditoria)(\/|$)/.test(ruta))).toEqual([])
    expect(consultar(false)).toContain('/bovedas')
  })

  it('Aprobaciones requiere capacidad efectiva y no se ofrece como seccion configurable', () => {
    const rutas = (efectiva: boolean) => getVisibleSections(getAccessProfile(['CONTADOR']), ['CONTADOR'], [], { '/aprobaciones': ['CONTADOR'] }, undefined, { aprobaciones: efectiva }).flatMap(s => s.items.map(i => i.to))
    expect(rutas(false)).not.toContain('/aprobaciones')
    expect(rutas(true)).toContain('/aprobaciones')
    expect(getPestanasConfigurables().map(p => p.to)).not.toContain('/aprobaciones')
  })
  it.each(ROLES_USUARIO)('%s muestra exactamente las opciones del menú, sin mantener otra matriz', (rol) => {
    const menu = getVisibleSections(getAccessProfile([rol]), [rol], []).flatMap((s) => s.items.map((i) => i.label))
    expect(opciones(rol)).toEqual(menu)
  })
  it('solo ADMIN ve Usuarios y Roles y accesos', () => {
    expect(opciones('ADMIN')).toEqual(expect.arrayContaining(['Usuarios del sistema', 'Roles y accesos']))
    for (const rol of ROLES_USUARIO.filter((r) => r !== 'ADMIN')) {
      expect(opciones(rol)).not.toContain('Usuarios del sistema')
      expect(opciones(rol)).not.toContain('Roles y accesos')
    }
  })
  it('conserva contabilidad y no presenta roles desconocidos como roles del sistema', () => {
    // ATM depende del permiso atm-consultar de WorkOS: la vista por rol (sin permisos) no lo lista
    expect(opciones('CONTADOR')).toEqual(expect.arrayContaining(['Plan de cuentas', 'Asientos contables', 'Fecha contable']))
    expect(opciones('NO_EXISTE')).toEqual([])
  })
})


it('consultar cuentas conserva los roles del backend y no aparece para contador', () => {
  expect(opciones('CONTADOR')).not.toContain('Consultar cuentas')
  for (const rol of ['ADMIN', 'SUPERVISOR', 'ASESOR', 'CAJERO']) {
    expect(opciones(rol)).toContain('Consultar cuentas')
  }
})


describe('contratos de consulta por rol', () => {
  it('auditor recibe los directorios y las consultas de E1-14 sin abrir administración de usuarios', () => {
    const operativas = ['Jornadas de caja', 'Fin de día', 'Consultar transacciones', 'Bóvedas', 'Plan de cuentas', 'Cuentas por producto', 'Asientos contables', 'Libro mayor', 'Balance de comprobación', 'Tipos y conceptos', 'Plantillas contables', 'Fecha contable']
    expect(opciones('CONTADOR')).toEqual(['Inicio', 'Alertas de gestión', 'Seguimiento de créditos', ...operativas, 'Absorción de entidades', 'Reportes'])
    expect(opciones('AUDITOR')).toEqual(['Inicio', 'Alertas de gestión', 'Agencias', 'Organigrama', 'Consejos y representantes', 'Seguimiento de créditos', ...operativas, 'Bitácora de auditoría', 'Integridad de la bitácora', 'Monitor de tareas', 'Historial de avisos', 'Plantillas de avisos', 'Reportes'])
  })

  it.each(['CAJERO', 'SUPERVISOR', 'CONTADOR', 'AUDITOR', 'ADMIN'])('%s ve Bóvedas', (rol) => {
    expect(opciones(rol)).toContain('Bóvedas')
  })

  it.each(['ASESOR', 'APROBADOR_CREDITO'])('%s no ve Bóvedas', (rol) => {
    expect(opciones(rol)).not.toContain('Bóvedas')
  })

  it.each(['ASESOR', 'SUPERVISOR', 'ADMIN'])('%s puede consultar tarjetas', (rol) => {
    expect(opciones(rol)).toContain('Consultar tarjetas')
  })

  it.each(['CAJERO', 'CONTADOR', 'AUDITOR', 'APROBADOR_CREDITO'])('%s no recibe consulta general de tarjetas', (rol) => {
    expect(opciones(rol)).not.toContain('Consultar tarjetas')
  })

  it.each(['ASESOR', 'ADMIN'])('%s ve Solicitar tarjeta cuando tiene el permiso de emisión', (rol) => {
    const rutasTarjetas = (permisos: Parameters<typeof getVisibleSections>[2]) =>
      getVisibleSections(getAccessProfile([rol]), [rol], permisos)
        .find((seccion) => seccion.title === 'Tarjetas')?.items.map((item) => item.to)

    expect(rutasTarjetas([])).toEqual(['/tarjetas'])
    expect(rutasTarjetas([PERMISOS.tarjetasEmitir])).toEqual(['/tarjetas', '/solicitar-tarjeta'])
  })

  it('con la autorización por función separa solicitar de consultar tarjetas', () => {
    const roles = ['ASESOR']
    const rutasTarjetas = (funciones: string[]) =>
      getVisibleSections(getAccessProfile(roles), roles, [], undefined, undefined, {}, {
        activa: true, version: '1', funciones, rutas: [],
      }).find((seccion) => seccion.title === 'Tarjetas')?.items.map((item) => item.to)

    expect(rutasTarjetas(['tarjetas.consultar'])).toEqual(['/tarjetas'])
    expect(rutasTarjetas(['tarjetas.emitir'])).toEqual(['/solicitar-tarjeta'])
  })

  it('presenta el resumen y la bandeja independiente al aprobador', () => {
    expect(opciones('APROBADOR_CREDITO')).toEqual(['Inicio', 'Alertas de gestión', 'Aprobaciones de crédito', 'Reportes'])
  })

  it('los permisos reales siguen determinando las entradas de escritura', () => {
    const secciones = getVisibleSections(getAccessProfile(['ASESOR']), ['ASESOR'], [])
    expect(secciones.flatMap((s) => s.items.map((i) => i.to))).not.toContain('/cuentas/abrir')
    const conPermiso = getVisibleSections(getAccessProfile(['ASESOR']), ['ASESOR'], ['cuentasAbrir'])
    expect(conPermiso.flatMap((s) => s.items.map((i) => i.to))).toContain('/cuentas/abrir')
  })

  it.each(['CONTADOR', 'ADMIN', 'SUPERVISOR', 'AUDITOR'])('%s ve Plantillas sin depender del permiso de edición', (rol) => {
    const etiquetas = getVisibleSections(getAccessProfile([rol]), [rol], [])
      .find(seccion => seccion.title === 'Cuentas contables')?.items.map(item => item.label) ?? []
    expect(etiquetas).toContain('Plantillas contables')
    if (etiquetas.includes('Fecha contable')) expect(etiquetas[etiquetas.indexOf('Plantillas contables') + 1]).toBe('Fecha contable')
    expect(getPestanasConfigurables().map(pestana => pestana.to)).not.toContain('/contabilidad/plantillas')
  })

  it('los roles combinados conservan las consultas autorizadas por cualquiera de ellos', () => {
    const items = getVisibleSections(getAccessProfile(['CONTADOR', 'SUPERVISOR']), ['CONTADOR', 'SUPERVISOR'], []).flatMap((s) => s.items.map((i) => i.to))
    expect(items).toContain('/contabilidad')
    expect(items).toContain('/tarjetas')
    expect(items).not.toContain('/usuarios')
  })
})


describe('matriz completa de consultas del menu por rol', () => {
  const rutas: Record<string, string[]> = {
    ADMIN: ['/', '/alertas-gestion', '/organizacion/entidad', '/organizacion/agencias', '/organizacion/organigrama', '/organizacion/consejos', '/productos', '/catalogos', '/clientes-busqueda', '/notificaciones/preferencias', '/cuentas', '/creditos/simulador', '/creditos/solicitudes', '/creditos/seguimiento', '/creditos/configuracion', '/tarjetas', '/caja/cajas-fisicas', '/caja/dotaciones', '/caja/cierres', '/caja/tipos-movimiento', '/transacciones', '/bovedas', '/atm', '/contabilidad', '/contabilidad/cuentas-producto', '/contabilidad/asientos', '/contabilidad/mayor', '/contabilidad/balance-comprobacion', '/contabilidad/tipos-conceptos', '/contabilidad/plantillas', '/contabilidad/fecha-contable', '/contabilidad/reclasificacion', '/usuarios', '/seguridad/pestanas', '/seguridad/roles', '/seguridad/certificaciones', '/auditoria', '/auditoria/integridad', '/auditoria/alertas', '/sistema/tareas', '/sistema/lotes', '/sistema/absorciones', '/notificaciones', '/notificaciones/plantillas', '/reportes'],
    ASESOR: ['/', '/alertas-gestion', '/organizacion/entidad', '/productos', '/catalogos', '/clientes-busqueda', '/notificaciones/preferencias', '/cuentas', '/creditos/simulador', '/creditos/solicitudes', '/creditos/configuracion', '/tarjetas', '/caja/tipos-movimiento', '/sistema/lotes', '/reportes'],
    CAJERO: ['/', '/alertas-gestion', '/clientes-busqueda', '/cuentas', '/creditos/cobros', '/caja/cajas-fisicas', '/caja', '/bovedas', '/reportes'],
    SUPERVISOR: ['/', '/alertas-gestion', '/organizacion/agencias', '/organizacion/organigrama', '/organizacion/consejos', '/productos', '/catalogos', '/clientes-busqueda', '/notificaciones/preferencias', '/cuentas', '/tarjetas', '/caja/cajas-fisicas', '/caja/jornadas', '/caja/dotaciones', '/caja/cierres', '/caja/fin-de-dia', '/caja/tipos-movimiento', '/transacciones', '/bovedas', '/atm', '/contabilidad', '/contabilidad/cuentas-producto', '/contabilidad/mayor', '/contabilidad/balance-comprobacion', '/contabilidad/tipos-conceptos', '/contabilidad/plantillas', '/contabilidad/fecha-contable', '/seguridad/certificaciones', '/auditoria', '/auditoria/integridad', '/notificaciones', '/notificaciones/plantillas', '/reportes'],
    APROBADOR_CREDITO: ['/', '/alertas-gestion', '/productos', '/creditos/aprobaciones', '/reportes'],
    CONTADOR: ['/', '/alertas-gestion', '/productos', '/creditos/seguimiento', '/caja/jornadas', '/caja/fin-de-dia', '/transacciones', '/bovedas', '/atm', '/contabilidad', '/contabilidad/cuentas-producto', '/contabilidad/asientos', '/contabilidad/mayor', '/contabilidad/balance-comprobacion', '/contabilidad/tipos-conceptos', '/contabilidad/plantillas', '/contabilidad/fecha-contable', '/sistema/absorciones', '/reportes'],
    AUDITOR: ['/', '/alertas-gestion', '/organizacion/agencias', '/organizacion/organigrama', '/organizacion/consejos', '/productos', '/creditos/seguimiento', '/caja/jornadas', '/caja/fin-de-dia', '/transacciones', '/bovedas', '/atm', '/contabilidad', '/contabilidad/cuentas-producto', '/contabilidad/asientos', '/contabilidad/mayor', '/contabilidad/balance-comprobacion', '/contabilidad/tipos-conceptos', '/contabilidad/plantillas', '/contabilidad/fecha-contable', '/auditoria', '/auditoria/integridad', '/sistema/tareas', '/notificaciones', '/notificaciones/plantillas', '/reportes'],
  }
  it.each(Object.entries(rutas))('%s respeta todos los contratos de consulta disponibles', (rol, esperadas) => {
    // Productos se consulta con prd-consultar, que en WorkOS tienen todos los roles menos CAJERO
    const conAtm = ['SUPERVISOR', 'CONTADOR', 'AUDITOR', 'ADMIN'].includes(rol) ? [PERMISOS.atmConsultar] : []
    const acciones = rol === 'CAJERO' ? [PERMISOS.creditosCobrar] : [PERMISOS.productosConsultar, ...conAtm]
    const actuales = getVisibleSections(getAccessProfile([rol]), [rol], acciones).flatMap((s) => s.items.map((i) => i.to))
    expect(actuales).toEqual(esperadas)
  })

  it('Alertas de gestión: cualquier usuario interno, también fuera de la matriz; nunca un cliente', () => {
    const visibles = (rol: string) => getVisibleSections(getAccessProfile([rol]), [rol], [], undefined, undefined, { matriz: false }).flatMap((s) => s.items.map((i) => i.to))
    for (const rol of ROLES_USUARIO) expect(visibles(rol), rol).toContain('/alertas-gestion')
    expect(visibles('cliente')).not.toContain('/alertas-gestion')
  })

  it('oculta el cobro a cajeros sin el permiso efectivo', () => {
    const roles = ['CAJERO']
    const rutasVisibles = getVisibleSections(getAccessProfile(roles), roles, []).flatMap(s => s.items.map(i => i.to))
    expect(rutasVisibles).not.toContain('/creditos/cobros')
  })
})


describe('presentacion del alcance de agencias', () => {
  it.each([
    ['admin sin selección', 4, true, true, true, null],
    ['admin con selección', 4, true, true, true, '002'],
    ['admin con una agencia disponible', 1, true, true, true, null],
    ['una agencia', 1, false, false, false, '001'],
    ['varias parciales', 2, false, false, true, '001'],
    ['todas asignadas', 4, false, true, true, '001'],
  ] as const)('%s', (_nombre, cantidad, global, todas, selector, idAgencia) => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })
    const agencias = Array.from({ length: Number(cantidad) }, (_, i) => ({ idAgencia: String(i + 1).padStart(3, '0'), codigo: 'Agencia ' + (i + 1), estado: 'A', principal: i === 0 }))
    client.setQueryData(['auth', 'agencias'], { idAgencia, idAgenciaPrincipal: '001', agenciasAsignadas: agencias, agenciasPermitidas: agencias, requiereSeleccionAgencia: false, alcanceGlobal: global, accesoTodasAgencias: todas })
    const html = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(SelectorAgencia)))
    expect(html.includes('<select')).toBe(selector)
    if (todas) expect(html).toContain('Acceso a todas las agencias')
    expect(html).toContain(idAgencia ? `Agencia operativa: Agencia ${Number(idAgencia)}` : 'Ninguna elegida')
    client.clear()
  })
})

describe('pestañas por rol (SEG07)', () => {
  const rutas = (rol: string, pestanas?: Record<string, readonly string[]>) =>
    getVisibleSections(getAccessProfile([rol]), [rol], [], pestanas).flatMap((s) => s.items.map((i) => i.to))

  it('la configuración reemplaza los roles por defecto de la pestaña', () => {
    expect(rutas('CAJERO')).not.toContain('/catalogos')
    expect(rutas('CAJERO', { '/catalogos': ['CAJERO'] })).toContain('/catalogos')
    expect(rutas('ASESOR', { '/catalogos': ['CAJERO'] })).not.toContain('/catalogos')
  })

  it('las pestañas de Seguridad e Inicio no se personalizan', () => {
    expect(rutas('ADMIN', { '/seguridad/roles': [], '/seguridad/pestanas': [], '/': [] })).toEqual(
      expect.arrayContaining(['/', '/seguridad/roles', '/seguridad/pestanas']),
    )
    const configurables = getPestanasConfigurables().map((p) => p.to)
    expect(configurables).not.toContain('/')
    expect(configurables).not.toContain('/seguridad/roles')
    expect(configurables).not.toContain('/seguridad/workos')
  })

  it('cada pestaña configurable trae los roles que la ven por defecto', () => {
    const catalogos = getPestanasConfigurables().find((p) => p.to === '/catalogos')
    expect(catalogos?.rolesPorDefecto).toContain('ADMIN')
    expect(catalogos?.rolesPorDefecto).not.toContain('CAJERO')
    expect(getPestanasConfigurables().find((p) => p.to === '/cuentas/abrir')?.requiereAccion).toBe(true)
    expect(getPestanasConfigurables().filter((p) => p.to === '/solicitar-tarjeta')).toEqual([{
      to: '/solicitar-tarjeta', label: 'Solicitar tarjeta', seccion: 'Tarjetas', rolesPorDefecto: ['ADMIN', 'ASESOR'], requiereAccion: true,
    }])
  })
})

it('retira los accesos interbancarios incluso si la sesión conserva permisos históricos', () => {
  const roles = ['ADMIN', 'SUPERVISOR']
  const secciones = getVisibleSections(getAccessProfile(roles), roles, ['tib-orden-crear', 'tib-recibidas:aprobar'])
  const rutas = secciones.flatMap(seccion => seccion.items.map(item => item.to))
  expect(rutas.some(ruta => ruta.startsWith('/interbancarias'))).toBe(false)
})

describe('ATM en el menú', () => {
  const atm = (roles: string[], permisos: string[]) =>
    getVisibleSections(getAccessProfile(roles), roles, permisos).flatMap((s) => s.items.map((i) => i.to)).includes('/atm')

  it('exige atm-consultar: sin él no aparece ni para ADMIN', () => {
    expect(atm(['ADMIN'], [])).toBe(false)
    expect(atm(['CAJERO'], [])).toBe(false)
  })

  it('con atm-consultar aparece', () => {
    expect(atm(['SUPERVISOR'], [PERMISOS.atmConsultar])).toBe(true)
    expect(atm(['AUDITOR'], [PERMISOS.atmConsultar])).toBe(true)
  })
})
