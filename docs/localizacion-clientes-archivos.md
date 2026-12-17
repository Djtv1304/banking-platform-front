# Clientes: documentos y archivos ES/EN — cierre funcional local

2026-12-16. Checkout existente C:/Users/andre/.codex/worktrees/enquo-localizacion-completa/banking-platform-front; rama feat/frontend-localizacion-completa-local, HEAD/base 68ac8bc8f41a9a4e01a478beba2fe85aa46b5cd5. Sin commit, push ni merge.

## Alcance

Documentos de identidad y archivos de la ficha: listado, controles, estados conocidos, carga/vacíos, avisos propios, errores reconocidos, nombres accesibles y diálogos ES/EN. Documentos reutiliza el catálogo existente. Archivos incorpora mensajes parametrizados y deja de forzar español únicamente en ficha-archivos; no se cambia el idioma de otras áreas pendientes. Los diálogos de documento y vista de archivo usan el selector existente.

Nombres de archivo, clases, tipos de documento, números, países recibidos y textos personalizados permanecen literales. No se modifica información almacenada ni contenido de archivos. Estados propios conocidos se localizan por código; estados desconocidos y mensajes externos no reconocidos se conservan literales. Fechas/números visibles siguen el idioma. Los avisos, progreso y validación propia se resuelven al renderizar, sin perder la selección File o el borrador.

Sin cambios de endpoints, permisos, reglas, validaciones, payloads, versiones, revocación de object URLs ni bloqueo de descarga de archivos no limpios. No se añaden funciones de negocio. Registro de clientes, documentos externos o generados por backend, representaciones y demás áreas de ficha quedan fuera de este bloque.

## Pruebas ejecutadas

- Agente ligero implementó; Terra revisó fuente, contratos y escenario por lectura. Principal integró catálogo/scope y ejecutó la ronda. Se corrigió antes de las pruebas un fallback que ocultaba mensajes externos: ahora Activo queda literal incluso en inglés. Terra confirmó la corrección.
- Vitest 15/15 en dos archivos: archivos-presentacion.test.ts y language.test.ts. Incluye errores conocidos ES/EN, mensaje externo que coincide con catálogo, fallback, estados y parámetros/integridad. Una ejecución.
- Chrome local con Vite E104: seis casos funcionales aprobados. Primer intento se detuvo en page.goto por el límite de carga de 30 s, antes de operar la UI; se interrumpió su cierre bloqueado. Se reanudaron los seis casos pendientes con timeout de 90 s y sin captura de trace. No se repitieron Vitest ni suites de otros módulos.
- Reemplazo de archivo: selección Borrador ñ.png, clase QA/Clase propia ñ y archivo anterior conservados ES→EN→ES con validación de tamaño visible. Ninguna petición al fallar validación. Archivo ficticio válido produce primero un error externo Activo literal; el segundo POST simulado comprueba contenido, clase e ID de reemplazo. Solo éxito limpia File; aviso cambia de idioma.
- Vista: primer GET de contenido simula almacenamiento no disponible, mensaje reactivo ES/EN; segundo GET entrega una imagen PNG ficticia de un píxel, abre diálogo y conserva nombre/vista al alternar desde el selector interior. Archivos Pendiente/Rechazado no ofrecen consulta/descarga; estado y versión anterior se muestran en inglés.
- Solo carga: consulta únicamente catálogo de clases, conserva File/clase, no solicita ni revela listado. Solo lectura: no habilita carga/reemplazo ni acciones de documentos. Estas son comprobaciones del frontend con permisos simulados, no autorización efectiva del servidor.
- Alta de documento: tipo personalizado, país Ecuador, número QA123, emisión 2025-01-15 y motivo exacto conservados en diálogo ES→EN→ES. Error externo literal y posterior guardado simulado verifican payload sin cambios.
- Renovar/completar, marcar error, anular, reemplazar principal y solicitar principal: se abren los cinco diálogos, alternan título y conservan documento/motivo. Solo la solicitud principal se confirma contra API ficticia; se verifica versión/motivo y aviso de aprobación pendiente, sin aplicar una aprobación real. Los otros cuatro diálogos se cancelan: no se afirma que sus mutaciones hayan sido ejecutadas.
- Cada caso registra una sola carga del documento y bloquea tráfico externo y métodos no previstos. API interceptada y respuestas en memoria: cero cargas, descargas, escrituras o aprobaciones reales. No acredita almacenamiento, antivirus, WorkOS, permisos/MFA ni integración backend reales.
- ESLint del lote aprobado; codificación UTF-8 y diff sin errores de espacios aprobados. Tipos globales: salida 2 con los mismos 12 diagnósticos previos de Bóveda, Caja, Contabilidad y Productos de Organización; ninguno en este bloque. No se declara build global aprobado.
- Huellas de 145 archivos anteriores protegidos fuera del bloque: sin cambios.

## Evidencia y límites

Capturas revisadas en el proyecto ChatGPT: outputs/localizacion-clientes-archivos-cierre-20261216/documentos-borrador-english.png y archivos-vista-english.png. La imagen de vista es deliberadamente un píxel ficticio; acredita identidad del archivo y diálogo, no lectura de un documento real.

Los textos nativos del selector de archivo y las restricciones HTML del navegador dependen del idioma del navegador, no necesariamente del selector de Enquo. Se conservan las validaciones existentes; no se sustituyen por nuevas reglas para cambiar esos textos.

Repetición focalizada en PowerShell desde el checkout: $env:E104_SIMULADO='1'; npx --no-install playwright test e2e/localizacion-clientes-archivos.spec.ts --max-failures=1 --timeout=90000 --trace=off. El servidor 127.0.0.1:5176 solo existe durante la prueba; no se ofrece una demo persistente ni una sesión real.

Este cierre no declara completa toda la ficha de Clientes. No se publica ni se avanza al siguiente bloque.