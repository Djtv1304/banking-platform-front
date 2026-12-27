# Reportes ES/EN

En `/reportes` y `/reportes/:codigo` se localizan el catálogo, títulos y etiquetas accesibles, estados, validación, filtros, acciones de exportación, vista previa, totales y paginación. El idioma no forma parte de la clave de consulta ni del formulario. La zona horaria sigue siendo la de Guayaquil. No hay diálogo propio. Los controles de fecha nativos dependen del navegador.

## Datos y fuentes primarias

El mapa de [presentación](../src/features/reportes/lib/presentacion.ts) compara el código de reporte y cada valor original por separado. Para filtros, columnas y opciones comprueba además el nombre o clave del campo. Mantiene nombres personalizados, etiquetas ajenas, opciones desconocidas y valores de envío. Si se vuelve a escribir exactamente el original, el contrato no permite distinguirlo de la semilla. La agrupación y el orden usan datos originales. En un grupo mixto con módulos personalizados se conserva el encabezado común original.

Evidencia leída en la rama [develop del backend](https://github.com/hugo-chicaiza/Banking-Platform/tree/develop/Backend/app/modules/reportes). La tabla identifica definiciones de filtros, columnas y opciones por blob y las semillas de nombre y módulo en [migrations/cooperativa](https://github.com/hugo-chicaiza/Banking-Platform/tree/develop/Backend/migrations/cooperativa). Los identificadores de archivo son blobs, sin atribuir una revisión de commit al backend.

| Códigos | Definición Python y prefijo de blob | Migración .up.sql |
| --- | --- | --- |
| CTA-01, CTA-02 | cuentas.py · d05161f0 | 202612041000_e806_reportes_cuentas |
| CON-01, CON-02 | contables.py · 5a7abfd6 | 202612031600_e805_reportes_contables |
| APR-01 | aprobaciones.py · efc42a46 | 202612041100_e807_reporte_aprobaciones |
| CAJ-01, TRX-01 | caja.py · 143987ee | 202612041200_e804_reportes_caja |
| SIS-01 | tareas.py · 65ff0515 | 202612041300_e808_reporte_tareas |
| CRE-01 | cartera.py · f33ae325 | 202612091612_e917_reporte_cartera |

Las filas y totales de la consulta provienen del servicio. Se conservan los datos libres y se aplica el formato de presentación existente según el idioma. El cliente muestra la etiqueta de operación del catálogo de auditoría, los valores booleanos y los mensajes propios. Los mensajes externos libres y los archivos CSV/PDF generados por el servidor dependen del servicio.

## Evidencia local

- TypeScript de la aplicación sin emisión y Vitest focalizado (30 casos distintos, cinco suites) de contrato, filtros, presentación, renderizado estático con idioma explícito y catálogo pasaron. La prueba de renderizado sustituye solo el tema porque el almacén del tema requiere `window`.
- Chrome nativo aprobado al primer intento (9,057 s) con `E104_SIMULADO=1` y [escenario de Reportes](../e2e/localizacion-reportes.spec.ts). Rol ADMIN ficticio con permiso de exportación. Selección desde catálogo, cambio de idioma con error visible, borrador, opción, vista y regreso a español sin recarga. El POST de vista se simula en memoria. No se descarga un documento ni se accede a datos reales.

## Cierre local

Base `c3d6c2c20d3e99dfde8aded7680ce5629697840f`, rama `feat/frontend-reportes-idioma-local`. Compilación y lint del diff (14 archivos): código 0. Guard de ocho fuentes sin diferencias de estilos, valores de envío ni argumentos de mutación. La clave del formulario pasa del objeto original a la copia de presentación, que conserva exactamente el mismo código. UTF-8: 16 archivos sin errores.

Terra contrastó las nueve definiciones y semillas, revisó el diff y los datos simulados sin ejecutar pruebas duplicadas. La búsqueda recursiva fue rechazada y no se ejecutó; la consulta acotada posterior del directorio de migraciones permitió completar la evidencia. No se verificó una revisión de commit del backend ni se modificó ese repositorio.

La primera prueba SSR encontró la dependencia de window del tema; se aisló únicamente el tema en la prueba. Las tres suites afectadas de presentación, SSR y catálogo pasaron 16 casos, conservando el total de 30 casos distintos. Chrome verificó catálogo, selección, filtro, error reactivo, valor original enviado, vista previa y texto personalizado ES/EN/ES sin recarga. No hubo exportación ni acceso real al backend. No certifica todos los roles, errores posibles, WorkOS ni documentos generados. No hay demo persistente.

Resultados en outputs del proyecto: `reportes-build-final.json`, `reportes-lint-final.json`, `reportes-guards-final.json`, `reportes-chrome.json` y `reportes-chrome-exit.json`, junto con los logs focales del prefijo `reportes-`. Sin publicación.
