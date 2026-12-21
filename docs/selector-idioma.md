# Selector de idioma: corrección local y decisión de diseño

## Corrección autorizada

Se retiraron el selector y su propiedad de habilitación de los diálogos y formularios embebidos. En el portal autenticado solo queda el control del encabezado, compacto (36 × 36 px, icono, nombre accesible y título Idioma/Language). Su posición no cambia. El componente conserva la presentación anterior por defecto para el inicio de sesión; LoginPage.tsx no se modifica. Se conservan traducciones, opciones, persistencia y lógica de formularios. No se cambia la contención del foco ni se permite interactuar con el encabezado detrás de un modal.

## Investigación de lectura, sin implementar propuestas

- USWDS recomienda ubicación superior consistente y un elemento independiente: https://designsystem.digital.gov/patterns/select-a-language/two-languages/
- W3C recomienda que el acceso a otros idiomas sea reconocible y visible: https://www.w3.org/International/questions/qa-navigation-select
- Conservar Español / English, atributos lang, orden estable y selección radio. Evitar banderas y no depender solo de códigos ES/EN.
- WCAG 2.5.8 establece objetivos de 24 × 24 CSS px o excepciones de espaciado; no impone 44 px a este control: https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
- APG exige mantener el foco dentro de un modal: https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/
- Interacción por teclado del menú: https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/
- Detectar el idioma del navegador es una aproximación, no una obligación; la elección explícita debe persistir: https://www.w3.org/International/questions/qa-when-lang-neg

Recomendación pendiente de aprobación visual: mantener un control compacto e independiente junto al avatar. Comparar con el encabezado actual mediante dos bocetos; no confundir junto al perfil con oculto dentro de su menú. Las fuentes no fijan la posición exacta ni prohíben por sí mismas duplicar controles. La retirada responde a la instrucción de Andrés.

El código actual inicia en español si no hay preferencia guardada, aunque la guía histórica describe detección del navegador. Se registra la discrepancia; esta corrección no cambia ese comportamiento. Antes de modificarlo, acordar la política con Andrés.

## Método para cambios posteriores

1. Definir ubicación, etiqueta y funcionamiento esperado con dos alternativas visuales concretas.
2. Obtener aprobación del boceto antes de reubicar o rediseñar.
3. Implementar solo la opción elegida y verificar teclado, foco visible, zoom 200 %, móvil, selección actual, persistencia y cambio sin recargar.
4. Mantener inicio de sesión y no introducir controles de prueba en los diálogos de producción.

Las pruebas históricas que abren el selector dentro de un modal ya no describen una interacción disponible. No se contarán como pruebas vigentes tras esta corrección. La reactividad de un borrador abierto puede probarse mediante estado simulado, distinguiéndola del recorrido real del usuario; no se desactiva el foco modal para conseguirlo.

## Verificación de esta corrección

Build y tipos aprobados; lint de archivos afectados sin avisos; diff sin errores. Pasaron 18 pruebas existentes de catálogo y formulario de confirmación. Un escenario focal en Chrome aprobó dimensiones 36 × 36, ausencia de selector en el diálogo, foco contenido con Tab, apertura del menú con Enter, traducción del formulario abierto después de elegir English y persistencia tras recarga. La primera ejecución falló porque el fixture forzaba español en cada navegación; corregido solo ese fixture y repetido el caso afectado. API simulada, cero escrituras reales. Vite usó fuente alternativa por el enlace local de dependencias; no es aprobación visual final ni prueba de zoom/móvil. LoginPage.tsx no presenta diff frente a HEAD y el selector por defecto mantiene su presentación.

Todo queda local en feat/frontend-productos-localizacion-local, sin push ni merge. La investigación no autoriza otra reubicación o cambio de diseño.
