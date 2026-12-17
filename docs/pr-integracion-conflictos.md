# Integración local de los 12 conflictos de localización

Se resolvieron sobre la base 75de4aae. DetalleAprobacionPage incorpora además el delta de origin/develop 0254062 para evidencia judicial, restricciones de agencia y roles. La integración de presentacionLevantamientoJudicial en el módulo de presentación se coordina por separado.

| Archivos | Resolución | Verificación funcional pendiente |
| --- | --- | --- |
| AprobacionesPage, DetalleAprobacionPage | Bandejas, permisos de matriz, revisión del manifiesto, hashPlan, revocación, desglose de reverso, reglas y evidencia judicial de develop, con etiquetas, comparador y diálogo ES/EN del parche. | Bandeja de cortes con y sin permisos, aprobar con manifiesto, revocar, reverso, levantamiento, pago y enlaces limitados por agencia/rol, sin peticiones con datos reales. |
| TablaEventos | Nombres y descripción de eventos de develop, con cabeceras, estados y fecha localizados. | Eventos con código conocido, código ausente y descripción real simulada. |
| ComisionDialog, mensajes.test, CatalogosPage | Secciones de asociaciones y exoneraciones, casos de error de alta y alcance de eliminación en develop, con traducción del diálogo y portada y prueba del contrato de errores localizado. | Abrir comisión, alternar idioma con borrador y comprobar los dos casos de error de alta. |
| ArchivosCliente | Se conserva la suspensión de almacenamiento y el modo de descarga con aviso localizado. | Archivos en escenarios omitido y habilitado, sin escrituras. |
| ParametrosPage | Se conserva la acción para límites operativos y su control de roles con rótulo localizado. | Comparar acceso desde la vista de auditoría y desde cuentas habilitadas y restringidas. |
| CrearUsuarioDialog, AccesoUsuario, DetalleUsuarioPage, UsuariosPage | Alta directa o por aprobación, activación al primer ingreso y panel de sesiones con guardas de develop, con textos ES/EN del parche. | Alta simulada en sus dos resultados, usuario invitado y separación de roles en cierre de sesión. |

En DetalleAprobacionPage, el intento anterior dejó ocho líneas del objetivo con sustituciones repetidas. Se reconstruyó toda esa expresión desde develop, se restituyeron sus ramas de corte, reverso, pago judicial y límite operativo, y se conservaron las traducciones de objetivo que aportaba el parche. El cálculo de esTarjeta quedó separado del objetivo. El formulario sigue enviando hashPlan solo al aprobar un corte y conserva las guardas de revocación y el flujo de recuperación.

Las pantallas nuevas de develop para corte, límites operativos, gestión de sesiones, comisiones y evidencia judicial mantienen sus textos originales donde el parche curado carece de cobertura. El alcance ES/EN de estas superficies requiere verificación funcional específica. Durante esta resolución se comprobó sintaxis TypeScript y se revisaron diferencias. Las pruebas quedan para la integración final.