# Parámetros ES/EN — cierre funcional local

2026-12-15. Checkout existente C:/Users/andre/.codex/worktrees/enquo-localizacion-completa/banking-platform-front; rama `feat/frontend-localizacion-completa-local`, HEAD/base `68ac8bc8f41a9a4e01a478beba2fe85aa46b5cd5`. Cambios locales sin commit, push ni merge.

## Alcance y comportamiento

Lista/detalle de `/parametros` y variante de auditoría `/organizacion/historial-parametros`, incluidos programación y cancelación. Se reutilizó i18n existente, el selector de los diálogos y las pruebas previas. La redirección /parametros/comisiones no tiene interfaz propia; componentes de Productos quedan fuera.

Al alternar ES→EN→ES se conservan agencia consultada, búsqueda, módulo, estado y página, así como valor, fecha y destinos del borrador abierto. El recorrido de volver del detalle conserva agencia o Global como antes; no se introduce una nueva persistencia de filtros entre pantallas. No cambian destinos, consultas, permisos ni payloads.

Descripciones, claves, módulos, unidades, nombres/códigos de agencias y textos libres de valores permanecen literales. Booleanos se presentan por tipo/código sin cambiar true/false enviados. Fechas civiles usan idioma y UTC para no desplazar su día. Validación y errores propios se traducen por procedencia conocida; mensajes externos desconocidos se conservan. CSV conserva el contenido del servidor.

## Pruebas y revisión

- Agente ligero: Vitest src/features/parametros, 4 archivos, 17/17; ESLint de ese módulo y catálogo nuevo aprobado. Incluye contrato/validación, destinos, etiqueta de alcance y presentación de fecha civil/booleano/texto libre. Principal reutilizó esa ejecución sin repetirla.
- Principal: integridad language.test.ts 11/11; total 28 casos unitarios distintos. Lint de catálogo central, layout, configuración y E2E aprobado.
- Chrome/Vite E104: cuatro escenarios finales aprobados. Consulta conserva filtros y página al alternar; ida/vuelta detalle conserva agencia y Global, adaptando el escenario existente de e2e/agencias.spec.ts sin levantar otra suite/servidor. Programación conserva valor/fecha/selección múltiple y comprueba error exacto ES→EN→ES con diálogo abierto; respuestas 201 y 202 simuladas mantienen diferencia entre registro y aprobación pendiente. Cancelación abierta conserva valor y aviso posterior cambia de idioma. Auditoría comparte idioma/agencia sin botones de escritura.
- Primera ejecución detenida en selector de prueba que asumía nombre exacto de un select nativo; se ajustó al prefijo de su etiqueta existente y se ejecutaron el caso fallido y pendientes. Ronda final 4/4; no fue un fallo de lógica del frontend.
- Toda API se intercepta: solo dos POST ficticios de programación y un DELETE ficticio de cancelación según el escenario; se comprueban destinos, payloads y consulta. Otras solicitudes externas/métodos no previstos se bloquean. Una sola carga de documento por escenario. Cero escrituras reales; no acredita backend, WorkOS ni aprobaciones reales.
- Tipos: salida global 2 con los mismos 12 diagnósticos previos en Bóveda, Caja, Contabilidad y pantallas de Productos de Organización; ninguno en Parámetros. No se declara build global aprobado.
- Terra revisó fuente y fixtures por lectura, pidió aserciones exactas de validación y confirmó su corrección sin bloqueos adicionales. No ejecutó suites duplicadas.
- Huellas de los 97 archivos anteriores protegidos fuera del bloque: intactas.

Captura revisada: outputs/localizacion-parametros-cierre-20261215/programacion-english.png del proyecto ChatGPT. La descripción ficticia en español es un dato preservado deliberadamente.

Para repetir solo este bloque desde el checkout, PowerShell: `$env:E104_SIMULADO='1'; npx --no-install playwright test e2e/localizacion-parametros.spec.ts --max-failures=1`. Chrome usa Vite en 127.0.0.1:5176 durante la prueba; se cierra al terminar. No es URL persistente ni sesión real.

Se detiene el avance al cerrar Parámetros. No se publica ni integra una entrega parcial del frontend completo.
