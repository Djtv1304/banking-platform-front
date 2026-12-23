# Localización de Contabilidad ES/EN

## Alcance

Se localizan etiquetas y ayudas propias de plan de cuentas, cuentas por producto, fecha y cierres, libros y balance, asientos, plantillas y tipos/conceptos. La presentación usa códigos contables cerrados cuando se conocen. Nombres y descripciones proporcionados por el servicio se muestran literalmente, incluso cuando parecen códigos. Sin evidencia de origen, no es posible distinguir una semilla de un nombre idéntico introducido por el usuario.

Los códigos, importes, fechas ISO, permisos, filtros y payloads conservan su significado. Las fechas localizadas de consulta no modifican los valores de los formularios. Los documentos y datos del servicio permanecen como los entrega su origen.

## Verificación

El archivo `e2e/localizacion-contabilidad.spec.ts` contiene cinco escenarios ejecutados y aprobados en Chrome, con rol CONTADOR y datos simulados:

- Plan de cuentas: consulta, búsqueda por código, diálogo de edición de nombre, validación y borrador conservados al cambiar ES→EN→ES.
- Libro mayor: cuenta con nombre personalizado, consulta de movimientos, fechas y créditos contables.
- Asiento manual: concepto, cuenta, glosa y montos de débito y crédito conservados.
- Fecha contable: cierre diario con confirmación y aviso de éxito reactivo. El único POST de negocio permitido se intercepta localmente y devuelve una respuesta ficticia; el cuerpo se comprueba y no llega al backend.
- Plantillas: listado con nombre propio y filtro de búsqueda preservado.

Con un diálogo abierto, el helper simula el cambio de estado del idioma porque el selector permanece en el encabezado. Las demás alternancias usan el selector. Todas las API se interceptan; otros orígenes y las demás escrituras de negocio se bloquean. Chrome aprobó los cinco recorridos: plan 6,9 s; mayor 4,2 s; asiento manual 4,0 s; cierre ficticio 3,3 s y plantillas 3,8 s. La ejecución completa duró 27,5 s, sin casos omitidos, fallidos o inestables. Tras revisar la fuente se habilitó el idioma para el prefijo de Contabilidad; las demás restricciones se conservan.

Las pruebas unitarias de `localizacion-contabilidad.test.ts` cubren nombres literales, códigos conocidos y desconocidos, errores de origen propio frente a respuestas externas y confirmaciones reactivas de cuentas, feriados y conceptos. `VerificacionesCierre.test.tsx` comprueba los tres estados del contrato, el tono y el contenido externo literal mediante un sustituto de presentación SSR. Una ronda focal de remates ejecutó 92 pruebas de 12 archivos y pasó tras corregir dos fallos de la ronda previa. La ronda posterior ejecutó 178 pruebas de 17 archivos: 177 pasaron y falló una expectativa histórica que humanizaba un código desconocido. Se corrigió esa expectativa y se repitió solo el archivo afectado (29 pruebas aprobadas). Las rondas se solapan y no se suman. El chequeo de tipos terminó con código 0. La última extracción del helper UI para cumplir React Refresh se verificó con ocho pruebas de consumidores y lint de los tres archivos afectados; otros ocho casos verificaron naturaleza y saldo. Son repeticiones focales y no se suman como pruebas nuevas. El build final tras la extracción pasó con salida 0. Lint del conjunto detectó únicamente ese export no componente; se resolvió moviendo el helper a la librería del módulo, sin desactivar reglas, y el lint focal pasó. No se acredita integración real con servicios ni publicación.

Para los demás diálogos y variantes, la evidencia disponible es revisión de fuente y pruebas unitarias aplicables. El inventario y la matriz distinguen esos casos del recorrido Chrome.

## Cierre local

Fuente revisada por Terra; tipos y build aprobados. Guardas de 75 fuentes comparables y UTF-8 de 84 archivos sin errores. Las únicas diferencias protegidas revisadas manualmente son títulos de vacío localizados (Conceptos/TiposAsiento) y el cambio de nombre de una variable de key en Manifiesto: conservan carga, error, reintento y claves estables. No cambian estilos ni argumentos protegidos de mutaciones y campos. La revisión de código y los cinco escenarios son representativos; no acreditan todas las variantes de diálogos ni un servicio real.

El control de render del selector encuentra solo las instancias del encabezado y del inicio de sesión. Las llamadas API, los estados del contrato, los valores de formularios, los datos propios del cliente y los mensajes externos desconocidos se conservan. No se modificaron backend, servicios compartidos ni documentos generados por el servicio. Sin publicación ni merge.

Evidencia en outputs del proyecto: contabilidad-build-refresh.json, contabilidad-lint-final.json (fallo inicial del helper), contabilidad-remates-refresh-lint.log/.exit (corrección), contabilidad-guards-refresh.json, contabilidad-language-render-check.log y contabilidad-chrome.json y contabilidad-chrome-exit.json. Los informes previos conservan los resultados parciales y sus correcciones; no sustituyen estos resultados finales.
