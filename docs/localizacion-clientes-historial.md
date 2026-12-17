# Clientes: historial ES/EN — cierre funcional local

2026-12-16. Checkout existente C:/Users/andre/.codex/worktrees/enquo-localizacion-completa/banking-platform-front; rama feat/frontend-localizacion-completa-local, HEAD 68ac8bc8f41a9a4e01a478beba2fe85aa46b5cd5. Sin commit, push ni merge.

## Alcance

Historial de cambios en diálogo y acceso restringido, títulos, encabezados, fecha visible, paginación, vacío y reintento. Se retiraron los scopes de español de ambos accesos y se reutilizó el selector en el diálogo. La vista restringida también permite seguir el idioma al componente de auditoría ya localizado, sin modificarlo.

No existen filtros de historial en esta UI: no se añadieron. Cliente, página, permisos, claves de consulta, GET y parsing de observaciones mantienen su comportamiento. Motivos, valores anteriores/nuevos, nombres, IP, identificadores y códigos técnicos de operación/campo recibidos se conservan literales; no se infieren etiquetas de un contrato backend no documentado.

La fecha adapta solo el día al idioma, conservando reloj, precisión y zona textual recibida. datetime mantiene el valor original, incluidos timestamps sin zona. Se conserva la prioridad de columna propia frente al JSON legado y la distinción de false/null/texto libre.

PaginacionClientes y ErrorClientes reutilizados traducen sus textos propios; el helper compartido de errores conserva mensajes externos desconocidos. El catálogo existente cubría la vista; se añadió únicamente Historial del cliente → Client history al catálogo de administración para el título observado en la captura.

## Evidencia

- Ligero implementó fuente y pruebas de fecha: 42/42 en historial.test.ts y lib/gestion-clientes.test.ts; lint de HistorialCliente, consulta-clientes, historial y su test aprobado. Principal reutilizó esa ejecución y no repitió esos archivos.
- Integración: 41/41 en language, GestionCliente, FichaClientePage, API gestion-clientes y TablaEventos. Total: 83 pruebas distintas aprobadas en siete archivos.
- Terra revisó por lectura fuente, preservación temporal, datos/JSON y paginación; no detectó defectos bloqueantes en lo revisado ni ejecutó suites.
- Chrome: cinco escenarios distintos aprobados. Diálogo con cliente 42 y página 2 ES→EN→ES, valores Activo/Guardar y motivos propios intactos, legado JSON false/texto libre, enlace de aprobación y datetime originales. Acceso restringido con historial y auditoría, paginación independiente y sin solicitar ficha. Error externo Activo literal con reintento traducido. Vacío y paginación deshabilitada. Sin permiso: sin historial visible ni GET de historial/auditoría.
- Todas las API se interceptan y las escrituras/tráfico externo se bloquean; cada caso verifica una sola carga del documento. Cero datos o cambios reales. No demuestra permisos efectivos, WorkOS ni integración/persistencia backend.
- Primera ejecución Chrome se detuvo por una aserción de motivo exacto que comparte celda con enlace de aprobación. Se precisó el localizador y pasaron los cinco casos. La revisión de captura detectó el título aún en español: se añadió su clave y se repitieron solo language.test.ts (11/11), lint de los dos archivos afectados y el caso del diálogo (1/1). Un filtro con ancla no seleccionó pruebas; se corrigió sin ejecutar otros escenarios.
- Lint focalizado, UTF-8 y diff sin errores de espacios aprobados. La última ejecución global de tipos devolvió los mismos 12 diagnósticos previos al módulo en Bóveda, Caja, Contabilidad y Productos de Organización, ninguno en Historial; fue anterior a la última adición de un literal al catálogo. No se declara build global aprobado.
- Huellas de 167 archivos anteriores protegidos fuera del bloque: sin cambios. Los avances ajenos se conservan.

Captura revisada: outputs/localizacion-clientes-historial-cierre-20261216/historial-pagina-english.png del proyecto ChatGPT, con página 2 y datos personalizados deliberadamente en español.

Repetición focalizada desde el checkout, PowerShell: $env:E104_SIMULADO='1'; npx --no-install playwright test e2e/localizacion-clientes-historial.spec.ts --max-failures=1 --timeout=90000 --trace=off. Vite usa 127.0.0.1:5176 durante la prueba y se cierra al terminar; no es demo persistente.

## Futuro PR

Se preparó [alcance y descripción local del PR acumulado](localizacion-pr-acumulado.md), sin operación en GitHub. Hay avances parciales mezclados y 12 errores globales del checkout que no se han contrastado con develop vigente. El PR debe separar lo verificado; el merge requiere resolver la integración y cumplir checks/revisiones/protecciones. No se debe omitir esa validación porque los casos simulados funcionen.

Este cierre solo corresponde al Historial de Clientes. No se declara completa toda la ficha, todo Auditoría ni todo el frontend.