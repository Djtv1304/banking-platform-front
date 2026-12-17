# Aprobaciones ES/EN — cierre funcional local

2026-12-16. Checkout existente C:/Users/andre/.codex/worktrees/enquo-localizacion-completa/banking-platform-front. Rama `feat/frontend-localizacion-completa-local`, HEAD/base `68ac8bc8f41a9a4e01a478beba2fe85aa46b5cd5`. Entrega sin commit, push ni merge.

## Alcance

Bandejas, detalle y diálogos de `/aprobaciones` y `/aprobaciones/:idSolicitud`, pestaña de historial e indicadores y etiquetas propias de notificaciones/pendientes de Inicio. Se reutilizaron traducciones, avisos, comparador y resúmenes existentes; los componentes de otros módulos no se modificaron. Aprobaciones de Crédito no forma parte de este bloque.

Las etiquetas de objetivo usan códigos conocidos; tipos desconocidos, claves, nombres, comentarios, motivos y contenido de los cambios se conservan como datos. Los estados propios del contrato y los errores reconocidos se traducen al mostrarse. Los errores externos desconocidos permanecen literales. No se modifican JSON de negocio, estados persistidos, archivos CSV ni backend.

Se conservan filtros, bandeja/página y borradores al alternar idioma, así como el ID de solicitud y el comentario exacto con el diálogo abierto. No se añade una nueva persistencia de filtros al navegar entre páginas. Flags puedeAprobar/puedeRechazar/puedeCancelar, comprobación de estado, recuperación de resultado incierto, consultas y payloads mantienen su lógica anterior.

## Evidencia ejecutada

- Vitest: seis archivos, 37/37 en una sola ronda. Pruebas existentes de contrato, presentación, historial, componentes y PendientesInicio más integridad language.test.ts. Se actualizó la expectativa de etiqueta propia Modelo comercial; no se ejecutaron suites de módulos ajenos.
- Chrome/Vite E104: 5/5 en una sola ejecución, sin reintentos. Bandeja resueltas conserva estado Rechazada y página 2 ES→EN→ES, consulta/exportación comparten filtros y el CSV ficticio conserva nombre y bytes. Al abrir #77 el ID se mantiene y los datos Activo/Guardar permanecen literales.
- Rechazar: validación exacta del motivo vacío ES→EN→ES, luego comentario exacto con diálogo abierto. Aprobar y cancelar: comentario y solicitud conservados en ambos idiomas. Los tres casos envían únicamente el payload ficticio esperado y verifican el estado resultante y la ausencia de acciones tras resolver.
- Historial con perfil AUDITOR: filtros aplicados de estado/operación/agencia/actores y página2 permanecen, incluso con un borrador de operación diferente sin aplicar. Mes/año/agencia de indicadores se conservan y el mes cambia Diciembre/December. POST de consulta mantiene los filtros en el cuerpo, sin datos personales en URL; no hay acciones de escritura.
- Los cinco escenarios interceptan toda API: decisiones únicamente en memoria y consultas de historial/indicadores simuladas. Recursos locales solo GET/HEAD fuera de mocks; solicitudes externas y métodos no previstos se bloquean. Se comprueba una sola carga del documento por caso y ausencia de envíos inesperados. Cero escrituras reales; no se acredita autorización, ejecución o recuperación de negocio en backend/WorkOS.
- Notificaciones e Inicio se revisaron por fuente y pruebas focalizadas existentes; no se afirma una prueba exhaustiva de cada aviso o subtipo de resumen en navegador.
- ESLint focalizado aprobado. Tipos globales: salida 2 con los mismos 12 diagnósticos previos en Bóveda, Caja, Contabilidad y pantallas de Productos de Organización; ninguno en Aprobaciones. No se declara build global aprobado.
- Agente ligero completó las ediciones; Terra revisó fuente y fixtures por lectura sin encontrar bloqueos. Principal integró y ejecutó el lote único; no hubo suites de agentes duplicadas.
- Las huellas de 106 archivos anteriores protegidos fuera del bloque permanecen intactas.

Captura revisada: outputs/localizacion-aprobaciones-cierre-20261216/rechazo-english.png del proyecto ChatGPT. El motivo ficticio en español se conserva deliberadamente como dato ingresado.

Para repetir solo este bloque desde el checkout, PowerShell: `$env:E104_SIMULADO='1'; npx --no-install playwright test e2e/localizacion-aprobaciones.spec.ts --max-failures=1`. Usa Chrome instalado y Vite en 127.0.0.1:5176 mientras dura la prueba; se cierra al terminar. No se entrega una URL persistente ni una sesión real.

Se detiene el avance al cerrar Aprobaciones. No se publica ni integra el frontend completo.
