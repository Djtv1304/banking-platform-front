import { CortePage } from '@/features/contabilidad/pages/CortePage'
import { RUTA_RECLASIFICACION } from '@/features/contabilidad/lib/reclasificacion'
import { SolicitudesClienteCredito } from '@/features/credito/SolicitudesClienteCredito'
import { LimitesOperacionPage, ParametrosPage, ParametroDetallePage } from '@/features/parametros'
import { PARAMETROS_ROLES } from '@/features/parametros/api/parametros.contract'
import { PlantillasPage } from '@/features/contabilidad/pages/PlantillasPage'
import { ImportarCatalogoPage } from '@/features/contabilidad/pages/ImportarCatalogoPage'
import { AprobacionesPage, DetalleAprobacionPage } from '@/features/aprobaciones'
import { createBrowserRouter, Navigate } from 'react-router'

import { DashboardLayout } from '@/app/layouts/DashboardLayout'
import { CLIENTES_ROLES, CUENTAS_ROLES, TARJETAS_ROLES, CREDITOS_ROLES, ORGANIZACION_ROLES, AUDITORIA_ROLES, LoginPage, PERMISOS } from '@/features/auth'
import { HomePage } from '@/features/dashboard'
import {
  AgenciasPage,
  DirectoriosAuditoriaPage,
  ROLES_MATRIZ_ORGANIZACION,
  DatosCooperativaPage,
  DetalleProductoPage,
  FichaSubProductoPage,
  ProductosPage,
  ProgramacionSubProductoPage,
  NumeracionSubProductoPage,
} from '@/features/organizacion'
import { TRANSACCIONES_ROLES, TransaccionesPage } from '@/features/transacciones'
import { CAJA_ROLES, CajasFisicasPage, CierresPorConfirmarPage, DepositoPage, DetalleCajaFisicaPage, DotacionesPorConfirmarPage, FinDeDiaPage, JornadasCajaPage, RetiroPage, TiposMovimientoCajaPage, TransferenciaPage, VentanillaPage } from '@/features/caja'
import { CATALOGOS_ROLES, CatalogosPage } from '@/features/catalogos'
import { DetalleUsuarioPage, UsuariosPage, ROLES_GESTION_USUARIOS, ROLES_USUARIO } from '@/features/usuarios'
import { FuncionesRolPage, RolesAccesosPage, ROLES_CONSULTA_ROLES } from '@/features/seguridad'
import { getRoleNavigation } from '@/app/navigation/navigation'
import { AtmPage, SimuladorAtmPage } from '@/features/atm'
import { BOVEDA_ROLES, BovedasPage, DetalleBovedaPage, DetalleSolicitudPage } from '@/features/boveda'
import { BuscarClientesPage, FichaClientePage, RegistrarClientePage, RetornoBusquedaClientes } from '@/features/clientes'
import { BuscarTarjetasPage, DetalleTarjetaPage, SolicitarTarjetaPage } from '@/features/tarjetas'
import { BuscarCuentasPage, CuposCuentaPage, DetalleCuentaPage, MovimientosCuentaPage } from '@/features/cuenta'
import { AbrirCuentaPage } from '@/features/cuenta'
import { AsientosPage, BalanceComprobacionPage, CONTABILIDAD_ROLES, ConAvisoApertura, CuentasProductoPage, FechaContablePage, LibroMayorPage, NuevoAsientoPage, PLANTILLAS_ROLES, PlanCuentasPage, TiposConceptosPage } from '@/features/contabilidad'
import { ALERTAS_ROLES, AlertasPage, BitacoraPage, DetalleEventoPage, IntegridadPage, TareasPage, TAREAS_ROLES } from '@/features/auditoria'
import { ReportesPage } from '@/features/reportes'
import { GuestOnly, RequireAuth, RequireMatriz, RequirePermiso, RequireProfile, RequireRoles } from '@/app/router/guards'
import { ErrorDePantalla, PaginaNoEncontrada } from '@/app/router/pantallas'
import { ROUTE_ACCESS } from '@/app/router/route-access'
import { ConfiguracionCreditoPage } from '@/features/credito'
import { RefinanciacionCredito } from '@/features/credito/RefinanciacionCredito'
import { AprobacionesCredito, DesembolsosCredito, InicioCredito } from '@/features/credito/AreaCredito'
import { SimuladorCredito } from '@/features/credito/SimuladorCredito'
import { PagosCredito } from '@/features/credito/PagosCredito'
import { SeguimientoCredito } from '@/features/credito/SeguimientoCredito'
import { ValidacionEvidenciaCredito } from '@/features/credito/ValidacionEvidenciaCredito'
import { Aviso } from '@/shared/ui'

export const router = createBrowserRouter([
  {
    element: <GuestOnly />,
    errorElement: <ErrorDePantalla completa />,
    children: [{ path: '/login', element: <LoginPage /> }],
  },
  {
    element: <RequireAuth />,
    errorElement: <ErrorDePantalla completa />,
    children: [
      // Simulador de ATM (HSM simulado): el permiso atm-simular lo acota a quien deba probarlo; el servidor
      // además rechaza estas rutas fuera de app_env=development (ver noDev en SimuladorAtmPage).
      {
        element: <RequirePermiso permiso={PERMISOS.atmSimular} />,
        children: [{ path: '/atm-simulador', element: <SimuladorAtmPage /> }],
      },
      {
        element: <DashboardLayout />,
        // El fallo de una pantalla no se lleva el menú
        children: [{ errorElement: <ErrorDePantalla />, children: [
          { path: '/', element: <HomePage /> },
          { element: <RequireRoles allowed={PARAMETROS_ROLES} />, children: [
            { path: '/parametros', element: <ParametrosPage /> },
            { path: '/parametros/:clave', element: <ParametroDetallePage /> },
            { path: '/parametros/limites-operacion', element: <LimitesOperacionPage /> },
            { path: '/parametros/comisiones', element: <Navigate to="/productos" replace /> },
          ] },
          { element: <RequireRoles allowed={['ADMIN']} permisoAlternativo={PERMISOS.corteAcceder} />, children: [
            { element: <RequireMatriz />, children: [
              { path: RUTA_RECLASIFICACION, element: <CortePage /> },
              { path: '/contabilidad/cortes-e201', element: <Navigate to={RUTA_RECLASIFICACION} replace /> },
            ] },
          ] },
          // Consultan CONTADOR, ADMIN, SUPERVISOR y AUDITOR; editar se decide dentro de la página
          { element: <RequireRoles allowed={PLANTILLAS_ROLES.consultar} />, children: [
            { element: <RequireMatriz />, children: [
              { path: '/contabilidad/plantillas', element: <PlantillasPage /> },
              { path: '/contabilidad/tipos-conceptos', element: <TiposConceptosPage /> },
            ] },
          ] },
          { path: '/aprobaciones', element: <AprobacionesPage /> },
          { path: '/aprobaciones/:idSolicitud', element: <DetalleAprobacionPage /> },
          {
            element: <RequireRoles allowed={AUDITORIA_ROLES} />,
            children: [{ element: <RequireMatriz />, children: [
              { path: '/auditoria', element: <BitacoraPage /> },
              { path: '/auditoria/eventos/:idEvento', element: <DetalleEventoPage /> },
              { path: '/auditoria/integridad', element: <IntegridadPage /> },
            ] }],
          },
          {
            element: <RequireRoles allowed={ALERTAS_ROLES} />,
            children: [{ element: <RequireMatriz />, children: [{ path: '/auditoria/alertas', element: <AlertasPage /> }] }],
          },
          {
            element: <RequireRoles allowed={TAREAS_ROLES} />,
            children: [{ path: '/sistema/tareas', element: <TareasPage /> }],
          },
          {
            element: <RequireRoles allowed={ORGANIZACION_ROLES.entidad} />,
            children: [{ path: '/organizacion/entidad', element: <DatosCooperativaPage /> }],
          },
          {
            element: <RequirePermiso permiso={PERMISOS.clientesEditar} />,
            children: [{ path: '/registrar-cliente', element: <RegistrarClientePage /> }],
          },
          {
            element: <RequirePermiso permiso={PERMISOS.tarjetasEmitir} />,
            children: [{ path: '/solicitar-tarjeta', element: <SolicitarTarjetaPage /> }],
          },
          {
            element: <RequireRoles allowed={CUENTAS_ROLES.consultar} />,
            children: [
              { path: '/cuentas', element: <BuscarCuentasPage /> },
              { path: '/cuentas/:idCuenta', element: <DetalleCuentaPage /> },
            ],
          },
          {
            element: <RequireRoles allowed={CUENTAS_ROLES.rutaCupos} />,
            children: [{ path: '/cuentas/:idCuenta/cupos', element: <CuposCuentaPage /> }],
          },
          {
            element: <RetornoBusquedaClientes />,
            children: [
              {
                element: <RequireRoles allowed={CLIENTES_ROLES.consultar} />,
                children: [{ path: '/clientes-busqueda', element: <BuscarClientesPage /> }],
              },
              {
                element: <RequireRoles allowed={CLIENTES_ROLES.ficha} />,
                children: [{ path: '/clientes-busqueda/:idCliente', element: <FichaClientePage /> }],
              },
            ],
          },
          {
            element: <RequireRoles allowed={CUENTAS_ROLES.movimientos} />,
            children: [{ path: '/cuentas/:idCuenta/movimientos', element: <MovimientosCuentaPage /> }],
          },
          {
            element: <RequireRoles allowed={TARJETAS_ROLES.consultar} />,
            children: [
              { path: '/tarjetas', element: <BuscarTarjetasPage /> },
              { path: '/tarjetas/:idTarjeta', element: <DetalleTarjetaPage /> },
            ],
          },
          {
            element: <RequireRoles allowed={CREDITOS_ROLES.consultar} />,
            children: [
              { path: '/creditos/configuracion', element: <ConfiguracionCreditoPage /> },
              { path: '/creditos/simulador', element: <SimuladorCredito /> },
              { path: '/creditos/solicitudes', element: <BuscarClientesPage modo="solicitudes" /> },
              { path: '/creditos/solicitudes/:idCliente', element: <SolicitudesClienteCredito /> },
            ],
          },
          {
            element: <RequireRoles allowed={CREDITOS_ROLES.modulo} />,
            children: [{ path: '/creditos', element: <InicioCredito /> }],
          },
          {
            element: <RequireRoles allowed={CREDITOS_ROLES.revision} />,
            children: [{ path: '/creditos/aprobaciones', element: <AprobacionesCredito /> }],
          },
          {
            element: <RequireRoles allowed={CREDITOS_ROLES.desembolso} />,
            children: [{
              element: <RequirePermiso permiso={PERMISOS.creditosDesembolsar} />,
              children: [{ path: '/creditos/desembolsos', element: <DesembolsosCredito /> }],
            }],
          },
          {
            element: <RequireRoles allowed={CREDITOS_ROLES.pagarCuota} />,
            children: [{
              element: <RequirePermiso permiso={PERMISOS.creditosCobrar} />,
              children: [{ path: '/creditos/cobros', element: <PagosCredito /> }],
            }],
          },
          {
            element: <RequireRoles allowed={CREDITOS_ROLES.seguimiento} />,
            children: [{ path: '/creditos/seguimiento', element: <SeguimientoCredito /> }],
          },
          {
            element: <RequirePermiso permiso={PERMISOS.creditosRefinanciar} />,
            children: [{ path: '/creditos/refinanciaciones', element: <RefinanciacionCredito /> }],
          },
          {
            element: <RequireRoles allowed={CREDITOS_ROLES.validarEvidencia} />,
            children: [{
              element: <RequirePermiso permiso={PERMISOS.creditosValidarEvidencia} />,
              children: [{ path: '/creditos/evidencias', element: <ValidacionEvidenciaCredito /> }],
            }],
          },
          {
            element: <RequireRoles allowed={ORGANIZACION_ROLES.agencias} sinAcceso={<Aviso tono="error">No tienes permiso para administrar agencias.</Aviso>} />,
            children: [{ path: '/organizacion/agencias', element: <AgenciasPage /> }],
          },
          {
            element: <RequireRoles allowed={ROLES_MATRIZ_ORGANIZACION} permisoAlternativo={PERMISOS.organizacionExportar} />,
            children: [
              { path: '/organizacion/directorios', element: <DirectoriosAuditoriaPage /> },
              { path: '/organizacion/historial-parametros', element: <ParametrosPage auditoria /> },
              { path: '/organizacion/historial-parametros/:clave', element: <ParametroDetallePage auditoria /> },
            ],
          },
          {
            // La URL directa respeta los mismos roles que el menú; las acciones son solo de ADMIN
            element: <RequirePermiso permiso={PERMISOS.productosConsultar} />,
            children: [
              { path: '/productos', element: <ProductosPage /> },
              { path: '/productos/:idProducto', element: <DetalleProductoPage /> },
              { path: '/productos/subproductos/:idSubProducto/ficha', element: <FichaSubProductoPage /> },
              { path: '/productos/subproductos/:idSubProducto/condiciones', element: <ProgramacionSubProductoPage /> },
              { path: '/productos/subproductos/:idSubProducto/numeracion', element: <NumeracionSubProductoPage /> },
            ],
          },
          {
            element: <RequireRoles allowed={CATALOGOS_ROLES.consultar} />,
            children: [{ path: '/catalogos', element: <CatalogosPage /> }],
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
                  { path: '/contabilidad', element: <PlanCuentasPage /> },
                  { path: '/contabilidad/importar-catalogo', element: <ImportarCatalogoPage /> },
                  // Asignar exige con-cuenta-editar
                  { path: '/contabilidad/cuentas-producto', element: <CuentasProductoPage /> },
                  // E4-05: fecha contable y feriados; E4-06: cierre diario (el SUPERVISOR también los gestiona)
                  { path: '/contabilidad/fecha-contable', element: <FechaContablePage /> },
                ],
              },
              {
                // E4-02: libro mayor (CON08Mayor) y balance (CON09Balance), también el SUPERVISOR
                element: <RequireRoles allowed={CONTABILIDAD_ROLES.libros} />,
                children: [
                  { path: '/contabilidad/mayor', element: <LibroMayorPage /> },
                  { path: '/contabilidad/balance-comprobacion', element: <BalanceComprobacionPage /> },
                ],
              },
              {
                // CON-04 y demás consultas contables: CONTADOR, AUDITOR y ADMIN
                element: <RequireRoles allowed={CONTABILIDAD_ROLES.consultar} />,
                children: [
                  // CON-04: mismos roles que el plan de cuentas, solo consulta
                  { path: '/contabilidad/asientos', element: <AsientosPage /> },
                  {
                    // E4-04: registrar asientos manuales (CONTADOR, ADMIN y SUPERVISOR, o la función contabilidad.asientos.registrar)
                    element: <RequireRoles allowed={CONTABILIDAD_ROLES.asientosManuales} />,
                    children: [
                      { path: '/contabilidad/asientos/nuevo', element: <NuevoAsientoPage /> },
                      { path: '/contabilidad/asientos/:idAsiento/editar', element: <NuevoAsientoPage /> },
                    ],
                  },
                ],
              },
            ] }] }],
          },
          {
            element: <RequireRoles allowed={ROLES_GESTION_USUARIOS} />,
            children: [
              { path: '/usuarios', element: <UsuariosPage /> },
              { path: '/usuarios/:idUsuario', element: <DetalleUsuarioPage /> },
            ],
          },
          {
            element: <RequireRoles allowed={ROLES_CONSULTA_ROLES} />,
            children: [
              { path: '/seguridad/roles', element: <RolesAccesosPage roles={ROLES_USUARIO} seccionesParaRol={getRoleNavigation} /> },
              { path: '/seguridad/pestanas', element: <FuncionesRolPage /> },
            ],
          },
          {
            // Caja · tipos de movimiento (antes en Catálogos)
            element: <RequireRoles allowed={CATALOGOS_ROLES.consultar} />,
            children: [{ path: '/caja/tipos-movimiento', element: <TiposMovimientoCajaPage /> }],
          },
          {
            // ATM10 a ATM17: cada pestaña se muestra según el permiso atm-*
            element: <RequirePermiso permiso={PERMISOS.atmConsultar} />,
            children: [
              { path: '/atm', element: <AtmPage /> },
              { path: '/cajeros', element: <Navigate to="/atm" replace /> },
            ],
          },
          {
            // BOV-01 a BOV-06: cada bloque y acción de la página se muestra según el rol exacto
            element: <RequireRoles allowed={BOVEDA_ROLES.acceso} />,
            children: [
              { path: '/bovedas', element: <BovedasPage /> },
              { path: '/bovedas/:idBoveda', element: <DetalleBovedaPage /> },
              { path: '/bovedas/solicitudes/:idSolicitud', element: <DetalleSolicitudPage /> },
            ],
          },
          {
            // E7-02 · CAJ-03 y CAJ-04: la jornada propia es solo del CAJERO
            element: <RequireRoles allowed={CAJA_ROLES.ventanilla} />,
            children: [
              { path: '/caja', element: <VentanillaPage /> },
              { path: '/caja/depositos', element: <DepositoPage /> },
              { path: '/caja/aportes', element: <DepositoPage aporte /> },
              { path: '/caja/retiros', element: <RetiroPage /> },
              { path: '/caja/transferencias', element: <TransferenciaPage /> },
            ],
          },
          {
            element: <RequireRoles allowed={CAJA_ROLES.cajasFisicas} />,
            children: [
              { path: '/caja/cajas-fisicas', element: <CajasFisicasPage /> },
              { path: '/caja/cajas-fisicas/:idCajaFisica', element: <DetalleCajaFisicaPage /> },
            ],
          },
          {
            element: <RequireRoles allowed={CAJA_ROLES.jornadas} />,
            children: [{ path: '/caja/jornadas', element: <JornadasCajaPage /> }],
          },
          {
            // E7-02 · El supervisor confirma o rechaza las dotaciones que piden los cajeros
            element: <RequireRoles allowed={CAJA_ROLES.confirmarDotacion} />,
            children: [{ path: '/caja/dotaciones', element: <DotacionesPorConfirmarPage /> }],
          },
          {
            // E7-09 · El supervisor autoriza diferencias y confirma el efectivo que devuelven los cajeros
            element: <RequireRoles allowed={CAJA_ROLES.confirmarCierre} />,
            children: [{ path: '/caja/cierres', element: <CierresPorConfirmarPage /> }],
          },
          {
            // E7-12 · Qué le falta a la agencia para cerrar el día (solo consulta)
            element: <RequireRoles allowed={CAJA_ROLES.finDeDia} />,
            children: [{ path: '/caja/fin-de-dia', element: <FinDeDiaPage /> }],
          },
          {
            // E7-12 · Búsqueda de transacciones: el SUPERVISOR ve su agencia; AUDITOR, CONTADOR y ADMIN, las que tengan
            element: <RequireRoles allowed={TRANSACCIONES_ROLES} />,
            children: [{ path: '/transacciones', element: <TransaccionesPage /> }],
          },
          {
            // Estática: React Router la prefiere a /cuentas/:idCuenta aunque se declare después
            element: <RequirePermiso permiso={PERMISOS.cuentasAbrir} />,
            children: [{ path: '/cuentas/abrir', element: <AbrirCuentaPage /> }],
          },
          { path: '/reportes', element: <ReportesPage /> },
          { path: '/reportes/:codigo', element: <ReportesPage /> },
          // Módulo retirado: sus enlaces guardados vuelven al inicio
          { path: '/interbancarias/*', element: <Navigate to="/" replace /> },
          { path: '*', element: <PaginaNoEncontrada /> },
        ] }],
      },
    ],
  },
])
