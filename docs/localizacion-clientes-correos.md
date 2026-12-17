# Clientes: correos secundarios y verificación ES/EN — cierre funcional local

2026-12-16. Checkout existente C:/Users/andre/.codex/worktrees/enquo-localizacion-completa/banking-platform-front; rama feat/frontend-localizacion-completa-local, HEAD/base 68ac8bc8f41a9a4e01a478beba2fe85aa46b5cd5. Sin commit, push ni merge.

## Alcance y preservación

CorreosCliente: consulta principal/secundarios, alta y retirada de secundarios, marca de verificación por el personal para principal y secundarios, confirmaciones inline, avisos, validación y nombres accesibles ES/EN. La verificación marca el estado; el sistema no envía correos. No se añadió entrega ni edición de correos ni promoción a principal.

Se reutilizaron traducciones existentes y el ámbito global de ficha-contacto; no se modificó FichaClientePage ni se habilitaron otras pestañas. Los avisos guardan claves y la validación guarda estado; su texto se resuelve al renderizar, sin quedar fijado al idioma anterior. Frases completas con parámetros conservan correos literales. Correos, máscaras y etiquetas propias —incluidas Activo y Guardar— no se traducen.

Sin cambios de esquemas, validaciones, permisos, lógica de bloqueo, queries, endpoints, payloads, MFA o revelación. Error de límite se traduce por código; otros errores conservan el tratamiento compartido, incluido texto desconocido literal.

## Evidencia ejecutada

- Agente ligero: edición y prueba focalizada; Terra: revisión de fuente/contrato/prueba por lectura, sin cambios de lógica ni permisos detectados. Principal: integración del catálogo y ejecución coordinada. No hubo suites paralelas ni repeticiones.
- Vitest: 35/35, tres archivos existentes (CorreosCliente.test.tsx, api/correos.test.ts, shared/i18n/language.test.ts), una ejecución.
- Chrome local con Vite E104: seis casos, 6/6 en primera ejecución (38,2 s). Alta con validación visible, error externo literal Activo y éxito reactivo; confirmación principal; confirmación secundaria; retirada secundaria; solo lectura; cliente bloqueado.
- ES→EN→ES sin recargar conserva cliente 42, correo seleccionado y borrador exacto Nuevo.QA@Example.invalid / Etiqueta propia ñ durante las confirmaciones. Alta comprueba la normalización existente a minúsculas en el payload simulado; solo su éxito limpia el formulario. Verificación y retirada conservan el borrador tras invalidar consultas. Avisos de éxito cambian de idioma.
- Cada caso registra una sola carga del documento, bloquea tráfico externo y métodos no previstos. Todas las API se interceptan y se responden en memoria: cero envíos reales y cero escrituras de negocio reales. No acredita WorkOS, permisos efectivos, MFA, persistencia ni marcado de verificación en backend real.
- ESLint focalizado aprobado. Tipos globales: salida 2, mismos 12 diagnósticos previos en Bóveda, Caja, Contabilidad y Productos de Organización; ninguno de Correos. No se declara build global aprobado.
- Huellas de los 141 archivos previos protegidos fuera de este bloque: sin cambios.

Captura revisada: outputs/localizacion-clientes-correos-cierre-20261216/correos-english.png del proyecto ChatGPT. Muestra confirmación secundaria en inglés, correos enmascarados, etiquetas propias y borrador.

Repetición focalizada, PowerShell desde el checkout: $env:E104_SIMULADO='1'; npx --no-install playwright test e2e/localizacion-clientes-correos.spec.ts --max-failures=1. El servidor 127.0.0.1:5176 existe durante la prueba y se cierra al terminar; no es una demo persistente ni una sesión real.

Este cierre solo corresponde a correos secundarios y verificación. Las demás áreas de Clientes conservan su estado anterior; no se declara cerrada toda la ficha.
Revisión final de Terra del escenario Chrome: sin defectos concretos de aislamiento. Límite de evidencia: la validación se alterna con campos vacíos y el borrador no vacío se comprueba después, por separado; la selección de principal se acredita por su acción/endpoint simulado, sin una aserción visual exclusiva de ese panel en inglés.
Codificación UTF-8 y diff sin errores de espacios aprobados para el lote focalizado.