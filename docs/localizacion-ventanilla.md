# Caja · ventanilla, fase 1

Rama local `feat/frontend-caja-idioma-local`, base local `89af83c4` (Productos después de integrar el selector aprobado de develop `331bf0d7`). Este bloque habilita ES/EN en las cinco rutas de ventanilla del cajero.

| Ruta | Interfaz incorporada |
| --- | --- |
| `/caja` | Inicio, apertura de jornada, efectivo recibido, cuadro de operaciones y los diálogos propios de la jornada (dotación, conteo, devolución, solicitud de reverso y cierre). |
| `/caja/depositos` | Consulta, formulario, validaciones, confirmación, series y resultado. |
| `/caja/aportes` | Consulta de certificados, límites, formulario, validación, confirmación, series y resultado. |
| `/caja/retiros` | Consulta de la cuenta, presentante, retiro, redención, confirmación y resultado. |
| `/caja/transferencias` | Origen, verificación de destino, presentante, monto, confirmación y resultado. |

Se reaprovecha la cuadrícula de denominaciones de Bóveda y el indicador de estado de Cuenta. Las rutas de administración de cajas físicas, jornadas, dotaciones y cierres por confirmar, tipos de movimiento y fin del día conservan el alcance de idioma anterior hasta una fase posterior. Los movimientos contables y permisos conservan sus valores de contrato, incluyendo los discriminantes `redencion` y `transferencia`. La lógica de cálculo y lectura de cantidades se conserva. Nombres de clientes, identificadores, declaraciones, notas y descripciones guardadas se muestran como se recibieron. Los mensajes propios por código se localizan, los detalles ajenos quedan como tales (por ejemplo, `DOCUMENTO_NO_VIGENTE` trae `detail` desde el backend y se conserva). Los PDF de comprobantes proceden del servicio `obtenerComprobante` y el frontend los abre o descarga mediante `mostrarPdf`; el documento externo queda fuera de esta localización.

## Verificación simulada ejecutada

`E104_SIMULADO=1 npm exec -- playwright test e2e/localizacion-ventanilla.spec.ts --reporter=list` (en PowerShell, establecer previamente `$env:E104_SIMULADO='1'`). Chrome y Vite sirven el frontend en `http://127.0.0.1:5176` mientras se ejecuta la prueba. Las consultas por POST se resuelven en memoria. Todas las solicitudes se interceptan y toda escritura de negocio se rechaza con 405.

- Inicio con rol CAJERO, jornada simulada, nota personalizada y dotación: apertura en inglés, validación y cambio de idioma simulado de estado con el diálogo abierto (no interacción con encabezado), borrador preservado al volver a español.
- Las cuatro operaciones: consulta de cuenta, validación del depósito, conservación del texto de la declaración y cuenta, aporte a certificado, retiro y consulta del destino de transferencia en ambos idiomas.
- CAJERO sin permiso de transferir: visibilidad y acceso conservados al alternar idioma.
- Comprobante: error 404 simulado, cambio de idioma desde el encabezado sin recarga o nueva consulta y notas propias preservadas.
- Unitarias de localización: formato USD y Ecuador, mensajes propios y externos, validaciones y certificado.

Resultados:
- Vitest: 76 pruebas distintas en 8 archivos aprobados. La primera ejecución aprobó 61 pruebas en 6 archivos, y detectó un parámetro de catálogo ausente en inglés y un mock de tema necesario para la prueba nueva. Tras corregirlos, pasaron las 15 pruebas de los dos archivos afectados.
- Chrome: corrida de tres escenarios con resultado persistido `status: passed`, `failedTests: []` en `test-results/.last-run.json` (21/12/2026, 04:51:39 UTC). La salida recuperada confirma el escenario de dotación en 25,0 s y el de las cuatro operaciones en 42,5 s. El resultado individual y la duración del escenario de permisos se perdieron al finalizar la sesión de terminal, aunque el resultado agregado permaneció en disco y confirma la corrida sin fallos. La comprobación de cero escrituras forma parte de los tres escenarios.
- Prueba focal posterior de comprobante: 1/1 aprobada, 1,5 min (3,0 min con arranque y cierre), código de salida 0. El mensaje se conserva como causa y se presenta en el idioma vigente; el escenario confirma ES→EN→ES, un único GET simulado y cero escrituras. Solo se ejecutó este cuarto escenario y ESLint de componente y spec, aprobado.
- Vite usó una fuente alternativa porque el enlace local de dependencias quedó fuera de sus rutas de servicio. El alcance comprobado corresponde a las interacciones y los estados simulados descritos, no a una inspección visual final ni a cada variante de confirmación, desembolso o cierre.

No se ha publicado la rama.

Cierre técnico de esta fase: build y tipos aprobados (3235 módulos; paquete `index-MiGxWHKt.js`), lint aprobado en la ronda del diff y en los archivos corregidos después, UTF-8 aprobado en 43 archivos de trabajo y diff sin errores. La comparación de atributos JSX de clases y estilos de los 30 componentes intervenidos no encontró cambios semánticos de diseño. El selector y el login permanecen iguales al estado aprobado. Se conservan los límites de simulación descritos arriba; no se acredita integración real con WorkOS ni ejecución financiera real.
