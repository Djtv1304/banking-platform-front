# Localización ES/EN de Bóveda

Base del bloque 7f6ad050, rama local feat/frontend-boveda-idioma-local.

## Implementación
- Listado, filtros, tarjetas, saldo y límites, denominaciones, historial de movimientos y arqueos, y bandeja y detalle de solicitudes.
- Diálogos de solicitar movimiento, cerrar y aprobar arqueo, resolver novedad, confirmar el movimiento y resolver solicitudes.
- Traducciones explícitas de textos propios, etiquetas accesibles, estados conocidos y formatos financieros de lectura. Se conservan los códigos y valores de formularios, permisos, rutas, importes, notas y nombres de la cooperativa.
- Los importes siguen siendo USD; las fechas conservan la hora de Ecuador. Los identificadores y datos entregados por la API conservan su significado. El detalle del error externo se conserva; respuestas propias de la aplicación localizadas por condición.
- Activación de idioma en las tres rutas de Bóveda en DashboardLayout, con el selector aprobado y sin selector añadido al modal.

## Verificación
- La prueba e2e/localizacion-boveda.spec.ts usa Vite/Chrome, datos ficticios, intercepta toda la API y bloquea las escrituras y orígenes externos. Cubre lista y filtros, detalle de bóveda con formularios y validación, bandeja y detalle de solicitudes.
- Alternar idioma con un diálogo abierto se simula mediante switchLanguage en el estado del frontend; el selector real se usa antes de abrir el diálogo.
- Pruebas pendientes de ejecución de integración y revisión focalizada. No se acredita WorkOS, backend ni negocio real.

## Límites
Los estados y tipos nuevos que el frontend no conozca pueden mostrarse con su código original. El español conserva el comportamiento previo de separación de palabras en tipos de movimiento desconocidos. Los mensajes de servidor sin contrato de traducción se conservan; no se usa texto libre como clave de traducción.

## Cierre de validación local

- Catálogo: 11/11 tras corregir los cuatro hallazgos de texto de Terra. Tipos aprobados tras corregir un ID nullable en un título.
- Regresión focal: 44/44 pruebas en tres archivos (boveda, operaciones y solicitudes), incluidos estados desconocidos, agencia personalizada y errores de campo externos preservados aunque coincidan con una clave propia.
- Build: `npm run build` exit 0, paquete `index-CVxjJFIU.js`; lint del diff aprobado. No cambios en parsers, cálculos, permisos ni diseños en el diff revisado por Terra.
- Chrome: dos recorridos distintos aprobados con datos simulados y escrituras bloqueadas. El de solicitudes/supervisor aprobó en 26,6 s. Listado/detalle/solicitud/arqueo aprobó en 29,9 s después de corregir un localizador que buscaba el texto decorativo Ver bóveda en lugar del nombre accesible BOV-QA. La primera llamada no descubrió casos por faltar el registro E104 del spec; se agregó solo ese registro. Los límites de tiempo son individuales de estos escenarios, no del repositorio.
- Informes y códigos de salida persistidos en los outputs del proyecto (`boveda-build-final`, `boveda-chrome-run2` y `boveda-chrome-listado-final`).

Los recorridos verifican selección/filtro, saldo y límites, borradores y validación de solicitud, arqueo, bandeja, detalle y rechazo. No certifican cada variante de aprobación, arreglo de novedad o confirmación física, ni una inspección visual completa. Esas superficies tienen implementación y revisión estática, pero no se cuentan como casos ejecutados en navegador. No acreditan WorkOS/backend real ni operaciones financieras reales. Datos, códigos, campos de servidor desconocidos y textos personalizados se conservan. Selector e inicio de sesión permanecen como estaban aprobados. No se publica esta rama.
