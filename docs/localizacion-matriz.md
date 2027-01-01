> **Estado actual local:** ver [cierre consolidado](localizacion-cierre.md): 2183 pruebas unitarias y 120 escenarios Chrome aprobados, sin omisiones. Las filas iniciales conservan el historial; PENDIENTE en ese inventario antiguo no acredita una deuda actual ni convierte cada archivo, wrapper o variante en un requisito adicional. La síntesis actual y los informes por bloques prevalecen para este cierre. Ninguna publicación de este conjunto está autorizada.

> **Referencia histórica del recorte del PR #338 (17/12/2026):** esta matriz conserva el inventario y las pruebas históricas del checkout de localización. Los cierres siguientes no equivalen a validar automáticamente el recorte integrado sobre develop. El estado de integración, base y pruebas actuales se registra en [localizacion-pr.md](localizacion-pr.md). Productos, Caja, Bóveda, Crédito y pantallas contables quedan fuera de este PR; sus registros históricos no declaran cobertura publicada.
# Matriz de localización ES/EN

Inventario inicial generado de `src/app/router/router.tsx` y archivos TSX que usan `Dialog` o `AlertDialog`. **PENDIENTE** significa que no se ha acreditado cobertura funcional completa ni prueba de cambio ES→EN→ES. La presencia en esta lista no constituye verificación. Un archivo puede contener varios diálogos. Cada título, acción de apertura y escenario debe identificarse durante la revisión; faltan portales y diálogos con otros nombres.

Estados: IMPLEMENTADO = intervención hecha, pendiente de verificación funcional completa; VERIFICADO = escenario documentado con evidencia; PENDIENTE = sin evidencia suficiente.

## Síntesis del cierre actual

- Administración, seguridad, organización, parámetros y aprobaciones: informes individuales más remates y validación global del [cierre](localizacion-cierre.md).
- Clientes: registro, consulta y ficha, incluyendo riesgo, datos de contacto, documentos, relaciones, estado, historial, situación financiera e indicador de productos; se conservan entradas y detalles externos.
- [Productos](localizacion-productos.md), [Ventanilla](localizacion-ventanilla.md), [Caja administrativa](localizacion-caja-admin.md), [Bóveda](localizacion-boveda.md), [Cuentas](localizacion-cuentas.md), [Tarjetas](localizacion-tarjetas.md), [Crédito](localizacion-credito.md) y [Contabilidad](localizacion-contabilidad.md).
- [Transacciones](localizacion-transacciones.md), [ATM](localizacion-atm.md), [Auditoría](localizacion-auditoria.md), [Tareas](localizacion-tareas.md) y [Reportes](localizacion-reportes.md).
- Inicio, acceso, navegación y compartidos: revisión de fuente, [selector aprobado](selector-idioma.md) y pruebas del [conjunto](localizacion-cierre.md). Las verificaciones son representativas, no una certificación de todas las combinaciones posibles.

## Inventario histórico de rutas


| Ruta | Estado | Evidencia |
|---|---|---|
| `/login` | Localizado; revisión de fuente y selector compartido | [Cierre local](localizacion-cierre.md) · Sin autenticar WorkOS real |
| `/` | Localizado; revisión de fuente y componentes compartidos | [Cierre local](localizacion-cierre.md) · Ver límites de cobertura representativa |
| `/parametros` | CERRADO funcional local (simulado), 2026-12-15 | [Informe Parámetros](localizacion-parametros.md): agencia, filtros y borrador preservados ES→EN→ES; historial de solo lectura |
| `/parametros/:clave` | CERRADO funcional local (simulado), 2026-12-15 | [Informe Parámetros](localizacion-parametros.md): agencia, filtros y borrador preservados ES→EN→ES; historial de solo lectura |
| `/parametros/comisiones` | REDIRECCIÓN, sin interfaz propia | Router redirige a Productos; no es una pantalla adicional de este cierre |
| `/parametros/series-indices` | VERIFICADO EN RECORRIDO (simulado), 2026-12-29 | [`calendario-series.spec.ts`](../e2e/calendario-series.spec.ts): ADMIN en la Matriz crea la serie en español; SUPERVISOR la consulta en inglés; nombre, código y fuente propios sin traducir. La serie oficial (alta, insignia y aviso) se recorre en español |
| `/parametros/series-indices/:codigo` | VERIFICADO EN RECORRIDO (simulado), 2026-12-29 | [`calendario-series.spec.ts`](../e2e/calendario-series.spec.ts): carga, reemplazo confirmado e historial en español; consulta en inglés; fechas y valores con el formato del idioma |
| `/contabilidad/plantillas` | Implementada y revisada; Chrome representativo aprobado | [Contabilidad: alcance y evidencia](localizacion-contabilidad.md) |
| `/organizacion/agencias/autorizaciones` | Textos propios en catálogo ES/EN, 2026-12-29 | Escenario simulado de alta en `e2e/agencias.spec.ts`; sin recorrido ES→EN→ES en navegador |
| `/aprobaciones` | CERRADO funcional local (simulado), 2026-12-16 | [Informe Aprobaciones](localizacion-aprobaciones.md): filtros/página, solicitud y motivo preservados; aprobar/rechazar/cancelar e historial ES→EN→ES |
| `/aprobaciones/:idSolicitud` | CERRADO funcional local (simulado), 2026-12-16 | [Informe Aprobaciones](localizacion-aprobaciones.md): filtros/página, solicitud y motivo preservados; aprobar/rechazar/cancelar e historial ES→EN→ES |
| `/auditoria` | ES/EN local · 46 pruebas focales · Chrome 3 escenarios aprobados | Filtros y búsquedas. [Pruebas y límites](localizacion-auditoria.md) |
| `/auditoria/eventos/:idEvento` | ES/EN local · 46 pruebas focales · Chrome 3 escenarios aprobados | Detalle, estados, descripción y códigos desconocidos. SSR ES/EN verificado. [Pruebas y límites](localizacion-auditoria.md) |
| `/auditoria/integridad` | ES/EN local · 46 pruebas focales · Chrome 3 escenarios aprobados | Rango, validación y resultados. [Pruebas y límites](localizacion-auditoria.md) |
| `/auditoria/alertas` | ES/EN local · 46 pruebas focales · Chrome 3 escenarios aprobados | Bandeja, detalle y reglas. [Pruebas y límites](localizacion-auditoria.md) |
| `/sistema/tareas` | ES/EN local · 26 pruebas focales · Chrome 1 escenario aprobado | [Tareas](localizacion-tareas.md) · Monitor, horario e historial. |
| `/notificaciones/plantillas` | IMPLEMENTADO, 2026-12-29 | Pruebas unitarias ES/EN y recorrido simulado en navegador |
| `/notificaciones/preferencias` | IMPLEMENTADO, 2026-12-29 | Pruebas unitarias ES/EN y recorrido simulado en navegador |
| `/notificaciones` | IMPLEMENTADO, 2026-12-28 | Pruebas unitarias ES/EN; pendiente la verificación en navegador |
| `/alertas-gestion` | VERIFICADO EN RECORRIDO (simulado, Firefox), 2026-12-29 | [`localizacion-alertas-gestion.spec.ts`](../e2e/localizacion-alertas-gestion.spec.ts): bandeja, detalle, tomar, atender, reasignar y reglas en español; bandeja y reglas en inglés. La descripción del objeto (cuenta, bóveda, caja) y los nombres llegan del servidor en español |
| `/organizacion/entidad` | CERRADO funcional local (simulado), 2026-12-15 | [Informe Entidad](localizacion-entidad.md): ficha, alta/edición y confirmación de descarte ES→EN→ES; datos y borrador preservados |
| `/plataforma/entidades` | IMPLEMENTADO, 2026-12-25 | Pruebas unitarias; pendiente la verificación ES→EN→ES en navegador |
| `/plataforma/entidades/alta` | IMPLEMENTADO, 2026-12-28 | Pruebas unitarias; pendiente la verificación ES→EN→ES en navegador |
| `/registrar-cliente` | CERRADO local representativo (simulado) | [Registro de clientes](localizacion-registro-clientes.md): tipos, build, lint, 75 focales y dos Chrome ES→EN→ES aprobados, borradores y valores propios conservados |
| `/solicitar-tarjeta` | IMPLEMENTADO y VERIFICADO en recorrido simulado | [Tarjetas](localizacion-tarjetas.md) |
| `/cuentas` | IMPLEMENTADO y VERIFICADO localmente (recorrido representativo) | [Cuentas](localizacion-cuentas.md), `e2e/localizacion-cuentas.spec.ts` |
| `/cuentas/:idCuenta` | IMPLEMENTADO y VERIFICADO localmente (recorrido representativo) | [Cuentas](localizacion-cuentas.md), `e2e/localizacion-cuentas.spec.ts` |
| `/cuentas/:idCuenta/cupos` | IMPLEMENTADO y VERIFICADO localmente (recorrido representativo) | [Cuentas](localizacion-cuentas.md), `e2e/localizacion-cuentas.spec.ts` |
| `/clientes-busqueda` | CERRADO funcional local del corte (simulado), 2026-12-16 | [Informe Clientes consulta](localizacion-clientes-consulta.md): filtros/orden/página y retorno desde ficha ES→EN→ES |
| `/clientes-busqueda/:idCliente` | DATOS GENERALES, RIESGO, DIRECCIONES, CORREOS/VERIFICACIÓN, DOCUMENTOS/ARCHIVOS, RELACIONADOS, ESTADO/REINCORPORACIÓN E HISTORIAL CERRADOS local (simulado); demás áreas pendientes | [Datos generales](localizacion-clientes-consulta.md), [Riesgo](localizacion-clientes-riesgo.md), [Direcciones](localizacion-clientes-direcciones.md) , [Correos/verificación](localizacion-clientes-correos.md) [Documentos/archivos](localizacion-clientes-archivos.md) y [Relaciones/tutores/representantes](localizacion-clientes-relaciones.md) y [Estado/reincorporación](localizacion-clientes-estado.md) y [Historial](localizacion-clientes-historial.md): cierres separados; no se declara cerrada toda la ficha |
| `/cuentas/:idCuenta/movimientos` | IMPLEMENTADO y VERIFICADO localmente (recorrido representativo) | [Cuentas](localizacion-cuentas.md), `e2e/localizacion-cuentas.spec.ts` |
| `/tarjetas` | IMPLEMENTADO y VERIFICADO en recorrido simulado | [Tarjetas](localizacion-tarjetas.md) |
| `/tarjetas/:idTarjeta` | IMPLEMENTADO y VERIFICADO en recorrido simulado | [Tarjetas](localizacion-tarjetas.md) |
| `/creditos` | Implementada y revisada; Chrome representativo | [Crédito: alcance y pruebas](localizacion-credito.md) |
| `/creditos/cobros` | Implementada y revisada; Chrome representativo | [Crédito: alcance y pruebas](localizacion-credito.md) |
| `/creditos/seguimiento` | Implementada y revisada; Chrome representativo | [Crédito: alcance y pruebas](localizacion-credito.md) |
| `/creditos/evidencias` | Implementada y revisada; Chrome representativo | [Crédito: alcance y pruebas](localizacion-credito.md) |
| `/organizacion/agencias` | CERRADO funcional local (simulado), 2026-12-15 | [Evidencia Agencias](localizacion-agencias.md): filtros, alta/edición, estado y bóvedas ES→EN→ES; borrador preservado |
| `/organizacion/directorios` | CERRADO funcional local (simulado), 2026-12-15 | [Informe Directorios](localizacion-directorios.md): agencias/usuarios, filtros aplicados y borrador, orden/página, restauración y CSV; Chrome ES→EN→ES |
| `/organizacion/historial-parametros` | CERRADO funcional local (simulado), 2026-12-15 | [Informe Parámetros](localizacion-parametros.md): agencia, filtros y borrador preservados ES→EN→ES; historial de solo lectura |
| `/organizacion/historial-parametros/:clave` | CERRADO funcional local (simulado), 2026-12-15 | [Informe Parámetros](localizacion-parametros.md): agencia, filtros y borrador preservados ES→EN→ES; historial de solo lectura |
| `/productos` | VERIFICADO EN RECORRIDO (simulado) | Chrome ES/EN/ES, encabezado antes de abrir modales y simulación de estado abierto cuando aplica; base 331bf0d7. Búsqueda, filtro, catálogo de tipos, borrador y validación. [Evidencia](localizacion-productos.md) |
| `/productos/:idProducto` | VERIFICADO EN RECORRIDO (simulado) | Chrome ES/EN/ES, encabezado antes de abrir modales y simulación de estado abierto cuando aplica; base 331bf0d7. Alta de modelo de aportaciones y parámetros del borrador. [Evidencia](localizacion-productos.md) |
| `/productos/subproductos/:idSubProducto/ficha` | VERIFICADO EN RECORRIDO (simulado) | Chrome ES/EN/ES, encabezado antes de abrir modales y simulación de estado abierto cuando aplica; base 331bf0d7. Elegibilidad, ficha y nombre propio. [Evidencia](localizacion-productos.md) |
| `/productos/subproductos/:idSubProducto/condiciones` | VERIFICADO EN RECORRIDO (simulado) | Chrome ES/EN/ES, encabezado antes de abrir modales y simulación de estado abierto cuando aplica; base 331bf0d7. Programación, configuración y acceso de solo lectura. [Evidencia](localizacion-productos.md) Pestaña Calendario, 2026-12-29: [`calendario-series.spec.ts`](../e2e/calendario-series.spec.ts) |
| `/productos/subproductos/:idSubProducto/numeracion` | VERIFICADO EN RECORRIDO (simulado) | Chrome ES/EN/ES, encabezado antes de abrir modales y simulación de estado abierto cuando aplica; base 331bf0d7. Prefijo y ejemplo simulado. [Evidencia](localizacion-productos.md) |
| `/catalogos` | PENDIENTE | `src/app/router/router.tsx` |
| `/contabilidad` | Implementada y revisada; Chrome representativo aprobado | [Contabilidad: alcance y evidencia](localizacion-contabilidad.md) |
| `/contabilidad/importar-catalogo` | Implementada y revisada; Chrome representativo aprobado | [Contabilidad: alcance y evidencia](localizacion-contabilidad.md) |
| `/contabilidad/cuentas-producto` | Implementada y revisada; Chrome representativo aprobado | [Contabilidad: alcance y evidencia](localizacion-contabilidad.md) |
| `/contabilidad/fecha-contable` | Implementada y revisada; Chrome representativo aprobado | [Contabilidad: alcance y evidencia](localizacion-contabilidad.md) |
| `/contabilidad/mayor` | Implementada y revisada; Chrome representativo aprobado | [Contabilidad: alcance y evidencia](localizacion-contabilidad.md) |
| `/contabilidad/balance-comprobacion` | Implementada y revisada; Chrome representativo aprobado | [Contabilidad: alcance y evidencia](localizacion-contabilidad.md) |
| `/contabilidad/asientos` | Implementada y revisada; Chrome representativo aprobado | [Contabilidad: alcance y evidencia](localizacion-contabilidad.md) |
| `/contabilidad/asientos/nuevo` | Implementada y revisada; Chrome representativo aprobado | [Contabilidad: alcance y evidencia](localizacion-contabilidad.md) |
| `/contabilidad/asientos/:idAsiento/editar` | Implementada y revisada; Chrome representativo aprobado | [Contabilidad: alcance y evidencia](localizacion-contabilidad.md) |
| `/usuarios` | PENDIENTE | `src/app/router/router.tsx` |
| `/usuarios/:idUsuario` | PENDIENTE | `src/app/router/router.tsx` |
| `/seguridad/roles` | CERRADO funcional local (simulado) | [Seguridad: evidencia](localizacion-seguridad.md); consulta clásica y por funciones, Chrome ES→EN→ES |
| `/seguridad/pestanas` | CERRADO funcional local (simulado) | [Seguridad: evidencia](localizacion-seguridad.md); rol, filtro, permisos, motivo y confirmación abiertos ES→EN→ES |
| `/caja/tipos-movimiento` | PENDIENTE | `src/app/router/router.tsx` |
| `/cajeros` · `/atm` · `/atm-simulador` | ES/EN local · 62 casos focales · Chrome 2 escenarios aprobados | [Cajeros y simulador](localizacion-atm.md) |
| `/bovedas` | IMPLEMENTADO y VERIFICADO localmente (recorrido representativo) | [Bóveda](localizacion-boveda.md), `e2e/localizacion-boveda.spec.ts` |
| `/bovedas/:idBoveda` | IMPLEMENTADO y VERIFICADO localmente (recorrido representativo) | [Bóveda](localizacion-boveda.md), `e2e/localizacion-boveda.spec.ts` |
| `/bovedas/solicitudes/:idSolicitud` | IMPLEMENTADO y VERIFICADO localmente (recorrido representativo) | [Bóveda](localizacion-boveda.md), `e2e/localizacion-boveda.spec.ts` |
| `/caja` | PENDIENTE | `src/app/router/router.tsx` |
| `/caja/depositos` | PENDIENTE | `src/app/router/router.tsx` |
| `/caja/retiros` | PENDIENTE | `src/app/router/router.tsx` |
| `/caja/dotaciones` | PENDIENTE | `src/app/router/router.tsx` |
| `/caja/cierres` | PENDIENTE | `src/app/router/router.tsx` |
| `/transacciones` | ES/EN local · 49 pruebas focales · Chrome 1 escenario aprobado | [Consulta, detalle y reverso](localizacion-transacciones.md) |
| `/cuentas/abrir` | IMPLEMENTADO y VERIFICADO localmente (recorrido representativo) | [Cuentas](localizacion-cuentas.md), `e2e/localizacion-cuentas.spec.ts` |
| `/reportes` | ES/EN local · 30 pruebas focales · Chrome 1 escenario aprobado | [Reportes](localizacion-reportes.md) · Nueve definiciones y valores base acreditados. |
| `/reportes/:codigo` | ES/EN local · 30 pruebas focales · Chrome 1 escenario aprobado | [Reportes](localizacion-reportes.md) · Nueve definiciones y valores base acreditados. |
| `*` | PENDIENTE | `src/app/router/router.tsx` |

## Diálogos con JSX directo

| Archivo | Estado | Evidencia y pendiente |
|---|---|---|
| `src/features/aprobaciones/pages/DetalleAprobacionPage.tsx` | CERRADO funcional local (simulado) | Tres diálogos de decisión y validación exacta ES/EN, flags conservados; ver informe Aprobaciones |
| `src/features/alertas-gestion/components/BandejaAlertas.tsx` | ES/EN en catálogo · recorrido simulado en español | Detalle de la alerta con historial, atender y reasignar. |
| `src/features/alertas-gestion/components/DialogoRegla.tsx` | ES/EN en catálogo · recorrido simulado en español | Edición de una regla, validaciones y regla sin fuente de datos. |
| `src/features/auditoria/pages/AlertasPage.tsx` | ES/EN local · 46 pruebas focales · Chrome 3 escenarios aprobados | Revisión de alertas y edición de regla. [Pruebas y límites](localizacion-auditoria.md) |
| `src/features/auth/components/AvisoInactividad.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/auth/components/SignupCard.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/boveda/components/operaciones/DialogoOperacion.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/caja/components/SolicitarDotacionDialog.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/catalogos/components/ComisionDialog.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/catalogos/components/ConfirmacionDialog.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/catalogos/components/EditarRegistroDialog.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/catalogos/components/NuevaTasaDialog.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/clientes/components/ArchivosCliente.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/clientes/components/DialogoFicha.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/clientes/components/DocumentosCliente.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/clientes/components/EvaluacionRiesgoForm.tsx` | CERRADO Riesgo autónomo local (simulado), 2026-12-16 | PEP/antecedentes/observaciones y confirmación anidada ES→EN→ES; alta/reincorporación fuera de esta prueba |
| `src/features/clientes/components/GestionCliente.tsx` | EDICIÓN general verificada local; estado/historial fuera | Diálogo de edición, dos borradores independientes, error externo y éxito simulados ES/EN; ver informe Clientes consulta |
| `src/features/clientes/components/GestionDirecciones.tsx` | CERRADO funcional local (simulado), 2026-12-16 | [Informe Direcciones](localizacion-clientes-direcciones.md): listado, alta/edición, principal/retirada y consulta ES→EN→ES; borrador y máscaras conservados |
| `src/features/clientes/components/RegistroClienteWizard.tsx` | IMPLEMENTADO y VERIFICADO en recorrido representativo | [Registro](localizacion-registro-clientes.md): natural hasta evaluación, jurídica con borrador; modal usa simulación explícita de idioma, sin alta real; otros ramales revisados en fuente |
| `src/features/contabilidad/components/AsignarCuentaDialog.tsx` | IMPLEMENTACIÓN EN REVISIÓN | [Contabilidad](localizacion-contabilidad.md): Alcance, resumen y avisos localizados; metadatos sin traducir datos API |
| `src/features/contabilidad/components/ConfirmarCuentaDialog.tsx` | IMPLEMENTACIÓN EN REVISIÓN | [Contabilidad](localizacion-contabilidad.md): Títulos, botones y avisos reactivos; revisión de fuente |
| `src/features/contabilidad/components/DetalleAsientoDialog.tsx` | IMPLEMENTACIÓN EN REVISIÓN | [Contabilidad](localizacion-contabilidad.md): Etiquetas del detalle localizadas; revisión de fuente |
| `src/features/contabilidad/components/EditarNombreCuentaDialog.tsx` | IMPLEMENTACIÓN EN REVISIÓN | [Contabilidad](localizacion-contabilidad.md): Prueba de borrador y validación preparada para Chrome |
| `src/features/contabilidad/components/FeriadoDialog.tsx` | IMPLEMENTACIÓN EN REVISIÓN | [Contabilidad](localizacion-contabilidad.md): Fuente localizada, variante no recorrida en Chrome |
| `src/features/contabilidad/components/NuevaSubcuentaDialog.tsx` | IMPLEMENTACIÓN EN REVISIÓN | [Contabilidad](localizacion-contabilidad.md): Confirmación propia localizada y código preservado |
| `src/features/cuenta/components/CambiarEstadoCuenta.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/cuenta/components/ConfirmarAperturaDialog.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/cuenta/components/EditarCupoDialog.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/cuenta/components/HistorialCupoDialog.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/organizacion/components/AgenciaFormDialog.tsx` | CERRADO funcional local (simulado) | [Agencias: pruebas focalizadas](localizacion-agencias.md); estado y borradores conservados |
| `src/features/organizacion/components/BovedasAgenciaDialog.tsx` | CERRADO funcional local (simulado) | [Agencias: pruebas focalizadas](localizacion-agencias.md); estado y borradores conservados |
| `src/features/organizacion/components/CambiarEstadoAgenciaDialog.tsx` | CERRADO funcional local (simulado) | [Agencias: pruebas focalizadas](localizacion-agencias.md); estado y borradores conservados |
| `src/features/organizacion/components/CatalogosGrupo.tsx` | IMPLEMENTADO LOCAL | Catálogos incorporados. [Evidencia](localizacion-productos.md) |
| `src/features/organizacion/components/EntidadForm.tsx` | CERRADO funcional local (simulado) | Formulario inline, validación, aviso de guardado y diálogo de descarte; ver informe Entidad |
| `src/features/organizacion/components/HistorialSolicitudesProducto.tsx` | IMPLEMENTADO LOCAL | Filtros, estados y detalle del cambio. [Evidencia](localizacion-productos.md) |
| `src/features/organizacion/components/ParametrosSubProductoDialog.tsx` | VERIFICADO EN RECORRIDO (simulado) | Chrome ES/EN/ES, encabezado antes de abrir modales y simulación de estado abierto cuando aplica; base 331bf0d7. Apertura de parámetros del borrador. [Evidencia](localizacion-productos.md) |
| `src/features/organizacion/components/ProductoFormDialog.tsx` | VERIFICADO EN RECORRIDO (simulado) | Chrome ES/EN/ES, encabezado antes de abrir modales y simulación de estado abierto cuando aplica; base 331bf0d7. Alta conserva borrador y error de código. [Evidencia](localizacion-productos.md) |
| `src/features/organizacion/components/SubProductoFormDialog.tsx` | VERIFICADO EN RECORRIDO (simulado) | Chrome ES/EN/ES, encabezado antes de abrir modales y simulación de estado abierto cuando aplica; base 331bf0d7. Código APO001-STD y borrador. [Evidencia](localizacion-productos.md) |
| `src/features/organizacion/pages/ProductosPage.tsx` | VERIFICADO EN RECORRIDO (simulado) | Chrome ES/EN/ES, encabezado antes de abrir modales y simulación de estado abierto cuando aplica; base 331bf0d7. Consulta, filtros y diálogo de tipos. [Evidencia](localizacion-productos.md) |
| `src/features/organizacion/pages/ProgramacionSubProductoPage.tsx` | VERIFICADO EN RECORRIDO (simulado) | Chrome ES/EN/ES, encabezado antes de abrir modales y simulación de estado abierto cuando aplica; base 331bf0d7. Enlace, diálogo, edición simulada y modo lectura. [Evidencia](localizacion-productos.md) |
| `src/features/parametros/pages/ParametroDetallePage.tsx` | CERRADO funcional local (simulado) | Programación, validación exacta ES/EN, selección múltiple, cancelación e historial; ver informe Parámetros |
| `src/features/seguridad/pages/FuncionesRolPage.tsx` | CERRADO funcional local (simulado) | Véase cierre de Seguridad; permisos conservados, sin escrituras de negocio |
| `src/features/tarjetas/components/CambiarEstadoTarjetaDialog.tsx` | VERIFICADO en diálogo simulado, borrador ES→EN→ES | [Tarjetas](localizacion-tarjetas.md), pruebas focalizadas |
| `src/features/tarjetas/components/PinTarjeta.tsx` | IMPLEMENTADO y revisión estática/unitaria; sin recorrido Chrome propio | [Tarjetas](localizacion-tarjetas.md), pruebas focalizadas |
| `src/features/transacciones/components/DetalleTransaccionDialog.tsx` | ES/EN local · 49 pruebas focales · Chrome 1 escenario aprobado | [Consulta, detalle y reverso](localizacion-transacciones.md) |
| `src/features/usuarios/components/CrearUsuarioDialog.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/usuarios/components/detalle/CambiarAgenciaDialog.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/usuarios/components/detalle/CambiarEstadoDialog.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/usuarios/components/detalle/CambiarRolDialog.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/shared/ui/dialogo-confirmacion.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |

## Referencias indirectas, wrappers y otros consumidores

| Archivo | Estado | Evidencia y pendiente |
|---|---|---|
| `src/features/auditoria/pages/TareasPage.tsx` | ES/EN local · 26 pruebas focales · Chrome 1 escenario aprobado | [Tareas](localizacion-tareas.md) · Estado, reejecución y validaciones. |
| `src/features/boveda/components/operaciones/AprobarArqueoDialog.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/boveda/components/operaciones/RegistrarArqueoDialog.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/boveda/components/operaciones/ResolverNovedadDialog.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/boveda/components/operaciones/SolicitarMovimientoDialog.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/boveda/components/solicitudes/ConfirmarSolicitudDialog.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/boveda/components/solicitudes/ResolverSolicitudDialogs.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/boveda/pages/DetalleBovedaPage.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/boveda/pages/DetalleSolicitudPage.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/caja/components/CuadreJornada.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/caja/components/SolicitudesDotacion.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/caja/pages/CierresPorConfirmarPage.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/caja/pages/DotacionesPorConfirmarPage.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/catalogos/components/TablaCatalogo.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/clientes/components/FirmantesCliente.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/clientes/components/GestionRiesgo.tsx` | CERRADO funcional local (simulado), 2026-12-16 | [Informe Riesgo](localizacion-clientes-riesgo.md): consulta, historial, evaluación, solicitud y consulta limitada, reglas/permisos conservados |
| `src/features/clientes/components/RepresentacionCliente.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/clientes/components/TutorCliente.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/clientes/components/VinculosPersonalesCliente.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/contabilidad/components/AccionesAsiento.tsx` | IMPLEMENTACIÓN EN REVISIÓN | [Contabilidad](localizacion-contabilidad.md): Confirmaciones y errores de código propio localizados; prueba focal |
| `src/features/contabilidad/components/CierreDiario.tsx` | IMPLEMENTACIÓN EN REVISIÓN | [Contabilidad](localizacion-contabilidad.md): Tres estados en SSR y aviso de éxito preparado para Chrome |
| `src/features/contabilidad/components/FeriadosAnio.tsx` | IMPLEMENTACIÓN EN REVISIÓN | [Contabilidad](localizacion-contabilidad.md): Etiquetas localizadas; revisión de fuente |
| `src/features/contabilidad/pages/AsientosPage.tsx` | IMPLEMENTACIÓN EN REVISIÓN | [Contabilidad](localizacion-contabilidad.md): Listado, nota de exportación y acciones propias; prueba focal |
| `src/features/contabilidad/pages/CuentasProductoPage.tsx` | IMPLEMENTACIÓN EN REVISIÓN | [Contabilidad](localizacion-contabilidad.md): Resumen de cambios y avisos localizados; prueba focal |
| `src/features/contabilidad/pages/LibroMayorPage.tsx` | IMPLEMENTACIÓN EN REVISIÓN | [Contabilidad](localizacion-contabilidad.md): Consulta con datos simulados preparada para Chrome |
| `src/features/contabilidad/pages/PlanCuentasPage.tsx` | IMPLEMENTACIÓN EN REVISIÓN | [Contabilidad](localizacion-contabilidad.md): Plan, filtro y edición preparados para Chrome |
| `src/features/cuenta/components/AperturaCuentaForm.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/cuenta/components/CambioSubproductoDialog.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/cuenta/pages/CuposCuentaPage.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/cuenta/pages/DetalleCuentaPage.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/organizacion/pages/AgenciasPage.tsx` | CERRADO funcional local (simulado) | Listado, filtros y valores propios conservados; ver informe Agencias |
| `src/features/organizacion/pages/DetalleProductoPage.tsx` | VERIFICADO EN RECORRIDO (simulado) | Chrome ES/EN/ES, encabezado antes de abrir modales y simulación de estado abierto cuando aplica; base 331bf0d7. Acceso a parámetros, alta de modelo y ficha. [Evidencia](localizacion-productos.md) |
| `src/features/organizacion/pages/DirectoriosAuditoriaPage.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/tarjetas/components/AccionesTarjeta.tsx` | IMPLEMENTADO; bloqueo verificado, otras acciones revisión estática/unitaria | [Tarjetas](localizacion-tarjetas.md), pruebas focalizadas |
| `src/features/transacciones/pages/TransaccionesPage.tsx` | ES/EN local · 49 pruebas focales · Chrome 1 escenario aprobado | [Consulta, detalle y reverso](localizacion-transacciones.md) |
| `src/features/usuarios/components/detalle/AccesoUsuario.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/usuarios/components/detalle/RolYAgencia.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/features/usuarios/pages/UsuariosPage.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |
| `src/shared/ui/dialog.tsx` | PENDIENTE | Identificar títulos, acciones y escenarios; sin prueba registrada |

## Avance parcial y pruebas focalizadas

Registro 2026-12-09, Windows, rama local `feat/frontend-localizacion-completa-local`, base `26ba4dc`; cambios aún sin commit. Las entradas anteriores permanecen PENDIENTE hasta completar sus recorridos en navegador.

- Productos: `ProductosPage.tsx`, `CatalogosGrupo.tsx` y `base-values.ts` muestran en inglés nombres y descripciones de semillas solo si coinciden código y valor original de cada campo. Se conservan valores personalizados. El formulario de nuevo subproducto se verificó en el recorrido descrito abajo; otros diálogos de administración siguen limitados a español. La consulta no equivale a la ruta completa. `base-values.test.ts` comprueba coincidencias y excepciones. Fuente: migración de backend `202611291000_productos_grupos.up.sql`, `develop` local `66a42e52652b1f5a334e9371fb3fc39d5b08e872`. La procedencia de un valor reingresado idéntico no se puede distinguir por el contrato actual.
- Catálogos: encabezado y elementos de la tabla parcialmente localizados; Canales y su diálogo de edición se verificaron en el recorrido descrito abajo; otros descriptores, formularios y diálogos siguen pendientes. `CatalogosPage.test.tsx` pasa; no constituye prueba funcional bilingüe de la ruta.
- Clientes: `HistorialCliente.tsx` y `GestionRiesgo.tsx` parcialmente localizados. `GestionRiesgo.test.tsx` cubre renderizado en inglés de estados conocidos y preservación de observaciones/antecedentes. Quedan mensajes dinámicos, errores, fechas y comprobación en navegador de diálogos y edición.
- Catálogo: `language.test.ts` verifica claves, parámetros y preferencias; no prueba cobertura de pantallas. El 09/12, `GestionRiesgo.test.tsx` y `language.test.ts` pasaron 23 pruebas en dos archivos.
- Demo de consulta de Productos: `scripts/demo-localizacion.mjs`, datos y sesión simulados, sin escrituras de negocio ni conexión al backend. Instrucciones en la guía; verificada en navegador el 09/12/2026 con build local: ES → EN → ES sin recarga, filtro de búsqueda y estado conservados, semilla y personalización visibles. No cubre diálogos ni acredita la ruta completa.

Pendientes de aquel registro (2026-12-09; los cierres posteriores de Usuarios, Catálogos y Seguridad prevalecen): completar organización, clientes, parámetros y aprobaciones, incluidos diálogos y mensajes; mantener sus restricciones de idioma hasta lograr cobertura. La matriz no afirma cobertura de navegación, roles o integraciones a partir de pruebas de renderizado.

- Playwright con build local simulado: escenario de búsqueda y pestaña seleccionada de ficha, 1/1 aprobado el 09/12/2026 tras corregir el simulador de la consulta POST; no se escribieron datos de negocio.

## Recorridos prioritarios de la entrega local

| Recorrido | Estado y evidencia |
|---|---|
| Selector Español → English → Español | VERIFICADO EN RECORRIDO: revisión manual y Playwright en Chrome con build local `index-DHTveYle.js`; ES → EN → ES en ambos diálogos sin navegación, 2/2 pruebas aprobadas el 10/12/2026. |
| Productos: consulta y nuevo subproducto | VERIFICADO EN RECORRIDO: demo manual y Playwright con build `index-DHTveYle.js`; código inválido, borrador, validación, selección Ahorro/Savings y filtros conservados ES → EN → ES; cero escrituras. Otros diálogos quedan pendientes. |
| Catálogos: Canales, editar y conservar borrador/error | VERIFICADO EN RECORRIDO: demo manual y Playwright con build `index-DHTveYle.js`; nombre vacío, descripción exacta, validación y filtro conservados ES → EN → ES; cero escrituras. Fila y descriptor simulados. |

Las 66 rutas y el inventario previo se conservan como referencia para etapas posteriores; no son criterio de esta entrega de demostración. La integración del catálogo incluye diccionarios compartidos y avances locales previos de otras áreas; su presencia no acredita que esas áreas estén completas ni probadas en esta entrega.

Demo observada el 10/12/2026: [Canales](http://127.0.0.1:65000/catalogos?catalogo=canales) y [Productos](http://127.0.0.1:65000/productos?grupo=CTA), disponibles mientras siga activo el servidor local. Las escrituras de negocio reciben 405. La evidencia corresponde a esos recorridos, no a todos los catálogos ni a todos los diálogos.

## Estado consolidado de superficies visibles — 15 de diciembre de 2026

El inventario histórico anterior se conserva como referencia. El cierre se mide por los textos visibles en recorridos reales, no por enumerar cada archivo o variante técnica.

| Familia | Estado de fuente | Evidencia y pendientes |
|---|---|---|
| Selector y superficies comunes | Implementación parcial | Selector en diálogos intervenidos; pruebas de errores y comparador preservan texto externo. Falta navegador integrado. |
| Aprobaciones y Parámetros | Implementado parcialmente | Textos propios, estados y diálogos intervenidos; 12 pruebas focalizadas y lint aprobados. Resumen de producto tiene 6 pruebas de su responsable. Plantillas contables (`presentacionSolicitudPlantilla`) y navegador pendientes; restricciones de idioma conservadas. |
| Seguridad | CERRADO funcional local (simulado), 2026-12-15 | [Informe](localizacion-seguridad.md): 47 pruebas focalizadas, 3 escenarios Chrome; revisión Terra sin cambios de lógica de permisos. Se reutilizan las 81 funciones originales verificadas. Personalizados distintos se conservan; idénticos al original no se distinguen por contrato. Sin publicación ni validación de WorkOS real. |
| Historial de auditoría compartido | Implementado, validación parcial | Tabla y pestaña traducen interfaz y estados conocidos, preservan códigos y descripciones; SSR 1/1. Pendientes recorridos de Producto, Cuenta y Transacciones en navegador. |
| Usuarios | Cierre funcional local ES/EN | 64 pruebas de Usuarios/catálogo y 6 recorridos distintos Chrome aprobados, con datos simulados. Borradores, filtros, selección, avisos, permisos y contenido propio preservados. Véase [informe de Usuarios](localizacion-usuarios.md). Tipos globales pendientes por otros módulos; sin publicación. |
| Autenticación, clientes y demás familias | Pendiente de cobertura completa | Se conservan intervenciones anteriores; esta entrega no continúa esos módulos. |


| Usuarios: listado, ficha y diálogos | Implementado, pendiente de ejecución focalizada | Fuente localizada para filtros, alta, datos personales, rol, agencia, estado, asignaciones e historial. Escenario Chrome E104 simulado preparado en \`e2e/localizacion-usuarios.spec.ts\`; aún no ejecutado. Sin integración real ni escrituras de negocio. |

| Catálogos | Cierre funcional local ES/EN | 50 pruebas de Catálogos + 11 de integridad y 6 recorridos distintos Chrome aprobados con datos simulados. Metadatos reales; borradores, filtros, opciones y solicitudes pendientes preservados. Véase [informe](localizacion-catalogos.md). Tipos globales pendientes fuera del módulo; sin publicación. |

## Cierre Agencias — 2026-12-15

Agencias queda cerrada funcionalmente en local con datos simulados: [informe](localizacion-agencias.md). 60/60 pruebas existentes focalizadas y cinco escenarios Chrome distintos aprobados. Se repitió solo cambio de estado tras adaptar su consumidor compartido; restauración añadida como regresión. Directorios recibió únicamente la adaptación del aviso de restauración, sin declarar traducido su módulo. Los pendientes generales de Organización no invalidan este cierre acotado. Sin push ni merge.

## Cierre Datos de la cooperativa — 2026-12-15

[Informe y evidencia](localizacion-entidad.md): 87 casos unitarios distintos aprobados y 3 escenarios Chrome finales con datos simulados. Incluye consulta ASESOR, edición ADMIN con validación/borrador y descarte abiertos, error y guardado simulados y configuración inicial sin crear datos. No se traduce información almacenada; no acredita backend ni WorkOS real. Sin push ni merge.

## Cierre Directorios — 2026-12-15

[Informe y evidencia](localizacion-directorios.md): 22/22 pruebas existentes focalizadas y cinco escenarios Chrome distintos aprobados (cuatro ES/EN y una regresión existente). Incluye conservación de filtros, orden, página y motivos; roles/estados conocidos traducidos, datos propios/desconocidos literales. Solo datos y respuestas simulados. Los historiales enlazados no se incluyen en este cierre. Sin push ni merge.

## Cierre Parámetros — 2026-12-15

[Informe y evidencia](localizacion-parametros.md): 28 pruebas unitarias distintas y cuatro escenarios Chrome finales aprobados. Se reutilizaron los tests del módulo y el recorrido previo de agencia/Global adaptado a E104; no se repitieron módulos ajenos. Solo datos simulados, sin escrituras reales, push ni merge.

## Cierre Aprobaciones — 2026-12-16

[Informe y evidencia](localizacion-aprobaciones.md): 37/37 pruebas focalizadas y cinco escenarios Chrome aprobados en una única ronda, con datos simulados. Bandeja y CSV, tres decisiones con motivo y solicitud conservados, historial/indicadores con filtros aplicados y borrador. No incluye Aprobaciones de Crédito ni acredita decisiones reales. Sin push ni merge.

## Cierre Clientes: búsqueda y datos generales — 2026-12-16

[Informe y evidencia](localizacion-clientes-consulta.md): 34 pruebas unitarias distintas y cinco escenarios Chrome aprobados. La prueba detectó y permitió corregir la traducción indebida de un estado desconocido; se repitieron solo sus consumidores y el caso detenido/pendiente. Riesgo, contenidos de Productos/Crédito y otras áreas de ficha conservan sus avances y scopes anteriores; no se declara cerrado todo Clientes. Sin push ni merge.

## Cierre Clientes: Riesgo — 2026-12-16

[Informe y evidencia](localizacion-clientes-riesgo.md): 53 pruebas unitarias distintas y cinco escenarios Chrome finales aprobados. Sustituye el pendiente de Riesgo del hito de datos generales, sin modificar sus otros pendientes ni registros históricos. Cliente42, evaluaciones7/6 y borradores conservados ES→EN→ES; resultado y solicitud simulados, ninguna regla ni permiso modificado. Sin push ni merge.

## Cierre Clientes: Direcciones — 2026-12-16

[Informe y evidencia](localizacion-clientes-direcciones.md): 39/39 pruebas focalizadas y cinco escenarios Chrome distintos aprobados. Solo se repitió la aserción ajustada de solo lectura; los cuatro recorridos aprobados se reutilizaron. Sin cambios de validación, permisos, reglas, contrato ni datos reales; sin push ni merge.


## Cierre Clientes: correos secundarios y verificación — 2026-12-16

| Superficie | Implementado | Verificado | Pendiente / límite |
| --- | --- | --- | --- |
| Correos de ficha/contacto | UI ES/EN, nombres accesibles, validación, confirmación y avisos reactivos | Vitest 35/35 (tres archivos con catálogo); Chrome 6/6: alta, principal, secundario, retirada, consulta sin gestión y cliente bloqueado; una ronda | Sin envíos ni datos reales; no valida servicios/MFA/backend |
| Borrador y selección | Correos, máscaras, etiquetas propias, cliente y confirmación conservados | ES→EN→ES sin recargar, borrador exacto y contratos en memoria; etiquetas Activo/Guardar literales | Otras áreas de ficha no forman parte del cierre |
| Integración | Catálogo existente reutilizado, sin cambiar scope de ficha-contacto ni lógica | Lint; 141 archivos previos fuera de bloque intactos; guía y captura | Tipos: mismos 12 errores previos ajenos; sin publicación ni merge |

Evidencia y comando focalizado: [guía de correos](localizacion-clientes-correos.md). La verificación solo marca comprobación por personal; no envía mensajes. Se detiene este bloque antes de pasar al siguiente.

## Cierre Clientes: documentos y archivos — 2026-12-16

| Superficie | Implementado | Verificado | Pendiente / límite |
| --- | --- | --- | --- |
| Documentos de ficha | UI/estados/fechas ES/EN, selector interior, nombres propios literales | Alta y cinco diálogos ES→EN→ES conservan documento, país, fechas, número y motivo; alta/solicitud principal contra respuestas ficticias | Renovar, error, anular y corregir se cancelan; no acredita sus mutaciones reales |
| Archivos de ficha | UI/avisos/validación/estados ES/EN; ficha-archivos ya sigue selector; File y clases conservados | Reemplazo ficticio, validación, error, vista de PNG ficticio, permiso de consulta y solo carga; selección y vista sin recarga | No almacenamiento/antivirus ni descarga real; textos nativos dependen del navegador |
| Integración del bloque | Reutiliza catálogo y diseño, sin cambiar permisos/contratos | Vitest 15/15 una ronda; Chrome seis casos aprobados tras timeout inicial de carga; lint/UTF-8/diff; Terra revisó | Mismos 12 errores de tipos ajenos; otras áreas de Clientes pendientes; sin publicación |

[Guía y evidencia de documentos/archivos](localizacion-clientes-archivos.md). Todas las API se simulan; cero operaciones o datos compartidos reales. Se detiene el bloque antes del siguiente módulo.

## Cierre Clientes: relaciones, tutores y representantes — 2026-12-16

| Superficie | Implementado | Verificado | Pendiente / límite |
| --- | --- | --- | --- |
| Tutor e historial / contacto | UI propia ES/EN, selector en formulario, mensajes y fechas reactivos | Relevo, selección, confirmación, correo autorizado, archivos ficticios y borrador ES→EN→ES; contacto inline | Alta inicial comparte formulario; no correo/operación real |
| Firmantes / cónyuge y referencias | UI/diálogos/avisos ES/EN, nombres y contenido propio conservados | Alta y fin de firmante/referencia; fecha futura y payloads simulados; selección y borrador | Cónyuge y todas las combinaciones de reglas no se ejecutan por separado |
| Representación legal | Listado/historial, diálogo y formulario compartido ES/EN | Representante, cargo, referencias, archivos y obligatoriedad conservados; validación, error literal y cambio ficticio | Sin integración/persistencia real; registro completo de empresas fuera de alcance |
| Integración | Solo ficha-relacionados deja de forzar ES; lógica/permisos intactos | Vitest 17/17 una ronda; Chrome 7/7 primera ejecución; lint/UTF-8/diff; revisión de Terra; 152 archivos previos protegidos intactos | Mismos 12 errores globales de tipos ajenos; otras áreas pendientes; sin publicación |

[Evidencia y límites de relaciones](localizacion-clientes-relaciones.md). Datos, respaldos y respuestas simulados, sin operaciones reales. No se declara cerrada toda la ficha de Clientes; se detiene este bloque antes del siguiente.

## Cierre Clientes: estado y reincorporación — 2026-12-16

| Superficie | Implementado | Verificado | Pendiente / límite |
| --- | --- | --- | --- |
| Cambio de estado | Formulario/diálogo ES/EN con selector, motivo, contador y avisos | Inactivar, desbloquear con 202, eliminar con token literal ELIMINAR, consulta sin permiso; cliente/destino/motivo conservados | Sin cambio/aprobación/anonimización real; historial sigue pendiente |
| Reincorporación | Reutiliza avisos/formulario; errores propios por código y externos literales | Wizard real con initialError/initialPayload ficticios: error conocido/externo/202 y borrador de antecedentes ES→EN→ES | Montaje exclusivo de prueba; no alta completa ni permiso de su página real |
| Integración | Lógica/transiciones/permisos/payloads intactos | 138 pruebas distintas aprobadas; siete casos Chrome aprobados; lint/UTF-8/diff; revisión de Terra; 160 archivos protegidos intactos | Solo se repitieron checks/casos afectados por ajustes documentados del catálogo/fixture; mismos 12 errores de tipos ajenos; sin publicación |

[Guía y evidencia de estado/reincorporación](localizacion-clientes-estado.md). Respuestas simuladas, cero cambios reales. No se declara completa toda la ficha ni el registro de Clientes. Se detiene el bloque.

## Cierre Clientes: historial — 2026-12-16

| Superficie | Implementado | Verificado | Pendiente / límite |
| --- | --- | --- | --- |
| Historial de cambios / diálogo | Título, encabezados, fecha y paginación ES/EN; sin forzar español | Página 2 ES→EN→ES, cliente, motivos/valores/códigos literales, JSON legado y enlace de solicitud conservados | No se infieren etiquetas de códigos backend sin contrato |
| Consulta restringida / errores / vacío | Idioma global, auditoría reutilizada, retry y resumen traducidos | Páginas independientes, error externo raw, reintento, vacío y permiso denegado sin GET ni escrituras | API/permisos simulados, no WorkOS/backend reales |
| Integración | Reutiliza catálogo y pruebas; un título faltante añadido | 83 pruebas distintas y cinco casos Chrome aprobados; lint/UTF-8/diff; revisión de Terra; 167 archivos protegidos intactos | Últimos tipos globales: mismos 12 errores previos al módulo; sin build global ni publicación |

[Guía y evidencia de Historial](localizacion-clientes-historial.md). [Preparación local del PR acumulado](localizacion-pr-acumulado.md): no equivale a PR publicado ni autorización para omitir checks de merge.

### Corrección local del selector de idioma

El selector se retiró de todos los diálogos por instrucción de Andrés; solo permanece en encabezado y acceso inicial. Los recorridos históricos que cambiaban idioma con ese control dentro de un modal requieren adaptación antes de acreditarlos como actuales. Ver [investigación, límites y prueba focal](selector-idioma.md). Se conservan las traducciones y los avances de Productos; no hay publicación ni merge de este cambio.

## Caja: fase 1, ventanilla

Trabajo local desde `89af83c4`, sin publicación. Vitest 76 pruebas distintas aprobadas y corrida Chrome de tres escenarios sin fallos registrados, más cuarto escenario focal de comprobante aprobado (1/1). [Evidencia y límites de ejecución](localizacion-ventanilla.md).

| Superficie | Estado actual | Evidencia |
| --- | --- | --- |
| `/caja` | Verificado en recorrido simulado | Inicio, nota personalizada, diálogo de dotación y validación reactiva mediante estado simulado; error de comprobante ES/EN/ES sin repetir GET. |
| `/caja/depositos` | Verificado en recorrido simulado | Consulta, borrador, validación y conservación del contenido. Confirmaciones y resultado implementados. |
| `/caja/aportes` | Verificado en recorrido simulado | Consulta y formulario de certificados en ambos idiomas. |
| `/caja/retiros` | Verificado en recorrido simulado | Consulta y formulario de retiro en ambos idiomas. Redención implementada. |
| `/caja/transferencias` | Verificado en recorrido simulado | Consulta de origen/destino, conservación de nombre y cuenta, escenario de permiso en corrida agregada aprobada. |
| `/caja/transferencias` · espera del cliente | IMPLEMENTADO | Espera, consulta de la respuesta y cierre sin transferencia (NOT-I03.3): pruebas unitarias en ES y textos de la espera en EN; sin recorrido ES→EN→ES. |
| Administración de Caja | Implementada, verificación en curso | Véase fase 2 y su informe dedicado. |

## Caja: fase 2, administración

Ver [informe de Caja administración](localizacion-caja-admin.md).

| Ruta | Estado | Evidencia |
| --- | --- | --- |
| `/caja/tipos-movimiento` | Implementada y verificada en recorrido simulado | Catálogo, naturaleza I/E, texto personalizado preservado. |
| `/caja/cajas-fisicas` | Implementada y verificada en recorrido simulado | Listado, alta, filtros, acciones y estado. |
| `/caja/cajas-fisicas/:idCajaFisica` | Implementada y verificada en recorrido simulado | Detalle, límite y cambio de estado, validación de formulario. |
| `/caja/jornadas` | Implementada y verificada en recorrido simulado | Listado, fecha, filtros y estado. |
| `/caja/dotaciones` | Implementada y verificada en recorrido simulado | Solicitudes, devoluciones, confirmación/rechazo, resultado reactivo. |
| `/caja/cierres` | Implementada y verificada en recorrido simulado | Diferencia, devolución, confirmaciones, observación y resultado reactivo. |
| `/caja/fin-de-dia` | Implementada y verificada en recorrido simulado | Resumen, estado y pendientes propios. El nombre y detalle de servicio se preservan por falta de evidencia de procedencia. |

### Caja: administración validada localmente

Las siete rutas administrativas de Caja quedan implementadas y verificadas con tres recorridos Chrome distintos, 59 pruebas focales y 11 de catálogo, build/tipos/lint aprobados. Ventanilla conserva su evidencia independiente. Ver [alcance, datos preservados, resultados y límites](localizacion-caja-admin.md). Descripciones editables y detalles de servidor se conservan como datos; no se acredita operación real ni se publica la rama.

### Bóveda: implementación ES/EN y validación representativa

Las tres rutas de Bóveda y sus diálogos propios están implementados y revisados estáticamente. Pasaron catálogo 11/11, 44 unitarias, build/tipos/lint y dos recorridos Chrome; [el informe](localizacion-boveda.md) especifica qué se ejecutó y qué variantes solo tienen revisión estática. No se confunde la simulación con integración u operación real. Sin publicación.

## Cuentas — corte local

Cinco rutas implementadas; Chrome: un escenario ES→EN→ES pasó por las cinco pantallas, filtro y borrador de cupo con validación. 87/87 pruebas focales (incluye 11 de catálogo), tipos y build con salida 0. Lint focal aprobado tras retirar un BOM interior sin cambio de JavaScript. Terra revisó código y correcciones. Otros diálogos revisados estáticamente, sin afirmar todas las variantes ejecutadas. Ver [informe de Cuentas](localizacion-cuentas.md). Sin publicación ni integración real.


## Crédito — corte local

| Ruta | Implementación | Verificación |
| --- | --- | --- |
| `/creditos` | Implementada y revisada; Chrome representativo | [Crédito: alcance y pruebas](localizacion-credito.md) |
| `/creditos/configuracion` | Implementada y revisada; Chrome representativo | [Crédito: alcance y pruebas](localizacion-credito.md) |
| `/creditos/simulador` | Implementada y revisada; Chrome representativo | [Crédito: alcance y pruebas](localizacion-credito.md) · Vencimiento movido ES→EN, 2026-12-29: [`calendario-series.spec.ts`](../e2e/calendario-series.spec.ts) |
| `/creditos/solicitudes` | Implementada y revisada; Chrome representativo | [Crédito: alcance y pruebas](localizacion-credito.md) |
| `/creditos/solicitudes/:idCliente` | Implementada y revisada; Chrome representativo | [Crédito: alcance y pruebas](localizacion-credito.md) |
| `/creditos/aprobaciones` | Implementada y revisada; Chrome representativo | [Crédito: alcance y pruebas](localizacion-credito.md) |
| `/creditos/desembolsos` | Implementada y revisada; Chrome representativo | [Crédito: alcance y pruebas](localizacion-credito.md) |
| `/creditos/cobros` | Implementada y revisada; Chrome representativo | [Crédito: alcance y pruebas](localizacion-credito.md) |
| `/creditos/seguimiento` | Implementada y revisada; Chrome representativo | [Crédito: alcance y pruebas](localizacion-credito.md) |
| `/creditos/refinanciaciones` | Implementada y revisada; Chrome representativo | [Crédito: alcance y pruebas](localizacion-credito.md) |
| `/creditos/evidencias` | Implementada y revisada; Chrome representativo | [Crédito: alcance y pruebas](localizacion-credito.md) |

Los formularios propios, expediente, garantes, condiciones, firmas, mora y pagos incluidos se revisan en el corte. Seis escenarios Chrome simulados aprobados: filtros, condiciones, propósito y observación conservados, selección y datos propios; en configuración, cobros, seguimiento, refinanciaciones y evidencias se comprobó el título ES→EN→ES, con las demás variantes revisadas en código. 25 focales, tipos, build y lint aprobados; el informe conserva los fallos temporales de presupuesto de prueba y sus repeticiones focales. Ver [informe de Crédito](localizacion-credito.md) para cobertura, límites y pruebas focales. Sin publicación.

## Contabilidad — cierre local verificado

Se habilitó el idioma del módulo tras revisar los remates. Pasaron tipos/build, lint corregido de forma focal y las rondas unitarias afectadas documentadas (178 casos en la última tanda, con solo el archivo fallido repetido). Chrome aprobó cinco recorridos ES→EN→ES: plan/validación/borrador, mayor/filtros, asiento/concepto/cuenta/importes, cierre con respuesta ficticia y aviso reactivo, plantillas/nombre/filtro. Las demás variantes tienen revisión de fuente y pruebas aplicables, no se declaran ejecutadas en Chrome. Selector de encabezado e inicio intactos, ningún selector en diálogos. Datos personalizados y códigos desconocidos RAW. Ver [informe y límites](localizacion-contabilidad.md). No hubo escrituras reales ni publicación.

### Remates de interfaz posteriores al recorte

[Registro de cierre local](localizacion-cierre.md). El encabezado y la navegación, las pestañas de Situación financiera y Productos, y los remates compartidos quedan implementados. Pruebas focales aprobadas. La alternancia en Chrome con asesor y datos ficticios queda sujeta al resultado del conjunto integrado.

## Confirmación de una operación por el cliente (NOT-I03.3)

| Superficie | Estado actual | Evidencia |
| --- | --- | --- |
| `src/features/confirmaciones` | IMPLEMENTADO, sin ruta definitiva | Pruebas unitarias de cada estado en ES y de uno en EN. Solo se ve en desarrollo, en `/vista-previa/confirmacion-operacion`; el rótulo y el selector de esa vista quedan en español a propósito, para no entrar en el catálogo del build. |

## Aporte automático y requisitos de aportes (GOB-I03)

| Superficie | Estado actual | Evidencia |
| --- | --- | --- |
| `/cuentas/:idCuenta`, pestaña Certificados | IMPLEMENTADO | Pruebas unitarias en ES y EN; Chrome en ES con API simulada: [`aportes-automaticos.spec.ts`](../e2e/aportes-automaticos.spec.ts) |
| `/clientes-busqueda/:idCliente`, Productos | IMPLEMENTADO | Pruebas unitarias en ES. El detalle de cada requisito llega del servidor en español. |
| `/productos/subproductos/:id/condiciones`, Restricciones | IMPLEMENTADO | Prueba unitaria del resumen en ES. |
