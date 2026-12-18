# Verificación de la ronda final

La comparación se realizó contra `develop` del frontend en `1c5a70e` y con el backend en `674a121d`. Playwright ejecutó 318 escenarios distintos de los 46 archivos de pruebas. Tras repetir los casos afectados por la integración y ejecutar los simuladores en su modo correspondiente, pasaron 297 escenarios. Los 21 fallos de la tabla se reprodujeron en una copia de `develop` con el mismo contrato del backend.

Pasaron los 164 escenarios de la regresión funcional de la ronda, incluidos Comisiones y Exoneraciones, Caja, Contabilidad y pagos. También pasaron 2.145 pruebas unitarias del frontend, 93 pruebas unitarias de Caja y ATM del backend en una copia aislada, la compilación, ESLint y la comprobación de codificación. Las pruebas no certifican las migraciones en el entorno desplegado.

## Fallos reproducidos en `develop`

| N.º | Prueba | Resultado observado |
| --- | --- | --- |
| 1 | `preferencia-idioma.spec.ts` · Primera visita con `es-EC` | El menú no muestra la abreviatura `es` que busca la prueba. |
| 2 | `preferencia-idioma.spec.ts` · Primera visita con `en-US` | El documento queda en `es` cuando la prueba espera `en`. |
| 3 | `preferencia-idioma.spec.ts` · Primera visita con `fr-FR` | El menú no muestra la abreviatura `es` que busca la prueba. |
| 4 | `preferencia-idioma.spec.ts` · Preferencia de sistema anterior | El documento queda en `es` cuando la prueba espera `en`. |
| 5 | `preferencia-idioma.spec.ts` · Primera preferencia compatible del navegador | El documento queda en `es` cuando la prueba espera `en`. |
| 6 | `preferencia-idioma.spec.ts` · Selección con teclado y persistencia del tema | La prueba no encuentra la opción `Inglés` para verificar el foco. |
| 7 | `preferencia-idioma.spec.ts` · Registro en curso y validación | La prueba no encuentra el elemento `Idioma` con rol `menuitem`. |
| 8 | `preferencia-idioma.spec.ts` · Formulario empresarial y validación | La prueba no encuentra el selector con etiqueta `Client type`. |
| 9 | `preferencia-idioma.spec.ts` · Filtros de búsqueda y pestaña de ficha | La prueba no encuentra el elemento `Idioma` con rol `menuitem`. |
| 10 | `preferencia-idioma.spec.ts` · Borrador del cliente en el diálogo de edición | La prueba no encuentra la opción `Inglés` en el diálogo. |
| 11 | `preferencia-idioma.spec.ts` · Cambio de idioma desde Inicio y recarga | La prueba no encuentra el elemento `Idioma` con rol `menuitem`. |
| 12 | `preferencia-idioma.spec.ts` · Editor de accesos y conservación del borrador | La prueba no encuentra el elemento `Idioma` con rol `menuitem`. |
| 13 | `productos-asociaciones.spec.ts` · Reutilización de tasas y cargos en modelos | La prueba no encuentra la casilla `#vin-com-5`. |
| 14 | `productos-asociaciones.spec.ts` · Herencia y exoneración propia | La prueba no encuentra `#vin-com-5` para verificar que esté deshabilitada. |
| 15 | `productos-asociaciones.spec.ts` · Consulta sin permiso de escritura | La prueba no encuentra la pestaña `Numeracion`. |
| 16 | `revision-credito.spec.ts` · Primer voto con permiso | La prueba no encuentra el botón de la solicitud `QA-0007`. |
| 17 | `tarjeta-debito.spec.ts` · Selección de agencia y aprobación | El cambio de agencia conserva `/solicitar-tarjeta`. La prueba espera `/`. |
| 18 | `usuarios.spec.ts` · Edición propia y asignación de roles | El cambio de agencia conserva `/usuarios/30`. La prueba espera `/`. |
| 19 | `productos.spec.ts` · Alta, edición y duplicado de producto borrador | La prueba no encuentra el botón `Nuevo modelo comercial`. |
| 20 | `productos.spec.ts` · Alta de subproducto y validación de edades | La creación del producto previo recibe HTTP `400`. La prueba espera `201`. |
| 21 | `agencias.spec.ts` · Alta inactiva mediante teclado | El campo `Código` existe, pero no recibe el foco al abrir el diálogo. |

Los resultados comparativos locales de `develop` están en `test-results/frontend-develop-1c5a70e/test-results/`. Los lotes `ronda-actualizada-idioma`, `ronda-actualizada-regresion-comparacion`, `ronda-actualizada-integrado-comparacion` y `ronda-agencias-comparativa` registran respectivamente 12, 6, 2 y 1 fallos en sus archivos `.last-run.json` y `error-context.md`. Las trazas se guardan fuera de Git.
