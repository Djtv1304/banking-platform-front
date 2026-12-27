# Localización ES/EN

La interfaz usa el catálogo de `src/shared/i18n` y el estado de idioma existente. El selector permite Español y English; la elección explícita se guarda en `localStorage` cuando está disponible. Sin una elección guardada, el código actual inicia en español. La detección inicial del navegador descrita en versiones anteriores no está activa; cualquier cambio de esa política se acordará antes con Andrés. El estado cambia sin recargar; la cobertura por ruta debe verificarse en la [matriz](localizacion-matriz.md).

Los textos propiedad del frontend se traducen con claves explícitas y parámetros para valores variables. No traduzcas texto libre, nombres ni descripciones ingresadas por usuarios mediante coincidencias arbitrarias. Los valores base solo pueden localizarse cuando exista evidencia de su código estable y del valor original de cada campo; conserva las personalizaciones. Sin información de procedencia, un valor reingresado idéntico al original no puede distinguirse de la semilla.

Usa `Intl` y los formatos existentes para fechas y números según idioma, cuidando que formatos financieros y moneda respeten su significado. Maneja errores mediante códigos documentados cuando sea viable, con un mensaje alternativo seguro; no supongas que cualquier mensaje externo es una clave de traducción. Documentos generados por backend y mensajes de proveedores externos dependen de sus respectivas implementaciones y contratos; no se demuestra su traducción por cambiar el frontend.

El selector sigue como orientación las guías [USWDS para dos idiomas](https://designsystem.digital.gov/patterns/select-a-language/two-languages/), [pruebas de accesibilidad USWDS](https://designsystem.digital.gov/components/language-selector/accessibility-tests/) y [W3C sobre navegación de idioma](https://www.w3.org/International/questions/qa-navigation-select). Las fuentes orientan el diseño; no certifican este componente. Verifica teclado, foco, contraste, zoom y lector de pantalla en el contexto real. La elección inicial del navegador es una aproximación y siempre puede corregirse manualmente; [W3C explica los límites de la negociación y la persistencia de la elección](https://www.w3.org/International/questions/qa-when-lang-neg).

La matriz distingue implementación de verificación y debe actualizarse con escenario, rol, diálogos, datos simulados y resultado. No retirar restricciones de idioma para páginas sin cobertura comprobada. Las pruebas simuladas no acreditan integración real con WorkOS ni servicios externos.

## Auditoría y pruebas locales

La matriz conserva un inventario histórico orientativo; no certifica cobertura. La prueba language.test.ts comprueba integridad del catálogo y resolución de preferencia.

Los escenarios de localización de este corte usan E104_SIMULADO=1, Vite y Chrome con API interceptadas. No equivalen a una demo persistente ni a una integración real. Consulta el informe de cierre local para los resultados actuales; el informe del PR conserva su alcance histórico.

## Cortes validados

El [recorte histórico del PR](localizacion-pr.md) y el [cierre local posterior](localizacion-cierre.md) tienen bases distintas. Los informes individuales y la matriz conservan evidencia histórica; no sustituyen las comprobaciones del conjunto integrado.

Las pruebas de los bloques cerrados se reutilizan en e2e/localizacion-*.spec.ts. Para ejecutarlas con Vite y Chrome, usa E104_SIMULADO=1 y selecciona los escenarios del bloque. Los escenarios usan respuestas simuladas. La ronda final aislada añade un destino local que deniega peticiones no cubiertas por los mocks y un proxy de Chrome que bloquea los demás destinos. El informe final registra las comprobaciones y los rechazos observados; no se presupone una interceptación universal de los fixtures históricos. Las pruebas no acreditan WorkOS real ni operaciones de negocio.

Los escenarios de Productos se describen en [su informe](localizacion-productos.md). Las pruebas usan sesiones simuladas temporales.

La validación de integración usa los comandos del repositorio: npm run typecheck, npm run lint -- --max-warnings=0, npm test y npm run build. Se ejecutan una vez sobre el conjunto final y se repiten solo los checks afectados por una corrección.
## Selector de idioma aprobado

El selector del portal se mantiene compacto junto al perfil, sin duplicarse en diálogos; el acceso inicial conserva su selector. Consulta [el comportamiento aprobado y sus pruebas](selector-idioma.md). Las pruebas de reactividad con un modal abierto se identifican como simulación de estado, no como interacción real con el encabezado.


El [conjunto integrado preparado para PR en borrador](localizacion-pr-completa.md) registra la base y validación posteriores, conservando el carácter histórico de los cortes anteriores.
