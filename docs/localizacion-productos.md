# Productos en español e inglés

Trabajo local en la rama `feat/frontend-productos-localizacion-local`, base `21df78b6` de `develop`. La selección de idioma se aplica a las cinco pantallas de Productos, incluidas las pestañas de condiciones, cupos, restricciones y configuración.

| Superficie | Cobertura de interfaz |
| --- | --- |
| Consulta y tipos de productos | Grupos, búsqueda, filtro de estado, tarjetas, formulario y catálogo de tipos. |
| Detalle de producto | Acciones de estado, vínculos, edición, alta de modelo y parámetros del borrador. |
| Ficha de modelo | Elegibilidad, condiciones, cupos, cargos, restricciones, acciones y cuentas contables incorporadas. |
| Condiciones y programación | Pestañas, formularios de vigencias, validaciones, confirmación, lectura de vínculos e historial. |
| Numeración | Regla, prefijo, ejemplo, estado, restricciones y solicitud de aprobación. |

Se traducen los nombres y descripciones de los grupos base por código estable y coincidencia exacta del valor original de cada campo. La migración de grupos `202611291000_productos_grupos.up.sql` documenta CTA, TAR, CRE e INV. Si se reingresa el texto original exacto, el contrato actual no distingue su procedencia. Los nombres, las descripciones, los códigos y los valores personalizados se presentan tal como fueron guardados. Los detalles devueltos como texto libre por servicios se conservan cuando el contrato carece de un código aplicable. La acción de impresión conserva el documento entregado por el servicio.

## Prueba en Chrome con datos simulados

Desde esta rama, establece `E104_SIMULADO=1` y ejecuta `npm exec playwright test e2e/localizacion-productos.spec.ts`. Playwright abre Vite en `http://127.0.0.1:5176` y Chrome intercepta todas las API. El servidor existe durante la prueba. El ejemplo de numeración responde en memoria y las escrituras de negocio reciben 405.

El escenario de la consulta mantiene selección, filtro, borrador y validación al alternar de Español a English y regresar desde el diálogo. El recorrido de las fichas comprueba el código inicial `APO001-STD` y conserva los textos propios y las entradas de programación y numeración. El escenario de solo lectura comprueba que las acciones de programación siguen ocultas en ambos idiomas.

## Resultados locales

- Chrome, 3 de 3 recorridos aprobados. La primera ejecución confirmó detalle, ficha, programación, configuración, numeración y solo lectura. En la consulta detectó dos selectores en Tipos de productos. Tras conservar el selector que proporciona el catálogo, pasó la repetición focal de la consulta. Todos los recorridos aprobaron la comprobación de cero escrituras de negocio.
- Vitest, 88 pruebas distintas aprobadas en 12 archivos, incluido el catálogo de idiomas. Se repitieron los dos archivos afectados por el ajuste de aserciones de español con tildes y la cobertura de los nombres propios en el resumen en inglés.
- La demo usa el frontend y datos ficticios. Las solicitudes efectivas, impresión del documento externo, integración de WorkOS y otras superficies ajenas a Productos quedan fuera de estos escenarios.

La [matriz de cobertura](localizacion-matriz.md) distingue el alcance implementado y el recorrido probado.

## Corrección posterior del selector

Por instrucción de Andrés se retiró el selector de todos los diálogos y se compactó solo el del encabezado. Se conserva el inicio de sesión. Los tres recorridos anteriores son evidencia histórica previa a este cambio; los dos que cambiaban idioma desde un modal deben adaptarse antes de volver a contarse como vigentes. La corrección aprobó un escenario Chrome nuevo de encabezado/diálogo y 18 pruebas compartidas, build y lint. Ver [investigación y verificación](selector-idioma.md). No se afirma cierre final de todas las pruebas de Productos tras este cambio de interacción.


## Adaptación de recorridos al selector definitivo

Se adaptaron los dos escenarios afectados al selector exclusivo del encabezado. La consulta abre y valida Nuevo subproducto separadamente en español e inglés, seleccionando cada idioma antes de abrir el formulario, y comprueba los filtros y valores personalizados con el modal cerrado. Tipos de productos, parámetros y programación se abren separadamente en ambos idiomas. Las comprobaciones de borrador abierto, validación y programación reactivos se identifican como SIMULACIÓN de estado en Playwright, mediante el store existente, manteniendo el foco modal y sin representar una interacción del usuario.

Los dos escenarios modificados quedan **pendientes de volver a ejecutar**. El escenario de solo lectura y el escenario focal de selector compacto conservan su evidencia previa. También queda pendiente la comprobación focal de las etiquetas contables integradas en la ficha. La prueba requiere datos simulados y ninguna escritura de negocio.
