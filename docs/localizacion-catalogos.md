# Catálogos ES/EN: cierre funcional local

La interfaz propia de Catálogos está localizada y sus recorridos representativos se comprobaron en Chrome con datos y sesión simulados. Cambios locales sobre la rama `feat/frontend-localizacion-completa-local`, base `68ac8bc`. Sin commit de esta entrega, push ni merge.

## Alcance

Pantalla general y búsqueda; edición con validación; tipos de documento; altas, confirmación y avisos; tasas y comisiones en su contexto real de catálogos embebidos desde Productos. Se conservan códigos enviados, nombres, descripciones, selecciones, borradores, permisos y lógica. Los metadatos originales se cotejan por clave/campo/texto; las opciones controladas se presentan traducidas sin cambiar su valor. Los mensajes externos desconocidos mantienen su texto.

El componente de Catálogos embebido usa su propio contexto de idioma y atributo `lang`, incluidos carga y error. El contenedor y otros contenidos de Productos conservan sus restricciones independientes: esta entrega no cierra ni modifica la funcionalidad de ese módulo.

Las solicitudes de aprobación se muestran pendientes y no como cambios aplicados. El estado conocido de la solicitud de comisión cambia con el idioma; estados desconocidos se conservan. Un dato reingresado idéntico a un original no se puede distinguir de la semilla sin información de procedencia.

## Evidencia

- Vitest: 11 archivos propios de Catálogos, 50 pruebas aprobadas; integridad del catálogo, 11/11. Total: 61 casos distintos. Se repitió sólo integridad después de eliminar siete claves duplicadas; las traducciones comunes se reutilizaron.
- Chrome: seis casos distintos aprobados: Canales/filtro/borrador/error sin recarga; tasa de ahorro con validación; comisión/metadatos/tarifa/aprobación; alta de comisión con opciones y borrador; tipos de documento; confirmación de eliminación con solicitud pendiente.
- ESLint de la entrega aprobado; se repitió sólo para los imports, claves y escenario ajustados.
- UTF-8 y espacios del diff aprobados para los 18 archivos nuevos/modificados del lote. Se cotejaron las huellas de los otros 61 archivos con avances pendientes y no cambiaron.
- La comprobación de Canales también confirma que el título de la pantalla general cambia a `Catalogs`, además del diálogo.
- Chequeo de tipos: no señala errores de Catálogos; el proyecto global mantiene incidencias fuera de este módulo. No se declara el frontend completo listo para integrar ni se ejecutó un build global.
- La revisión Terra detectó el estado crudo de aprobación y una fixture que colocaba tasas y comisiones en el ámbito incorrecto; ambos quedaron corregidos. Los escenarios usan el contexto real.

Fuente primaria consultada sólo en lectura para contrastar descriptores: `Backend/app/modules/catalogos/administracion.py` del backend develop, blob `8613f578ded03a3b5e6b441ca173853cbd17a970`. Tasas y comisiones pertenecen a `productos`; las tasas tienen alta específica y `camposAlta` vacío. No se modificó backend, base de datos ni servicios.

## Repetir los casos

```powershell
$env:E104_SIMULADO='1'
npx --no-install playwright test e2e/localizacion-catalogos.spec.ts
```

Reutiliza Vite y Chrome. Todas las peticiones de API se interceptan; algunas mutaciones se responden localmente para comprobar avisos y aprobaciones. No hay escrituras reales, aprobación real ni integración acreditada con un backend o WorkOS.

Aprendizajes reutilizables: sesión simulada completa; permisos del actor coherentes con la ruta; descriptores del contexto real; selector accesible existente; esperar el cierre de una confirmación antes de usar el selector del encabezado. No se inicia otro módulo con esta entrega.
