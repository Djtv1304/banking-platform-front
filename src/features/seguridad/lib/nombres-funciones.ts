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
const originals: Readonly<Record<string, readonly [string, string]>> = {
  "tarjetas.aprobarSolicitud": ["Resolver solicitudes de tarjeta", "Tarjetas"],
  "tarjetas.aprobarDesbloqueo": ["Autorizar desbloqueo de tarjeta", "Tarjetas"],
  "clientes.registrar": [
    "Registrar cliente",
    "Clientes"
  ],
  "clientes.consultar": [
    "Consultar clientes",
    "Clientes"
  ],
  "clientes.verSensible": [
    "Ver datos completos del cliente (con MFA)",
    "Clientes"
  ],
  "clientes.exportar": [
    "Exportar listado de clientes",
    "Clientes"
  ],
  "clientes.editar": [
    "Editar cliente",
    "Clientes"
  ],
  "clientes.cambiarEstado": [
    "Cambiar estado del cliente",
    "Clientes"
  ],
  "clientes.verHistorial": [
    "Ver historial del cliente",
    "Clientes"
  ],
  "clientes.verPerfil": [
    "Ver perfil del cliente",
    "Clientes"
  ],
  "clientes.archivos.consultar": [
    "Consultar archivos del cliente",
    "Clientes"
  ],
  "clientes.archivos.gestionar": [
    "Subir o reemplazar archivos del cliente",
    "Clientes"
  ],
  "clientes.archivos.alta": [
    "Adjuntar documentos al alta de clientes",
    "Clientes"
  ],
  "clientes.direcciones.consultar": [
    "Consultar direcciones",
    "Clientes"
  ],
  "clientes.direcciones.gestionar": [
    "Gestionar direcciones",
    "Clientes"
  ],
  "clientes.correos.consultar": [
    "Consultar correos secundarios",
    "Clientes"
  ],
  "clientes.correos.gestionar": [
    "Gestionar y verificar correos",
    "Clientes"
  ],
  "clientes.riesgo.consultar": [
    "Consultar evaluaciones de riesgo",
    "Clientes"
  ],
  "clientes.riesgo.evaluar": [
    "Evaluar riesgo del cliente",
    "Clientes"
  ],
  "cuentas.abrir": [
    "Abrir cuenta",
    "Cuentas"
  ],
  "cuentas.consultar": [
    "Consultar cuentas",
    "Cuentas"
  ],
  "cuentas.cierre.consultar": [
    "Consultar requisitos y certificado de cierre",
    "Cuentas"
  ],
  "cuentas.cierre.solicitar": [
    "Solicitar cierre de cuenta",
    "Cuentas"
  ],
  "cuentas.verSaldo": [
    "Consultar saldo",
    "Cuentas"
  ],
  "cuentas.verMovimientos": [
    "Consultar movimientos",
    "Cuentas"
  ],
  "cuentas.cambiarEstado": [
    "Cambiar estado de cuenta",
    "Cuentas"
  ],
  "cuentas.retenciones": [
    "Gestionar retenciones",
    "Cuentas"
  ],
  "cuentas.cupos.consultar": [
    "Consultar cupos",
    "Cuentas"
  ],
  "cuentas.cupos.modificar": [
    "Modificar cupos",
    "Cuentas"
  ],
  "cuentas.cupos.verHistorial": [
    "Ver historial de cupos",
    "Cuentas"
  ],
  "cuentas.subproducto": [
    "Solicitar cambio de subproducto",
    "Cuentas"
  ],
  "tarjetas.emitir": [
    "Emitir tarjeta",
    "Tarjetas"
  ],
  "tarjetas.consultar": [
    "Consultar tarjetas",
    "Tarjetas"
  ],
  "tarjetas.cambiarEstado": [
    "Cambiar estado de tarjeta",
    "Tarjetas"
  ],
  "tarjetas.asignarPin": [
    "Asignar PIN",
    "Tarjetas"
  ],
  "tarjetas.verSobrePin": [
    "Consultar sobre PIN",
    "Tarjetas"
  ],
  "tarjetas.verHistorial": [
    "Ver historial de tarjeta",
    "Tarjetas"
  ],
  "entidad.consultar": [
    "Consultar cooperativa",
    "Organización"
  ],
  "entidad.crear": [
    "Crear cooperativa",
    "Organización"
  ],
  "entidad.editar": [
    "Editar cooperativa",
    "Organización"
  ],
  "agencias.consultar": [
    "Consultar agencias",
    "Organización"
  ],
  "agencias.crear": [
    "Crear agencia",
    "Organización"
  ],
  "agencias.editar": [
    "Editar agencia",
    "Organización"
  ],
  "agencias.cambiarEstado": [
    "Cambiar estado de agencia",
    "Organización"
  ],
  "productos.consultar": [
    "Consultar productos",
    "Productos"
  ],
  "productos.editar": [
    "Crear y editar productos y subproductos",
    "Productos"
  ],
  "productos.estado": [
    "Solicitar cambios de estado de productos",
    "Productos"
  ],
  "productos.eliminar": [
    "Eliminar producto",
    "Productos"
  ],
  "productos.configurar": [
    "Configurar vinculos de productos",
    "Productos"
  ],
  "productos.programar": [
    "Programar condiciones, cupos y restricciones",
    "Productos"
  ],
  "productos.numeracion": [
    "Solicitar reglas de numeracion de cuentas",
    "Productos"
  ],
  "productos.exportar": [
    "Exportar ficha de producto",
    "Productos"
  ],
  "catalogos.consultar": [
    "Consultar administración de catálogos",
    "Catálogos"
  ],
  "catalogos.crear": [
    "Crear registro de catálogo o tasa",
    "Catálogos"
  ],
  "catalogos.editar": [
    "Editar registro de catálogo",
    "Catálogos"
  ],
  "catalogos.eliminar": [
    "Eliminar registro de catálogo",
    "Catálogos"
  ],
  "catalogos.confirmar": [
    "Confirmar cambio de catálogo",
    "Catálogos"
  ],
  "contabilidad.cuentas.consultar": [
    "Consultar plan de cuentas",
    "Contabilidad"
  ],
  "contabilidad.cuentas.editar": [
    "Crear y editar cuentas contables",
    "Contabilidad"
  ],
  "contabilidad.cuentas.eliminar": [
    "Eliminar cuenta contable",
    "Contabilidad"
  ],
  "contabilidad.tiposConceptos.consultar": [
    "Consultar tipos de asiento y conceptos contables",
    "Contabilidad"
  ],
  "contabilidad.tiposConceptos.editar": [
    "Editar tipos de asiento y mantener conceptos contables",
    "Contabilidad"
  ],
  "contabilidad.importaciones.preparar": [
    "Preparar importación contable",
    "Contabilidad"
  ],
  "contabilidad.importaciones.consultar": [
    "Consultar importación contable",
    "Contabilidad"
  ],
  "contabilidad.importaciones.aplicar": [
    "Aplicar importación contable",
    "Contabilidad"
  ],
  "contabilidad.plantillas.consultar": [
    "Consultar plantillas contables",
    "Contabilidad"
  ],
  "contabilidad.plantillas.editar": [
    "Simular y crear versiones de plantillas",
    "Contabilidad"
  ],
  "contabilidad.cuentasProducto.consultar": [
    "Consultar cuentas contables de los productos",
    "Contabilidad"
  ],
  "contabilidad.cuentasProducto.editar": [
    "Solicitar asignaciones de cuentas a productos",
    "Contabilidad"
  ],
  "contabilidad.asientos.consultar": [
    "Consultar asientos",
    "Contabilidad"
  ],
  "contabilidad.libros.consultar": [
    "Consultar el libro mayor y el balance de comprobación",
    "Contabilidad"
  ],
  "contabilidad.asientos.registrar": [
    "Registrar asientos manuales",
    "Contabilidad"
  ],
  "contabilidad.asientos.reversar": [
    "Solicitar reverso de asientos manuales",
    "Contabilidad"
  ],
  "contabilidad.fecha.consultar": [
    "Consultar fecha contable",
    "Contabilidad"
  ],
  "contabilidad.cierre.consultar": [
    "Consultar el cierre diario pendiente",
    "Contabilidad"
  ],
  "contabilidad.cierre.cerrar": [
    "Cerrar el día contable",
    "Contabilidad"
  ],
  "contabilidad.cierreMensual.consultar": [
    "Consultar el cierre mensual",
    "Contabilidad"
  ],
  "contabilidad.cierreMensual.solicitar": [
    "Solicitar el cierre del mes contable",
    "Contabilidad"
  ],
  "contabilidad.seguroDepositos.consultar": [
    "Consultar el Seguro de Depósitos del mes",
    "Contabilidad"
  ],
  "usuarios.consultar": [
    "Consultar usuarios",
    "Seguridad"
  ],
  "usuarios.administrar": [
    "Administrar usuarios, roles y agencias",
    "Seguridad"
  ]
}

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
