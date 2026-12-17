# Agencias ES/EN — cierre funcional local

2026-12-15, checkout existente: C:/Users/andre/.codex/worktrees/enquo-localizacion-completa/banking-platform-front. Rama `feat/frontend-localizacion-completa-local`, HEAD/base `68ac8bc8f41a9a4e01a478beba2fe85aa46b5cd5`. Cambios de esta entrega sin commit, push ni merge.

## Alcance y reutilización

La pantalla `/organizacion/agencias` y sus diálogos activos de alta/edición, cambio de estado y bóvedas siguen el idioma global. Se reutilizaron los catálogos, formularios, validaciones y pruebas existentes. La ficha de datos se abre en el diálogo de edición; no existe una nueva pantalla de detalle en esta entrega.

Se agregó una sola clave faltante (Teléfono → Phone) y se completó el aviso de cambio de estado mediante el objeto AvisoAgencia ya existente. El aviso cambia al alternar idioma, conservando el ID cuando se genera una solicitud de aprobación. Se adaptó también su consumidor compartido de restauración en Directorios para conservar ese aviso; el resto de Directorios sigue fuera de este cierre.

Se conservan código/ID, ciudad, teléfono, dirección, filtros, selección, borradores, permisos, reglas de Matriz/Sucursal, dependencia entre bóvedas y datos enviados. No se traduce contenido almacenado: nombres de ciudades, códigos propios, direcciones y motivos permanecen literales. Tipos y estados controlados cambian solo en su presentación; sus valores de contrato permanecen iguales. Errores conocidos usan código; errores y bloqueos externos desconocidos conservan su texto. No se modificó backend ni servicios compartidos.

## Evidencia ejecutada

- Vitest: 5 archivos existentes, 60/60 pruebas. agencia-form, aviso-agencia, agencias.contract, CambiarEstadoAgenciaDialog.localizacion y language. Cubren payloads parciales, validación, contratos, mensajes propios/personalizados e integridad del catálogo. No se creó una nueva batería equivalente.
- Chrome instalado, Playwright/Vite E104: cinco escenarios distintos aprobados. Primera ronda 4/4; tras revisión de consumidor compartido se ejecutaron solo restauración y estado (2/2), con un caso repetido justificado. No se repitieron listado, alta ni bóvedas.
- Listado/edición: filtro de código y estado preservados; código, teléfono y dirección exactos con diálogo abierto ES→EN→ES; error de código duplicado simulado cambia de idioma conservando el borrador y payload parcial. Captura inglesa revisada visualmente.
- Alta: error local visible cambia ES→EN; selección de ciudad y tipo, y borrador de código, permanecen al volver a ES. No se envía alta.
- Estado: motivo exacto conservado con diálogo abierto; activación simulada y aviso de éxito ES/EN. Restauración: prueba de regresión confirma POST simulado y aviso del consumidor compartido, sin ampliar el alcance de Directorios.
- Bóvedas: tipo, superior, código, límites y confirmación abiertos preservados ES→EN→ES; requisito externo ficticio permanece literal; no se envía cambio.
- Todas las solicitudes API se interceptan. Los únicos envíos de negocio permitidos por fixtures son edición con error, activación y restauración, todos simulados en Chrome; el resto se bloquea y se comprueba que no hubo solicitudes inesperadas. Cero escrituras reales y ninguna integración real de WorkOS/backend acreditada.
- ESLint focalizado aprobado. Tipos: salida global 2 con 12 diagnósticos previos en Bóveda, Caja, Contabilidad y pantallas de Productos de Organización; ninguno en Agencias ni su consumidor adaptado. Se resolvió el diagnóstico previo de Teléfono; no se declara build global aprobado.
- Terra realizó revisión estática, detectó el consumidor compartido y aprobó la corrección final sin hallar cambios de payloads ni lógica de permisos. El principal ejecutó las pruebas sin competir con suites de agentes.

Captura: outputs/localizacion-agencias-cierre-20261215/edicion-english.png del proyecto ChatGPT. El código y la dirección ficticios permanecen deliberadamente sin traducir.

## Repetición

Desde el checkout en PowerShell: `$env:E104_SIMULADO='1'; npx --no-install playwright test e2e/localizacion-agencias.spec.ts --max-failures=1`. Inicia Vite en 127.0.0.1:5176 mientras dura la prueba y lo cierra al finalizar. No es una URL persistente ni una sesión de negocio real.

No se ejecutaron suites globales ni comprobaciones remotas. El cierre no equivale a integración o despliegue del frontend completo. Se conserva el trabajo pendiente de los demás módulos y se detiene el avance al terminar Agencias.
