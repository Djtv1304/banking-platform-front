/**
 * Acciones que la UI muestra u oculta (consultar productos y escrituras). Mismo criterio que el backend
 * (core/security/permisos.py): solo productos (prd-) y contabilidad (con-) tienen un permiso
 * general de WorkOS (llega en /auth/me como `permisos`); el resto depende del rol
 * (require_roles). Un permiso nuevo se acuerda antes de crearlo en WorkOS.
 */
type Regla =
  | { readonly permiso: string }
  | { readonly roles: readonly string[] }
  /** Basta uno de estos permisos de WorkOS (consultas que el backend abre a varias capacidades) */
  | { readonly algunPermiso: readonly string[] }

const ESCRITURAS = {
  organizacionEditar: { roles: ['ADMIN'] },
  organizacionExportar: { permiso: 'org-exportar' },
  agenciasEditar: { roles: ['ADMIN'] },
  usuariosEditar: { roles: ['ADMIN'] },
  productosConsultar: { permiso: 'prd-consultar' },
  productosEditar: { permiso: 'prd-editar' },
  productosEstado: { permiso: 'prd-estado' },
  productosExportar: { permiso: 'prd-exportar' },
  catalogosEditar: { roles: ['ADMIN'] },
  clientesEditar: { roles: ['ASESOR', 'ADMIN'] },
  clientesEstado: { roles: ['ASESOR', 'SUPERVISOR', 'ADMIN'] },
  clientesRiesgo: { roles: ['ASESOR', 'SUPERVISOR', 'ADMIN'] },
  clientesArchivosConsultar: { permiso: 'cli-archivo-ver' },
  clientesArchivosGestionar: { permiso: 'cli-archivo' },
  cuentasAbrir: { roles: ['ASESOR', 'ADMIN'] },
  cuentasEstado: { roles: ['ASESOR', 'SUPERVISOR', 'ADMIN'] },
  cuentasCupos: { roles: ['ASESOR', 'SUPERVISOR', 'ADMIN'] },
  creditosCobrar: { permiso: 'cre-pago' },
  creditosRefinanciar: { permiso: 'cre-refinanciar' },
  creditosDesembolsar: { permiso: 'cre-desembolsar' },
  creditosValidarEvidencia: { permiso: 'cre-documento:validar' },
  tarjetasEmitir: { roles: ['ASESOR', 'ADMIN'] },
  tarjetasEstado: { roles: ['ASESOR', 'SUPERVISOR', 'ADMIN'] },
  // Plan de cuentas: crear, editar y eliminar (CONTADOR, ADMIN y SUPERVISOR)
  contabilidadEditar: { roles: ['CONTADOR', 'ADMIN', 'SUPERVISOR'] },
  plantillasEditar: { permiso: 'con-plantilla-editar' },
  cuentasProductoEditar: { permiso: 'con-cuenta-editar' },
  cajaOperar: { roles: ['CAJERO'] },
  cajaAutorizar: { roles: ['SUPERVISOR'] },
  bovedaOperar: { roles: ['SUPERVISOR', 'ADMIN'] },
  bovedaArqueo: { roles: ['SUPERVISOR', 'AUDITOR', 'ADMIN'] },
  // E7-14 y E7-15: capacidades de WorkOS que exige el backend (interbancarias/ordenes.py, lotes.py y recepcion.py).
  // Sin concesión por defecto en ningún rol: las asigna Seguridad en WorkOS.
  interbancariasCrear: { permiso: 'tib-orden-crear' },
  interbancariasAprobarMonetaria: { permiso: 'tib-monetaria:aprobar' },
  interbancariasAprobarOrden: { permiso: 'tib-orden:aprobar' },
  interbancariasOperarLote: { permiso: 'tib-lote-operar' },
  interbancariasEnviadasConsultar: { algunPermiso: ['tib-orden-crear', 'tib-monetaria:aprobar', 'tib-orden:aprobar', 'tib-lote-operar'] },
  interbancariasRecibidasPreparar: { permiso: 'tib-recibidas-preparar' },
  interbancariasRecibidasAprobar: { permiso: 'tib-recibidas:aprobar' },
  // ATM: capacidades de WorkOS atm-* (ADMIN las tres; SUPERVISOR consultar y operar; CONTADOR y AUDITOR consultar)
  atmConsultar: { permiso: 'atm-consultar' },
  atmOperar: { permiso: 'atm-operar' },
  atmAdministrar: { permiso: 'atm-administrar' },
  // Simulador de ATM: personal que opera o administra terminales (SUPERVISOR y ADMIN)
  atmSimular: { algunPermiso: ['atm-operar', 'atm-administrar'] },
  interbancariasRecibidasConsultar: { algunPermiso: ['tib-recibidas-preparar', 'tib-recibidas:aprobar'] },
} as const satisfies Record<string, Regla>

export type Permiso = keyof typeof ESCRITURAS

/** Nombres de las escrituras, para `hasPermission(acciones, PERMISOS.clientesEditar)`. */
export const PERMISOS = Object.fromEntries(Object.keys(ESCRITURAS).map((k) => [k, k])) as {
  readonly [K in Permiso]: K
}

/** Escrituras que permiten estos roles y permisos de WorkOS (los de /auth/me). */
const FUNCIONES_ACCION: Partial<Record<Permiso, string>> = {
  organizacionEditar: 'entidad.editar', agenciasEditar: 'agencias.editar', usuariosEditar: 'usuarios.administrar',
  productosConsultar: 'productos.consultar', productosEditar: 'productos.editar', productosExportar: 'productos.exportar',
  catalogosEditar: 'catalogos.editar', clientesEditar: 'clientes.editar', clientesEstado: 'clientes.cambiarEstado',
  clientesRiesgo: 'clientes.riesgo.evaluar', cuentasAbrir: 'cuentas.abrir', cuentasEstado: 'cuentas.cambiarEstado',
  clientesArchivosConsultar: 'clientes.archivos.consultar', clientesArchivosGestionar: 'clientes.archivos.gestionar',
  cuentasCupos: 'cuentas.cupos.modificar', tarjetasEmitir: 'tarjetas.emitir', tarjetasEstado: 'tarjetas.cambiarEstado',
  contabilidadEditar: 'contabilidad.cuentas.editar',
  plantillasEditar: 'contabilidad.plantillas.editar',
  cuentasProductoEditar: 'contabilidad.cuentasProducto.editar',
}

export function accionesPermitidas(roles: readonly string[], permisos: readonly string[], funciones?: readonly string[]): Permiso[] {
  const conRol = new Set(roles.map((rol) => rol.trim().toUpperCase()))
  return (Object.entries(ESCRITURAS) as [Permiso, Regla][])
    .filter(([accion, regla]) => {
      const funcion = FUNCIONES_ACCION[accion]
      if (funciones && funcion) return funciones.includes(funcion)
      if ('permiso' in regla) return permisos.includes(regla.permiso)
      if ('algunPermiso' in regla) return regla.algunPermiso.some((permiso) => permisos.includes(permiso))
      return regla.roles.some((rol) => conRol.has(rol))
    })
    .map(([accion]) => accion)
}

/** Solo decide qué se MUESTRA: el backend vuelve a validar cada escritura. */
export function hasPermission(acciones: readonly string[], permiso: Permiso) {
  return acciones.includes(permiso)
}
