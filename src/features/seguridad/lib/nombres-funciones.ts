// The API supplies the Spanish label and stable authorization ID.
const englishNames: Readonly<Record<string, string>> = {
  'clientes.registrar': 'Register client',
  'clientes.archivos.alta': 'Attach documents during client registration',
  'tarjetas.aprobarSolicitud': 'Resolve card requests',
  'tarjetas.aprobarDesbloqueo': 'Authorize card unlock',
  'clientes.consultar': 'Find clients',
  'clientes.verSensible': 'View full client details (with MFA)',
  'clientes.exportar': 'Export client list',
  'clientes.editar': 'Edit client',
  'clientes.cambiarEstado': 'Change client status',
  'clientes.verHistorial': 'View client history',
  'clientes.verPerfil': 'View client profile',
  'clientes.archivos.consultar': 'View client files',
  'clientes.archivos.gestionar': 'Upload or replace client files',
  'clientes.direcciones.consultar': 'View addresses',
  'clientes.direcciones.gestionar': 'Manage addresses',
  'clientes.correos.consultar': 'View secondary email addresses',
  'clientes.correos.gestionar': 'Manage and verify email addresses',
  'clientes.riesgo.consultar': 'View risk assessments',
  'clientes.riesgo.evaluar': 'Assess client risk',
  'cuentas.abrir': 'Open account',
  'cuentas.consultar': 'Find accounts',
  'cuentas.cierre.consultar': 'View closure requirements and certificate',
  'cuentas.cierre.solicitar': 'Request account closure',
  'cuentas.verSaldo': 'View balance',
  'cuentas.verMovimientos': 'View account transactions',
  'cuentas.cambiarEstado': 'Change account status',
  'cuentas.retenciones': 'Manage holds',
  'cuentas.cupos.consultar': 'View limits',
  'cuentas.cupos.modificar': 'Change limits',
  'cuentas.cupos.verHistorial': 'View limit history',
  'cuentas.aporteAutomatico.registrar': 'Register automatic contributions',
  'cuentas.aporteAutomatico.verificar': 'Verify automatic contributions',
  'cuentas.aporteAutomatico.suspender': 'Suspend automatic contributions',
  'cuentas.subproducto': 'Request a change of subproduct',
  'tarjetas.emitir': 'Issue card',
  'tarjetas.consultar': 'Find cards',
  'tarjetas.cambiarEstado': 'Change card status',
  'tarjetas.asignarPin': 'Assign PIN',
  'tarjetas.verSobrePin': 'View PIN mailer',
  'tarjetas.verHistorial': 'View card history',
  'entidad.consultar': 'View credit union details',
  'entidad.crear': 'Create credit union',
  'entidad.editar': 'Edit credit union details',
  'agencias.consultar': 'View branches',
  'agencias.crear': 'Create branch',
  'agencias.editar': 'Edit branch',
  'agencias.cambiarEstado': 'Change branch status',
  'productos.consultar': 'View products',
  'productos.editar': 'Create and edit products and subproducts',
  'productos.estado': 'Request product status changes',
  'productos.eliminar': 'Delete product',
  'productos.configurar': 'Configure product links',
  'productos.programar': 'Schedule terms, limits and restrictions',
  'productos.numeracion': 'Request account numbering rules',
  'productos.exportar': 'Export product details',
  'catalogos.consultar': 'View catalog administration',
  'catalogos.crear': 'Create catalog entry or rate',
  'catalogos.editar': 'Edit catalog entry',
  'catalogos.eliminar': 'Delete catalog entry',
  'catalogos.confirmar': 'Confirm catalog change',
  'contabilidad.cuentas.consultar': 'View chart of accounts',
  'contabilidad.cuentas.editar': 'Create and edit general ledger accounts',
  'contabilidad.cuentas.eliminar': 'Delete general ledger account',
  'contabilidad.tiposConceptos.consultar': 'View journal entry types and accounting concepts',
  'contabilidad.tiposConceptos.editar': 'Edit journal entry types and manage accounting concepts',
  'contabilidad.importaciones.preparar': 'Prepare accounting import',
  'contabilidad.importaciones.consultar': 'View accounting import',
  'contabilidad.importaciones.aplicar': 'Apply accounting import',
  'contabilidad.plantillas.consultar': 'View accounting templates',
  'contabilidad.plantillas.editar': 'Simulate and create template versions',
  'contabilidad.cuentasProducto.consultar': 'View general ledger accounts by product',
  'contabilidad.cuentasProducto.editar': 'Request account assignments for products',
  'contabilidad.asientos.consultar': 'View journal entries',
  'contabilidad.libros.consultar': 'View general ledger and trial balance',
  'contabilidad.asientos.registrar': 'Record manual journal entries',
  'contabilidad.asientos.reversar': 'Request reversal of manual journal entries',
  'contabilidad.fecha.consultar': 'View accounting date',
  'contabilidad.cierre.consultar': 'View pending daily closing',
  'contabilidad.cierre.cerrar': 'Close the accounting day',
  'contabilidad.cierreMensual.consultar': 'View monthly closing',
  'contabilidad.cierreMensual.solicitar': 'Request monthly closing',
  'contabilidad.seguroDepositos.consultar': 'View monthly deposit insurance',
  'usuarios.consultar': 'View users',
  'usuarios.administrar': 'Manage users, roles and branches',
}

// Originales de funciones_catalogo.py, blob 70d0a33dff4d83009496cd33d99a4c3f676f5a0a.
const originalesPorModulo: readonly (readonly [string, Readonly<Record<string, string>>])[] = [
  ["Tarjetas", {
    "tarjetas.aprobarSolicitud": "Resolver solicitudes de tarjeta",
    "tarjetas.aprobarDesbloqueo": "Autorizar desbloqueo de tarjeta",
  }],
  ["Clientes", {
    "clientes.registrar": "Registrar cliente",
    "clientes.consultar": "Consultar clientes",
    "clientes.verSensible": "Ver datos completos del cliente (con MFA)",
    "clientes.exportar": "Exportar listado de clientes",
    "clientes.editar": "Editar cliente",
    "clientes.cambiarEstado": "Cambiar estado del cliente",
    "clientes.verHistorial": "Ver historial del cliente",
    "clientes.verPerfil": "Ver perfil del cliente",
    "clientes.archivos.consultar": "Consultar archivos del cliente",
    "clientes.archivos.gestionar": "Subir o reemplazar archivos del cliente",
    "clientes.archivos.alta": "Adjuntar documentos al alta de clientes",
    "clientes.direcciones.consultar": "Consultar direcciones",
    "clientes.direcciones.gestionar": "Gestionar direcciones",
    "clientes.correos.consultar": "Consultar correos secundarios",
    "clientes.correos.gestionar": "Gestionar y verificar correos",
    "clientes.riesgo.consultar": "Consultar evaluaciones de riesgo",
    "clientes.riesgo.evaluar": "Evaluar riesgo del cliente",
  }],
  ["Cuentas", {
    "cuentas.abrir": "Abrir cuenta",
    "cuentas.consultar": "Consultar cuentas",
    "cuentas.cierre.consultar": "Consultar requisitos y certificado de cierre",
    "cuentas.cierre.solicitar": "Solicitar cierre de cuenta",
    "cuentas.verSaldo": "Consultar saldo",
    "cuentas.verMovimientos": "Consultar movimientos",
    "cuentas.cambiarEstado": "Cambiar estado de cuenta",
    "cuentas.retenciones": "Gestionar retenciones",
    "cuentas.cupos.consultar": "Consultar cupos",
    "cuentas.cupos.modificar": "Modificar cupos",
    "cuentas.cupos.verHistorial": "Ver historial de cupos",
    "cuentas.subproducto": "Solicitar cambio de subproducto",
  }],
  ["Tarjetas", {
    "tarjetas.emitir": "Emitir tarjeta",
    "tarjetas.consultar": "Consultar tarjetas",
    "tarjetas.cambiarEstado": "Cambiar estado de tarjeta",
    "tarjetas.asignarPin": "Asignar PIN",
    "tarjetas.verSobrePin": "Consultar sobre PIN",
    "tarjetas.verHistorial": "Ver historial de tarjeta",
  }],
  ["Organización", {
    "entidad.consultar": "Consultar cooperativa",
    "entidad.crear": "Crear cooperativa",
    "entidad.editar": "Editar cooperativa",
    "agencias.consultar": "Consultar agencias",
    "agencias.crear": "Crear agencia",
    "agencias.editar": "Editar agencia",
    "agencias.cambiarEstado": "Cambiar estado de agencia",
  }],
  ["Productos", {
    "productos.consultar": "Consultar productos",
    "productos.editar": "Crear y editar productos y subproductos",
    "productos.estado": "Solicitar cambios de estado de productos",
    "productos.eliminar": "Eliminar producto",
    "productos.configurar": "Configurar vínculos de productos",
    "productos.programar": "Programar condiciones, cupos y restricciones",
    "productos.numeracion": "Solicitar reglas de numeración de cuentas",
    "productos.exportar": "Exportar ficha de producto",
  }],
  ["Catálogos", {
    "catalogos.consultar": "Consultar administración de catálogos",
    "catalogos.crear": "Crear registro de catálogo o tasa",
    "catalogos.editar": "Editar registro de catálogo",
    "catalogos.eliminar": "Eliminar registro de catálogo",
    "catalogos.confirmar": "Confirmar cambio de catálogo",
  }],
  ["Contabilidad", {
    "contabilidad.cuentas.consultar": "Consultar plan de cuentas",
    "contabilidad.cuentas.editar": "Crear y editar cuentas contables",
    "contabilidad.cuentas.eliminar": "Eliminar cuenta contable",
    "contabilidad.tiposConceptos.consultar": "Consultar tipos de asiento y conceptos contables",
    "contabilidad.tiposConceptos.editar": "Editar tipos de asiento y mantener conceptos contables",
    "contabilidad.importaciones.preparar": "Preparar importación contable",
    "contabilidad.importaciones.consultar": "Consultar importación contable",
    "contabilidad.importaciones.aplicar": "Aplicar importación contable",
    "contabilidad.plantillas.consultar": "Consultar plantillas contables",
    "contabilidad.plantillas.editar": "Simular y crear versiones de plantillas",
    "contabilidad.cuentasProducto.consultar": "Consultar cuentas contables de los productos",
    "contabilidad.cuentasProducto.editar": "Solicitar asignaciones de cuentas a productos",
    "contabilidad.asientos.consultar": "Consultar asientos",
    "contabilidad.libros.consultar": "Consultar el libro mayor y el balance de comprobación",
    "contabilidad.asientos.registrar": "Registrar asientos manuales",
    "contabilidad.asientos.reversar": "Solicitar reverso de asientos manuales",
    "contabilidad.fecha.consultar": "Consultar fecha contable",
    "contabilidad.cierre.consultar": "Consultar el cierre diario pendiente",
    "contabilidad.cierre.cerrar": "Cerrar el día contable",
    "contabilidad.cierreMensual.consultar": "Consultar el cierre mensual",
    "contabilidad.cierreMensual.solicitar": "Solicitar el cierre del mes contable",
    "contabilidad.seguroDepositos.consultar": "Consultar el Seguro de Depósitos del mes",
  }],
  ["Seguridad", {
    "usuarios.consultar": "Consultar usuarios",
    "usuarios.administrar": "Administrar usuarios, roles y agencias",
  }],
]

const originals: Readonly<Record<string, readonly [string, string]>> = Object.fromEntries(
  originalesPorModulo.flatMap(([modulo, funciones]) =>
    Object.entries(funciones).map(([id, nombre]) => [id, [nombre, modulo] as const] as const),
  ),
)

export function nombreFuncion(id: string, nombre: string, idioma: 'es' | 'en') {
  return idioma === 'en' && originals[id]?.[0] === nombre && Object.hasOwn(englishNames, id) ? englishNames[id] : nombre
}

export function moduloOriginal(id: string, modulo: string) {
  return originals[id]?.[1] === modulo
}

/** Texto fijo emitido por funciones.py blob 50611c23b4505bac2a01e046c084b91081f0f826. */
export function motivoProteccionBase(id: string, texto: string) {
  return Object.hasOwn(originals, id) && texto === 'La asignación inicial de esta función está protegida.'
}

/** La etiqueta del grupo depende del catálogo completo, nunca del filtro activo. */
export function nombreModulo(funciones: readonly { id: string; modulo: string }[], modulo: string, localize: (texto: string) => string) {
  const grupo = funciones.filter(f => f.modulo === modulo)
  return grupo.length > 0 && grupo.every(f => moduloOriginal(f.id, modulo)) ? localize(modulo) : modulo
}

export function coincideBusquedaFuncion(funcion: { id: string; nombre: string; modulo: string }, moduloVisible: string, idioma: 'es' | 'en', busqueda: string) {
  return [nombreFuncion(funcion.id, funcion.nombre, idioma), funcion.nombre, funcion.modulo, moduloVisible]
    .join(' ').toLocaleLowerCase(idioma).includes(busqueda.trim().toLocaleLowerCase(idioma))
}
