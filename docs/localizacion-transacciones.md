# Transacciones ES/EN

Trabajo local sobre la rama `feat/frontend-transacciones-idioma-local`. La ruta `/transacciones` sigue el idioma elegido. La evidencia corresponde al árbol local validado antes del commit de cierre; no se ha publicado.

## Interfaz y datos

La consulta incluye filtros, validación de fechas, encabezados, paginación, estados, errores y vacíos. El detalle abarca comprobante, persona, aprobación, movimientos, comisiones y asientos. El reverso inmediato conserva el motivo escrito y calcula la traducción de validaciones y avisos al renderizar. La solicitud de reverso en ventanilla se delega al componente de Caja.

Los códigos controlados se localizan al mostrarlos. Nombres de personas, agencias y canales, números de cuenta y comprobante, documentos enmascarados, referencias, motivos, descripciones, códigos desconocidos y mensajes externos sin código reconocido conservan su contenido. Las fechas y los importes usan el idioma de presentación, conservando moneda y zonas horarias. Los filtros y parámetros de consulta conservan sus valores originales.

TablaPaginada localiza el botón de CSV y su ayuda. Paginacion ya traduce Anterior y Siguiente. Los títulos visibles determinan la cabecera del CSV en el idioma elegido. Se mantienen los valores originales de las filas, el nombre del archivo y el orden.

## Evidencia local

- `npm run typecheck` terminó con código 0.
- Vitest pasó 49 pruebas de cuatro archivos, `TransaccionesPage.test.tsx`, `transacciones.test.ts`, `language.test.ts` y `tabla-paginada.test.tsx`.
- Con `E104_SIMULADO=1`, Playwright enumeró un escenario en `e2e/localizacion-transacciones.spec.ts` mediante `--list`. Sólo se comprobó su descubrimiento.

## Recorrido verificado en Chrome

El escenario aprobado simula un supervisor con un pago de crédito. Cambia ES → EN → ES desde el encabezado con el filtro seleccionado, abre el detalle y valida un motivo vacío. Con el diálogo abierto simula el cambio de idioma en el estado de la aplicación. Comprueba el motivo escrito, los valores personalizados y el filtro sin recargar. Las solicitudes de API se interceptan, se bloquean escrituras de negocio y se rechazan conexiones externas. El recorrido no acredita identidad real ni ejecución de un reverso.

## Cierre local

- Compilación final: código 0. Lint focal: código 0 en 13 archivos. UTF-8: 15 archivos, sin errores.
- Chrome nativo: 1 escenario aprobado (2,9 minutos), sin recarga, filtro y motivo exacto preservados, valores personalizados intactos, cero solicitudes de escritura de negocio. La validación vacía se traduce con el diálogo abierto.
- Terra revisó el diff aplicado: sin nuevos bloqueantes estáticos; se conservan alcance de agencia, permisos, validación y payload del reverso.
- El proceso inicial terminó con código -1073740791 sin informe; la ejecución directa posterior aprobó. No se ha determinado la causa de la salida inicial. No se repitieron tipos, Vitest, compilación ni lint ya aprobados.
- Vite avisó de una fuente fuera de su lista de rutas por el enlace local de node_modules; no impidió el escenario. Esta prueba no certifica la carga de esa fuente ni todas las variantes de detalle o permisos.
- Evidencia: `transacciones-build-final.json`, `transacciones-lint-final.json`, `transacciones-guards-final.json`, `transacciones-chrome-directo.log` y `transacciones-chrome-directo-exit.json` en los outputs del proyecto local.
