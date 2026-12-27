# Auditoría ES/EN

El bloque incluye la bitácora y el selector de usuario, los eventos y su detalle, la pantalla de integridad y las alertas con revisión y edición de reglas. La interfaz usa el idioma elegido al renderizar, incluidas etiquetas accesibles, campos obligatorios, validación, filtros, paginación y estados conocidos. Las fechas de alertas y verificaciones conservan la zona America/Guayaquil.

El selector conserva los valores que viajan al servidor. Las etiquetas de módulos, operaciones y eventos conocidos se basan en el diccionario local. Los códigos desconocidos se muestran en inglés tal como llegan. En español se conserva la presentación anterior, que separa algunos códigos en palabras y ajusta acentos. Las descripciones del registro y los filtros de texto conservan el formato anterior en español y el texto recibido en inglés. Los nombres de reglas, agencias y usuarios, notas y cambios registrados son datos. Los documentos de exportación se generan en el servidor.

## Evidencia local

- TypeScript de la aplicación pasó con `tsc -p tsconfig.app.json --noEmit`.
- Vitest pasó 35 pruebas en cuatro archivos de Auditoría. La prueba nueva de DetalleEvento renderiza ES y EN con un registro ficticio y verifica etiquetas, resultado, severidad, código desconocido y descripción personalizada. La tabla compartida conserva su prueba EN.
- La primera ejecución detectó que faltaba registrar el dominio en la lista de catálogos comprobados. Tras corregirlo, pasaron las 11 pruebas de idioma.

La prueba de renderizado usa datos ficticios y un proveedor de idioma explícito. Tareas sigue como bloque independiente.

## Cierre local y navegador

- Base `c296c3e2f359f3e96f2d6f8f89503dc0580f1484`, rama `feat/frontend-auditoria-idioma-local`. Compilación y lint del diff (15 archivos) correctos.
- Tres escenarios Chrome distintos aprobados: consulta/detalle (10,332 s), integridad (4,500 s) y alertas (42,937 s). Todos con API interceptadas. Las consultas POST de opciones y búsqueda se responden en memoria; las acciones de negocio y los orígenes externos se bloquean. No hubo recargas dentro de los recorridos ni escrituras reales.
- Consulta: validación ES/EN, fechas, IP, traza y resultado original conservados, payload de búsqueda comprobado, navegación al detalle y contenido personalizado intacto. Integridad: rango inválido traducido y valores preservados; no se ejecutó una verificación. Alertas: nota exacta con espacios, validación visible, regla seleccionada, umbral, ventana, agrupación, estado y filtro conservados durante la alternancia.
- El cambio de idioma con un diálogo abierto usa la simulación explícita del estado existente; no acredita un selector accesible desde el modal ni añade uno. Fuera de los diálogos se usa el selector real del encabezado.
- El primer recorrido de alertas detectó la etiqueta Nota de revisión aún en español. Se corrigió sólo esa etiqueta, conservando la constante de validación. Se repitieron compilación, lint del archivo y únicamente alertas; los otros dos escenarios y las pruebas unitarias no se repitieron.
- Terra revisó los datos simulados y el diff, incluida la corrección final. Roles, contratos, argumentos de mutación, valores de opciones y diseño conservados. El guard compara 11 fuentes; sólo detectó renombrar la variable de una clave de encabezado de tabla, conservando el mismo literal. UTF-8: 17 archivos sin errores.
- Evidencia en outputs del proyecto: `auditoria-types.log`, `auditoria-vitest.log`, `auditoria-language-fixed.log`, `auditoria-build-final.json`, `auditoria-lint-final.json`, `auditoria-build-fix.json`, `auditoria-lint-fix.json`, `auditoria-guards-fix.json`, `auditoria-chrome.json` y `auditoria-chrome-alertas.json`.

Los recorridos representan un administrador simulado. No certifican WorkOS real, todos los roles, variantes de errores, revisiones guardadas, aprobaciones ni exportaciones del backend. No se publicaron cambios ni se ofrece una demo persistente.
