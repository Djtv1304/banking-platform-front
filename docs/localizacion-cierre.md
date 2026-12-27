# Cierre local ES/EN

Base local 59c35941. El encabezado y la navegación siguen el idioma del portal también en ATM y Auditoría. La ficha incorpora Situación financiera y Productos. Se traducen los requisitos conocidos y se conserva el identificador del archivo faltante. El selector permanece en acceso y encabezado.

Se ajustaron avisos compartidos, validación de monto, opciones de catálogo, piezas de efectivo, límites operativos, reglas de exoneración, detalle de aprobación, estados financieros y seguro de depósitos. Los datos ingresados y los detalles externos quedan en su idioma de origen.

## Recorrido de cierre verificado

Se ejecutó e2e/localizacion-cierre.spec.ts con E104_SIMULADO=1 y el servidor local aislado. El asesor ficticio registra un borrador de 37 meses sin enviarlo. El cambio ES → EN → ES debe conservarlo y mostrar el requisito QA_42. Una recarga explícita cambia el escenario a cliente habilitado y se repite la alternancia. Se bloquean las escrituras y se responde a la renovación de sesión en memoria. El escenario no acredita autenticación real.

## Evidencia y límites

Vitest local en Windows, 83 casos distintos de diez archivos. En la primera ejecución pasaron 82. La ficha aún esperaba un bloque forzado a español. Se ajustó la prueba para comprobar la pestaña de Riesgo con permiso y el título de Productos en inglés. Solo se repitió el archivo de ficha y pasaron sus seis casos.

Se verificaron el selector de catálogo, la ficha, habilitación y su indicador, vigencia y alcance de límites, seguros y su componente, comisiones y presentación de aprobaciones. La alternancia en navegador se documentará por recorrido ejecutado. Los formularios de límites, reglas, detalle de aprobación y resúmenes contables tienen revisión de fuente y pruebas de sus dependencias. El borrador se comprueba antes de salir de la pestaña financiera, porque al salir se desmonta. La prueba de Productos se hace por separado dentro de la misma ficha.

## Resultado final del conjunto

La implementación local acordada queda cerrada con revisión de fuente y pruebas representativas. El inventario del router no encontró otra pantalla canónica montada bajo Dashboard fuera de la cobertura; login y el simulador ATM tienen sus propios cierres. Se excluyeron archivos sin consumidor montado, redirecciones, datos libres, servicios alojados y documentos externos. Esta conclusión no afirma haber probado todas las combinaciones de roles y estados.

| Requisito | Evidencia y resultado |
| --- | --- |
| Tipos y compilación | npm run typecheck aprobó; npm run build aprobó y se repitió tras la extracción del componente del router, incluido tsc -b. |
| Lint | Ronda completa con un error de Fast Refresh; se extrajo SinPermisoAgencias con cuerpo idéntico, sin cambiar reglas lint. Los cinco archivos afectados y después el archivo del harness aprobaron lint. |
| Pruebas unitarias | 2183 casos de 253 archivos aprobados, sin omisiones. Primera ronda 2182/2183; se corrigió la presentación de los códigos contractuales DEUDORA/ACREEDORA y se repitieron solo cuenta-contable.test.ts y LibroMayorPage.test.tsx. Se conservaron los resultados no afectados. |
| Navegador | 120 escenarios distintos de 32 archivos aprobados, sin omisiones. Primera ronda 118/120; solo se repitieron los dos harness de reincorporación tras poner su selector de prueba en un header hermano de main. La aplicación y sus permisos no cambiaron por ese arreglo. |
| Idioma instantáneo y borradores | Los recorridos comprueban ES/EN/ES, filtros, selección y borradores. En el cierre, el borrador financiero se comprueba antes de cambiar de pestaña; una recarga explícita cambia la respuesta simulada de habilitación y no se usa para aplicar el idioma. |
| Encabezado y selector | La aserción compartida exige Idioma o Language según selección. En producción solo hay dos usos de LanguageMenu: encabezado compacto junto al perfil y login. Ningún selector añadido a diálogos. |
| Datos y lógica | Revisión Terra por grupos y guard de atributos, estilos y argumentos; IDs, valores, permisos y detalles externos preservados. Los datos base se localizan por código y original por campo; un valor idéntico reingresado sigue siendo indistinguible. |
| Codificación | Comprobación global aprobada; se repitió solo para archivos corregidos. |
| Red y servicios | Preflight real de Chrome permitió su origen local y denegó otro loopback y HTTP/HTTPS externos mediante un servidor propio que no abre conexiones salientes. Vite usa ese mismo destino DENY. El probe devolvió el marcador 403; fue la única petición API que escapó a fixtures en la ronda global. No se usaron backend, WorkOS ni datos de negocio reales. |

El aislamiento es exclusivo del proceso de pruebas; no modifica configuración compartida. El runner local se conserva en outputs/ejecutar-localizacion-aislada.cjs del proyecto, con destinos efímeros propios y cierre al finalizar. El global duró aproximadamente 10 minutos y 38 segundos; la repetición de los dos casos unos 13 segundos, sin repetir los 118 aprobados.

## Evidencia reproducible

En outputs del proyecto se conservan los resultados originales y las consolidaciones: cierre-types-global.json, cierre-lint-global.json, cierre-build-global.json, cierre-vitest-global.json, cierre-vitest-fix.json, cierre-vitest-consolidado.json, cierre-utf8-global.json, cierre-lint-fix.json, cierre-build-fix.json, cierre-utf8-fix.json, cierre-lint-harness.json, cierre-utf8-harness.json, cierre-guards-fix.json, cierre-red-preflight.json, cierre-red-rechazos.json, cierre-chrome.log, cierre-chrome-consolidado.json y la carpeta cierre-chrome-reincorporacion. La consolidación no borra fallos anteriores ni presenta las repeticiones focales como otra ronda global.

La huella de fuentes y configuración validada es ed7b674412c6c718de99f826ba158cda7de9f88615f5d3c5af33020a6a48135c (SHA-256 de los archivos enumerados en cierre-fuente-harness.json). Se volvió a comprobar antes del commit; los cambios posteriores son solo esta documentación.

## Alcance y publicación

Se conservan el diseño aprobado y el selector compacto B, sin cambios nuevos de detección inicial del navegador. Las traducciones solo afectan presentación del frontend, no información guardada. Los archivos CSV/PDF del backend, los textos alojados de WorkOS, nombres y descripciones personalizados y mensajes externos desconocidos conservan su origen. No hay URL de demo persistente ni verificación de identidad o operaciones reales; los escenarios son simulados.

El arreglo del selector se integró anteriormente en el PR #348. Este conjunto posterior permanece exclusivamente local, sin push, PR nuevo, merge ni cambios en Azure, WorkOS o Cloudflare. Los informes del PR #338 y de los módulos conservan sus fechas y bases; el presente cierre es la evidencia actual del conjunto local. No se presenta CI o preview remota para código que no se ha publicado.
