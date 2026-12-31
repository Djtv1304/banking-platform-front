import { RUTA_RECLASIFICACION } from '@/features/contabilidad/lib/reclasificacion'
import { PARAMETROS_ROLES } from '@/features/parametros/api/parametros.contract'
import { createBrowserRouter, Navigate } from 'react-router'
import { DashboardLayout } from '@/app/layouts/DashboardLayout'
import { ElegirEspacioPage } from '@/app/layouts/ElegirEspacioPage'
import { PlataformaLayout } from '@/app/layouts/PlataformaLayout'
import { RUTA_CONSOLA, RUTA_ELEGIR_ESPACIO } from '@/app/router/espacios'
import { CLIENTES_ROLES, CUENTAS_ROLES, TARJETAS_ROLES, CREDITOS_ROLES, ORGANIZACION_ROLES, AUDITORIA_ROLES, LoginPage, PERMISOS } from '@/features/auth'
import { HomePage } from '@/features/dashboard'
import { ROLES_MATRIZ_ORGANIZACION } from '@/features/organizacion'
import { TRANSACCIONES_ROLES } from '@/features/transacciones'
import { CAJA_ROLES } from '@/features/caja'
import { CATALOGOS_ROLES } from '@/features/catalogos'
import { ROLES_GESTION_USUARIOS, ROLES_USUARIO } from '@/features/usuarios'
import { ROLES_CONSULTA_ROLES } from '@/features/seguridad'
import { getRoleNavigation } from '@/app/navigation/navigation'
import { BOVEDA_ROLES } from '@/features/boveda'
import { RetornoBusquedaClientes } from '@/features/clientes'
import { CONTABILIDAD_ROLES, ConAvisoApertura, PLANTILLAS_ROLES } from '@/features/contabilidad'
import { ALERTAS_ROLES, TAREAS_ROLES } from '@/features/auditoria'
import { LOTES_ROLES } from '@/features/lotes'
import { ABSORCIONES_ROLES } from '@/features/absorciones'
import { NOTIFICACIONES_ROLES, PLANTILLAS_AVISOS_ROLES, PREFERENCIAS_AVISOS_ROLES } from '@/features/notificaciones'
import { GuestOnly, RequireAuth, RequireMatriz, RequirePermiso, RequirePlataforma, RequireProfile, RequireRoles, SessionRestoring } from '@/app/router/guards'
import { ErrorDePantalla, PaginaNoEncontrada } from '@/app/router/pantallas'
import { ROUTE_ACCESS } from '@/app/router/route-access'
import { pagina } from '@/app/router/pagina'
import { SinPermisoAgencias } from '@/app/router/SinPermisoAgencias'

// Cada módulo se baja aparte, al entrar por primera vez a una de sus pantallas. El ingreso y el inicio van con el
// arranque: pesan poco y son el destino de casi todas las redirecciones.
const aprobaciones = () => import('@/features/aprobaciones/paginas')
const atm = () => import('@/features/atm/paginas')
const auditoria = () => import('@/features/auditoria/paginas')
const lotes = () => import('@/features/lotes/paginas')
const absorciones = () => import('@/features/absorciones/paginas')
const notificaciones = () => import('@/features/notificaciones/paginas')
const alertasGestion = () => import('@/features/alertas-gestion/paginas')
const boveda = () => import('@/features/boveda/paginas')
const caja = () => import('@/features/caja/paginas')
const catalogos = () => import('@/features/catalogos/paginas')
const clientes = () => import('@/features/clientes/paginas')
const contabilidad = () => import('@/features/contabilidad/paginas')
const credito = () => import('@/features/credito/paginas')
const cuenta = () => import('@/features/cuenta/paginas')
const organizacion = () => import('@/features/organizacion/paginas')
const parametros = () => import('@/features/parametros/paginas')
const reportes = () => import('@/features/reportes/paginas')
const seguridad = () => import('@/features/seguridad/paginas')
const tarjetas = () => import('@/features/tarjetas/paginas')
const transacciones = () => import('@/features/transacciones/paginas')
const usuarios = () => import('@/features/usuarios/paginas')
const verificacion = () => import('@/features/verificacion/paginas')

export const router = createBrowserRouter([
  // Pantalla del cliente sin conectar (NOT-I03.3): solo en desarrollo, sin sesión ni backend, con datos de ejemplo.
  ...(import.meta.env.DEV
    ? [{
        path: '/vista-previa/confirmacion-operacion',
        errorElement: <ErrorDePantalla completa />,
        hydrateFallbackElement: <SessionRestoring />,
        ...pagina(() => import('@/features/confirmaciones/vista-previa/VistaPreviaConfirmacionPage'), (m) => <m.VistaPreviaConfirmacionPage />),
      }]
    : []),
  {
    element: <GuestOnly />,
    errorElement: <ErrorDePantalla completa />,
    children: [{ path: '/login', element: <LoginPage /> }],
  },
  // Pública a propósito (GOB-I02): con o sin sesión, quien recibe un documento comprueba su código
  {
    path: '/verificar',
    errorElement: <ErrorDePantalla completa />,
    hydrateFallbackElement: <SessionRestoring />,
    ...pagina(verificacion, (m) => <m.VerificarDocumentoPage />),
  },
  {
    element: <RequireAuth />,
    errorElement: <ErrorDePantalla completa />,
    hydrateFallbackElement: <SessionRestoring />,
    children: [
      // Simulador de ATM (HSM simulado): el permiso atm-simular lo acota a quien deba probarlo; el servidor
      // además rechaza estas rutas fuera de app_env=development (ver noDev en SimuladorAtmPage).
      // No entra en el build de producción: se descarga con su propio import, no desde paginas.ts.
      ...(import.meta.env.DEV || import.meta.env.VITE_SIMULADOR_ATM === '1'
        ? [{
            element: <RequirePermiso permiso={PERMISOS.atmSimular} />,
            children: [{ path: '/atm-simulador', ...pagina(() => import('@/features/atm/simulador/SimuladorAtmPage'), (m) => <m.SimuladorAtmPage />) }],
          }]
        : []),
      // Destino del login: quien no administra la plataforma pasa directo al core
      { path: RUTA_ELEGIR_ESPACIO, element: <ElegirEspacioPage /> },
      // Consola de administración SaaS: rutas y layout propios, fuera del core
      {
        element: <RequirePlataforma />,
        children: [
          {
            element: <PlataformaLayout />,
            children: [{ errorElement: <ErrorDePantalla />, children: [
              { path: '/plataforma', element: <Navigate to={RUTA_CONSOLA} replace /> },
              { path: RUTA_CONSOLA, ...pagina(organizacion, (m) => <m.EntidadesPlataformaPage />) },
              { path: '/plataforma/entidades/alta', ...pagina(organizacion, (m) => <m.AltaCooperativaPage />) },
            ] }],
          },
        ],
      },
      {
        element: <DashboardLayout />,
        // El fallo de una pantalla no se lleva el menú
        children: [{ errorElement: <ErrorDePantalla />, children: [
          { path: '/', element: <HomePage /> },
          { element: <RequireRoles allowed={PARAMETROS_ROLES} />, children: [
            { path: '/parametros', ...pagina(parametros, (m) => <m.ParametrosPage />) },
            { path: '/parametros/:clave', ...pagina(parametros, (m) => <m.ParametroDetallePage />) },
            { path: '/parametros/limites-operacion', ...pagina(parametros, (m) => <m.LimitesOperacionPage />) },
            { path: '/parametros/series-indices', ...pagina(parametros, (m) => <m.SeriesIndicesPage />) },
            { path: '/parametros/series-indices/:codigo', ...pagina(parametros, (m) => <m.SerieValoresPage />) },
            { path: '/parametros/comisiones', element: <Navigate to="/productos" replace /> },
          ] },
          { element: <RequireRoles allowed={['ADMIN']} permisoAlternativo={PERMISOS.corteAcceder} />, children: [
            { element: <RequireMatriz />, children: [
              { path: RUTA_RECLASIFICACION, ...pagina(contabilidad, (m) => <m.CortePage />) },
              { path: '/contabilidad/cortes-e201', element: <Navigate to={RUTA_RECLASIFICACION} replace /> },
            ] },
          ] },
          // Consultan CONTADOR, ADMIN, SUPERVISOR y AUDITOR; editar se decide dentro de la página
          { element: <RequireRoles allowed={PLANTILLAS_ROLES.consultar} />, children: [
            { element: <RequireMatriz />, children: [
              { path: '/contabilidad/plantillas', ...pagina(contabilidad, (m) => <m.PlantillasPage />) },
              { path: '/contabilidad/tipos-conceptos', ...pagina(contabilidad, (m) => <m.TiposConceptosPage />) },
            ] },
          ] },
          { path: '/aprobaciones', ...pagina(aprobaciones, (m) => <m.AprobacionesPage />) },
          { path: '/aprobaciones/:idSolicitud', ...pagina(aprobaciones, (m) => <m.DetalleAprobacionPage />) },
          {
            element: <RequireRoles allowed={AUDITORIA_ROLES} />,
            children: [{ element: <RequireMatriz />, children: [
              { path: '/auditoria', ...pagina(auditoria, (m) => <m.BitacoraPage />) },
              { path: '/auditoria/eventos/:idEvento', ...pagina(auditoria, (m) => <m.DetalleEventoPage />) },
              { path: '/auditoria/integridad', ...pagina(auditoria, (m) => <m.IntegridadPage />) },
            ] }],
          },
          {
            element: <RequireRoles allowed={ALERTAS_ROLES} />,
            children: [{ element: <RequireMatriz />, children: [{ path: '/auditoria/alertas', ...pagina(auditoria, (m) => <m.AlertasPage />) }] }],
          },
          {
            element: <RequireRoles allowed={NOTIFICACIONES_ROLES} />,
            children: [{ element: <RequireMatriz />, children: [{ path: '/notificaciones', ...pagina(notificaciones, (m) => <m.HistorialAvisosPage />) }] }],
          },
          {
            element: <RequireRoles allowed={PLANTILLAS_AVISOS_ROLES} />,
            children: [{ element: <RequireMatriz />, children: [{ path: '/notificaciones/plantillas', ...pagina(notificaciones, (m) => <m.PlantillasAvisosPage />) }] }],
          },
          {
            element: <RequireRoles allowed={PREFERENCIAS_AVISOS_ROLES} />,
            children: [{ path: '/notificaciones/preferencias', ...pagina(notificaciones, (m) => <m.PreferenciasAvisosPage />) }],
          },
          {
            element: <RequireProfile allowed={ROUTE_ACCESS.alertasGestion} />,
            children: [{ path: '/alertas-gestion', ...pagina(alertasGestion, (m) => <m.AlertasGestionPage />) }],
          },
          {
            element: <RequireRoles allowed={TAREAS_ROLES} />,
            children: [{ path: '/sistema/tareas', ...pagina(auditoria, (m) => <m.TareasPage />) }],
          },
          {
            element: <RequireRoles allowed={ABSORCIONES_ROLES} />,
            children: [{ path: '/sistema/absorciones', ...pagina(absorciones, (m) => <m.AbsorcionesPage />) }],
          },
          {
            element: <RequireRoles allowed={LOTES_ROLES} />,
            children: [{ path: '/sistema/lotes', ...pagina(lotes, (m) => <m.LotesPage />) }],
          },
          {
            element: <RequireRoles allowed={ORGANIZACION_ROLES.entidad} />,
            children: [{ path: '/organizacion/entidad', ...pagina(organizacion, (m) => <m.DatosCooperativaPage />) }],
          },
          {
            element: <RequirePermiso permiso={PERMISOS.clientesEditar} />,
            children: [{ path: '/registrar-cliente', ...pagina(clientes, (m) => <m.RegistrarClientePage />) }],
          },
          {
            element: <RequirePermiso permiso={PERMISOS.tarjetasEmitir} />,
            children: [{ path: '/solicitar-tarjeta', ...pagina(tarjetas, (m) => <m.SolicitarTarjetaPage />) }],
          },
          {
            element: <RequireRoles allowed={CUENTAS_ROLES.consultar} />,
            children: [
              { path: '/cuentas', ...pagina(cuenta, (m) => <m.BuscarCuentasPage />) },
              { path: '/cuentas/:idCuenta', ...pagina(cuenta, (m) => <m.DetalleCuentaPage />) },
            ],
          },
          {
            element: <RequireRoles allowed={CUENTAS_ROLES.rutaCupos} />,
            children: [{ path: '/cuentas/:idCuenta/cupos', ...pagina(cuenta, (m) => <m.CuposCuentaPage />) }],
          },
          {
            element: <RetornoBusquedaClientes />,
            children: [
              {
                element: <RequireRoles allowed={CLIENTES_ROLES.consultar} />,
                children: [{ path: '/clientes-busqueda', ...pagina(clientes, (m) => <m.BuscarClientesPage />) }],
              },
              {
                element: <RequireRoles allowed={CLIENTES_ROLES.ficha} />,
                children: [{ path: '/clientes-busqueda/:idCliente', ...pagina(clientes, (m) => <m.FichaClientePage />) }],
              },
            ],
          },
          {
            element: <RequireRoles allowed={CUENTAS_ROLES.movimientos} />,
            children: [{ path: '/cuentas/:idCuenta/movimientos', ...pagina(cuenta, (m) => <m.MovimientosCuentaPage />) }],
          },
          {
            element: <RequireRoles allowed={TARJETAS_ROLES.consultar} />,
            children: [
              { path: '/tarjetas', ...pagina(tarjetas, (m) => <m.BuscarTarjetasPage />) },
              { path: '/tarjetas/:idTarjeta', ...pagina(tarjetas, (m) => <m.DetalleTarjetaPage />) },
            ],
          },
          {
            element: <RequireRoles allowed={CREDITOS_ROLES.consultar} />,
            children: [
              { path: '/creditos/configuracion', ...pagina(credito, (m) => <m.ConfiguracionCreditoPage />) },
              { path: '/creditos/simulador', ...pagina(credito, (m) => <m.SimuladorCredito />) },
              { path: '/creditos/solicitudes', ...pagina(clientes, (m) => <m.BuscarClientesPage modo="solicitudes" />) },
              { path: '/creditos/solicitudes/:idCliente', ...pagina(credito, (m) => <m.SolicitudesClienteCredito />) },
            ],
          },
          {
            element: <RequireRoles allowed={CREDITOS_ROLES.modulo} />,
            children: [{ path: '/creditos', ...pagina(credito, (m) => <m.InicioCredito />) }],
          },
          {
            element: <RequireRoles allowed={CREDITOS_ROLES.revision} />,
            children: [{ path: '/creditos/aprobaciones', ...pagina(credito, (m) => <m.AprobacionesCredito />) }],
          },
          {
            element: <RequireRoles allowed={CREDITOS_ROLES.desembolso} />,
            children: [{
              element: <RequirePermiso permiso={PERMISOS.creditosDesembolsar} />,
              children: [{ path: '/creditos/desembolsos', ...pagina(credito, (m) => <m.DesembolsosCredito />) }],
            }],
          },
          {
            element: <RequireRoles allowed={CREDITOS_ROLES.pagarCuota} />,
            children: [{
              element: <RequirePermiso permiso={PERMISOS.creditosCobrar} />,
              children: [{ path: '/creditos/cobros', ...pagina(credito, (m) => <m.PagosCredito />) }],
            }],
          },
          {
            element: <RequireRoles allowed={CREDITOS_ROLES.seguimiento} />,
            children: [{ path: '/creditos/seguimiento', ...pagina(credito, (m) => <m.SeguimientoCredito />) }],
          },
          {
            element: <RequirePermiso permiso={PERMISOS.creditosRefinanciar} />,
            children: [{ path: '/creditos/refinanciaciones', ...pagina(credito, (m) => <m.RefinanciacionCredito />) }],
          },
          {
            element: <RequireRoles allowed={CREDITOS_ROLES.validarEvidencia} />,
            children: [{
              element: <RequirePermiso permiso={PERMISOS.creditosValidarEvidencia} />,
              children: [{ path: '/creditos/evidencias', ...pagina(credito, (m) => <m.ValidacionEvidenciaCredito />) }],
            }],
          },
          {
            element: <RequireRoles allowed={ORGANIZACION_ROLES.agencias} sinAcceso={<SinPermisoAgencias />} />,
            children: [
              { path: '/organizacion/agencias', ...pagina(organizacion, (m) => <m.AgenciasPage />) },
              { path: '/organizacion/agencias/actividades', ...pagina(organizacion, (m) => <m.ActividadesOficinaPage />) },
              { path: '/organizacion/agencias/autorizaciones', ...pagina(organizacion, (m) => <m.AutorizacionesOperacionPage />) },
            ],
          },
          {
            element: <RequireRoles allowed={ORGANIZACION_ROLES.organigrama} />,
            children: [{ path: '/organizacion/organigrama', ...pagina(organizacion, (m) => <m.OrganigramaPage />) }],
          },
          {
            element: <RequireRoles allowed={ORGANIZACION_ROLES.gobierno} />,
            children: [{ path: '/organizacion/consejos', ...pagina(organizacion, (m) => <m.ConsejosPage />) }],
          },
          {
            element: <RequireRoles allowed={ROLES_MATRIZ_ORGANIZACION} permisoAlternativo={PERMISOS.organizacionExportar} />,
            children: [
              { path: '/organizacion/directorios', ...pagina(organizacion, (m) => <m.DirectoriosAuditoriaPage />) },
              { path: '/organizacion/historial-parametros', ...pagina(parametros, (m) => <m.ParametrosPage auditoria />) },
              { path: '/organizacion/historial-parametros/:clave', ...pagina(parametros, (m) => <m.ParametroDetallePage auditoria />) },
            ],
          },
          {
            // La URL directa respeta los mismos roles que el menú; las acciones son solo de ADMIN
            element: <RequirePermiso permiso={PERMISOS.productosConsultar} />,
            children: [
              { path: '/productos', ...pagina(organizacion, (m) => <m.ProductosPage />) },
              { path: '/productos/:idProducto', ...pagina(organizacion, (m) => <m.DetalleProductoPage />) },
              { path: '/productos/subproductos/:idSubProducto/ficha', ...pagina(organizacion, (m) => <m.FichaSubProductoPage />) },
              { path: '/productos/subproductos/:idSubProducto/condiciones', ...pagina(organizacion, (m) => <m.ProgramacionSubProductoPage />) },
              { path: '/productos/subproductos/:idSubProducto/numeracion', ...pagina(organizacion, (m) => <m.NumeracionSubProductoPage />) },
            ],
          },
          {
            element: <RequireRoles allowed={CATALOGOS_ROLES.consultar} />,
            children: [{ path: '/catalogos', ...pagina(catalogos, (m) => <m.CatalogosPage />) }],
          },
          {
            element: <RequireProfile allowed={ROUTE_ACCESS.cuentasContables} />,
            // E4-08: el aviso de apertura va sobre todas las pantallas contables de la matriz
            children: [{ element: <RequireMatriz />, children: [{ element: <ConAvisoApertura />, children: [
              {
                // CON-03 y E3-05: plan de cuentas y cuentas por producto (también SUPERVISOR);
                // las acciones se deciden dentro de cada página
                element: <RequireRoles allowed={CONTABILIDAD_ROLES.planCuentas} />,
                children: [
                  { path: '/contabilidad', ...pagina(contabilidad, (m) => <m.PlanCuentasPage />) },
                  { path: '/contabilidad/importar-catalogo', ...pagina(contabilidad, (m) => <m.ImportarCatalogoPage />) },
                  // Asignar exige con-cuenta-editar
                  { path: '/contabilidad/cuentas-producto', ...pagina(contabilidad, (m) => <m.CuentasProductoPage />) },
                  // E4-05: fecha contable y feriados; E4-06: cierre diario (el SUPERVISOR también los gestiona)
                  { path: '/contabilidad/fecha-contable', ...pagina(contabilidad, (m) => <m.FechaContablePage />) },
                ],
              },
              {
                // E4-02: libro mayor (CON08Mayor) y balance (CON09Balance), también el SUPERVISOR
                element: <RequireRoles allowed={CONTABILIDAD_ROLES.libros} />,
                children: [
                  { path: '/contabilidad/mayor', ...pagina(contabilidad, (m) => <m.LibroMayorPage />) },
                  { path: '/contabilidad/balance-comprobacion', ...pagina(contabilidad, (m) => <m.BalanceComprobacionPage />) },
                ],
              },
              {
                // CON-04 y demás consultas contables: CONTADOR, AUDITOR y ADMIN
                element: <RequireRoles allowed={CONTABILIDAD_ROLES.consultar} />,
                children: [
                  // CON-04: mismos roles que el plan de cuentas, solo consulta
                  { path: '/contabilidad/asientos', ...pagina(contabilidad, (m) => <m.AsientosPage />) },
                  {
                    // E4-04: registrar asientos manuales (CONTADOR, ADMIN y SUPERVISOR, o la función contabilidad.asientos.registrar)
                    element: <RequireRoles allowed={CONTABILIDAD_ROLES.asientosManuales} />,
                    children: [
                      { path: '/contabilidad/asientos/nuevo', ...pagina(contabilidad, (m) => <m.NuevoAsientoPage />) },
                      { path: '/contabilidad/asientos/:idAsiento/editar', ...pagina(contabilidad, (m) => <m.NuevoAsientoPage />) },
                    ],
                  },
                ],
              },
            ] }] }],
          },
          {
            element: <RequireRoles allowed={ROLES_GESTION_USUARIOS} />,
            children: [
              { path: '/usuarios', ...pagina(usuarios, (m) => <m.UsuariosPage />) },
              { path: '/usuarios/:idUsuario', ...pagina(usuarios, (m) => <m.DetalleUsuarioPage />) },
            ],
          },
          {
            element: <RequireRoles allowed={ROLES_CONSULTA_ROLES} />,
            children: [
              { path: '/seguridad/roles', ...pagina(seguridad, (m) => <m.RolesAccesosPage roles={ROLES_USUARIO} seccionesParaRol={getRoleNavigation} />) },
              { path: '/seguridad/pestanas', ...pagina(seguridad, (m) => <m.FuncionesRolPage />) },
            ],
          },
          {
            element: <RequireRoles allowed={ROLES_USUARIO} />,
            children: [{ path: '/seguridad/certificaciones', ...pagina(seguridad, (m) => <m.CertificacionAccesosPage />) }],
          },
          {
            // Caja · tipos de movimiento (antes en Catálogos)
            element: <RequireRoles allowed={CATALOGOS_ROLES.consultar} />,
            children: [{ path: '/caja/tipos-movimiento', ...pagina(caja, (m) => <m.TiposMovimientoCajaPage />) }],
          },
          {
            // ATM10 a ATM17: cada pestaña se muestra según el permiso atm-*
            element: <RequirePermiso permiso={PERMISOS.atmConsultar} />,
            children: [
              { path: '/atm', ...pagina(atm, (m) => <m.AtmPage />) },
              { path: '/cajeros', element: <Navigate to="/atm" replace /> },
            ],
          },
          {
            // BOV-01 a BOV-06: cada bloque y acción de la página se muestra según el rol exacto
            element: <RequireRoles allowed={BOVEDA_ROLES.acceso} />,
            children: [
              { path: '/bovedas', ...pagina(boveda, (m) => <m.BovedasPage />) },
              { path: '/bovedas/:idBoveda', ...pagina(boveda, (m) => <m.DetalleBovedaPage />) },
              { path: '/bovedas/solicitudes/:idSolicitud', ...pagina(boveda, (m) => <m.DetalleSolicitudPage />) },
            ],
          },
          {
            // E7-02 · CAJ-03 y CAJ-04: la jornada propia es solo del CAJERO
            element: <RequireRoles allowed={CAJA_ROLES.ventanilla} />,
            children: [
              {
                ...pagina(caja, (m) => <m.AtencionVentanilla />),
                children: [
                  { path: '/caja', ...pagina(caja, (m) => <m.VentanillaPage />) },
                  { path: '/caja/depositos', ...pagina(caja, (m) => <m.DepositoPage />) },
                  { path: '/caja/aportes', ...pagina(caja, (m) => <m.DepositoPage aporte />) },
                  { path: '/caja/retiros', ...pagina(caja, (m) => <m.RetiroPage />) },
                  { path: '/caja/transferencias', ...pagina(caja, (m) => <m.TransferenciaPage />) },
                ],
              },
            ],
          },
          {
            element: <RequireRoles allowed={CAJA_ROLES.cajasFisicas} />,
            children: [
              { path: '/caja/cajas-fisicas', ...pagina(caja, (m) => <m.CajasFisicasPage />) },
              { path: '/caja/cajas-fisicas/:idCajaFisica', ...pagina(caja, (m) => <m.DetalleCajaFisicaPage />) },
            ],
          },
          {
            element: <RequireRoles allowed={CAJA_ROLES.jornadas} />,
            children: [{ path: '/caja/jornadas', ...pagina(caja, (m) => <m.JornadasCajaPage />) }],
          },
          {
            // E7-02 · El supervisor confirma o rechaza las dotaciones que piden los cajeros
            element: <RequireRoles allowed={CAJA_ROLES.confirmarDotacion} />,
            children: [{ path: '/caja/dotaciones', ...pagina(caja, (m) => <m.DotacionesPorConfirmarPage />) }],
          },
          {
            // E7-09 · El supervisor autoriza diferencias y confirma el efectivo que devuelven los cajeros
            element: <RequireRoles allowed={CAJA_ROLES.confirmarCierre} />,
            children: [{ path: '/caja/cierres', ...pagina(caja, (m) => <m.CierresPorConfirmarPage />) }],
          },
          {
            // E7-12 · Qué le falta a la agencia para cerrar el día (solo consulta)
            element: <RequireRoles allowed={CAJA_ROLES.finDeDia} />,
            children: [{ path: '/caja/fin-de-dia', ...pagina(caja, (m) => <m.FinDeDiaPage />) }],
          },
          {
            // E7-12 · Búsqueda de transacciones: el SUPERVISOR ve su agencia; AUDITOR, CONTADOR y ADMIN, las que tengan
            element: <RequireRoles allowed={TRANSACCIONES_ROLES} />,
            children: [{ path: '/transacciones', ...pagina(transacciones, (m) => <m.TransaccionesPage />) }],
          },
          {
            // Estática: React Router la prefiere a /cuentas/:idCuenta aunque se declare después
            element: <RequirePermiso permiso={PERMISOS.cuentasAbrir} />,
            children: [{ path: '/cuentas/abrir', ...pagina(cuenta, (m) => <m.AbrirCuentaPage />) }],
          },
          { path: '/reportes', ...pagina(reportes, (m) => <m.ReportesPage />) },
          // Estática: React Router la prefiere a /reportes/:codigo
          { path: '/reportes/historial', ...pagina(reportes, (m) => <m.HistorialReportesPage />) },
          { path: '/reportes/:codigo', ...pagina(reportes, (m) => <m.ReportesPage />) },
          // Módulo retirado: sus enlaces guardados vuelven al inicio
          { path: '/interbancarias/*', element: <Navigate to="/" replace /> },
          { path: '*', element: <PaginaNoEncontrada /> },
        ] }],
      },
    ],
  },
])
