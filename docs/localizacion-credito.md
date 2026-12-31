# Localización de Crédito

Rama local `feat/frontend-credito-idioma-local`, base `dda690c567f31083630929e112ddab628c4ba177`. Interfaz propia de Crédito. El selector general conserva el comportamiento aprobado; se reutiliza el catálogo de i18n y se permite el cambio instantáneo en las rutas listadas.

| Superficie | Implementación | Prueba representativa |
| --- | --- | --- |
| Inicio | Redirección por permisos y texto sin operaciones | E104 consulta |
| Configuración | Ámbitos, vigencias, campos y opciones cerradas; [niveles, criterios y aprobadores](niveles-aprobacion.md) | Chrome: título ES→EN→ES; formularios revisados en código |
| Simulador | Condiciones, resultados y tabla | Chrome: subproducto, monto y plazo preservados; resultados revisados en código |
| Solicitudes (búsqueda) | Encabezado, ayuda y búsqueda compartida | E104 consulta y filtro |
| Solicitudes (cliente) | Solicitud, garantes, buró, condiciones, evaluación, firmas y documentos | E104 consulta y borrador; componentes restantes revisados estáticamente |
| Aprobaciones de crédito | Bandeja, expediente, formulario de decisión y revisiones | E104 operación y borrador |
| Desembolsos | Listado, requisitos y confirmaciones | E104 operación y selección |
| Cobros | Cuota, abono, cancelación y efectivo | Chrome: título ES→EN→ES; formularios y variantes revisados en código |
| Seguimiento | Resumen, pestañas, liquidación, mora, historial y documentos | Chrome: título ES→EN→ES; contenido y variantes revisados en código |
| Refinanciaciones | Cotización, comparación, petición y decisiones | Chrome: título ES→EN→ES; formularios revisados en código |
| Evidencias | Validación de respaldo y versión | Chrome: título ES→EN→ES; formulario revisado en código, sin validación real |

Los recorridos E104 están registrados en `e2e/localizacion-credito.spec.ts`. Son pruebas locales con respuestas simuladas; no conectan a servicios externos, bloquean escrituras de negocio y no acreditan integración real. El cambio con selector en el encabezado se usa al estar disponible. Los formularios de Crédito incluidos en los escenarios son superficies en línea; la prueba no declara abiertos todos los diálogos o componentes conectados. Si existe modal, el helper declara explícitamente la simulación de estado sin interacción con el encabezado.

La traducción afecta etiquetas, mensajes propios, estados cerrados reconocidos e importes de presentación mediante locales. Se conserva la identidad de opciones, códigos, nombres de productos y tipos proporcionados por API, motivos, notas, datos de cliente, permisos, montos, plazos, fórmulas, fechas de contrato y formato ISO utilizado en operación. Los códigos desconocidos y errores externos permanecen como datos originales; los PDF de backend quedan fuera. Las etiquetas de configuración propietarias del frontend siguen un catálogo de opciones controladas, con los valores originales al guardar. La información y personalizaciones de catálogo se muestran tal cual por no contar con una prueba de semilla específica para ellas.

## Estado de validación

- Vitest focal existente y catálogo: 3 archivos, 20/20 pruebas aprobadas.
- Typecheck: aprobado tras corregir la unión del mensaje reactivo de refinanciación.
- Playwright E104: `--list` reconoce seis pruebas. Chrome repetición focal: 5/6 escenarios aprobados, simulador/búsqueda 66,9 s, solicitud por cliente 22,4 s, aprobaciones/desembolsos 49,0 s, cobros/seguimiento 40,8 s y refinanciaciones/evidencias 37,5 s. Solo inicio/configuración falló por el límite de 90 s. La traza muestra 9,35 s de preparación y 83,40 s de navegación antes de la expectativa de título. Se amplió exclusivamente ese escenario a 150 s; acción 10 s y expectativas 5 s conservadas. La repetición focal de inicio/configuración pasó en 66,1 s. Quedan seis escenarios distintos aprobados; no se repitieron los otros cinco.
- Revisión Terra estática; se corrigió identidad de errores propios, fallback de requisitos desconocidos y el idioma de ayuda de series de efectivo. Regresión adicional de presentación: 5/5 aprobadas, incluyendo importes decimales exactos y relaciones laborales cerradas de Situación Financiera.
- Sin publicación, merge, cambios de backend o servicios compartidos.


Build de producción aprobado (salida 0). Lint del diff detectó dos BOM interiores en los imports de RefinanciacionCredito y DecisionesRefinanciacion; se retiraron, se comprobó JavaScript emitido idéntico y pasó el lint exclusivo de esos archivos. El resto del lint pasó. Guardas de 25 fuentes comparables y UTF-8 de 32 archivos sin errores. Se revisaron las diferencias: claves React de filas de lectura y valores explícitos de opciones que conservan sus valores originales. No cambian estilos ni argumentos protegidos de formularios y mutaciones. Esto complementa la revisión de Terra, no sustituye pruebas de integración real.

Evidencia en los outputs del proyecto: credito-build-final.json, credito-lint-final.json (fallo inicial), credito-lint-bom.json (corrección), credito-bom-cleanup.json, credito-guards-final.json, credito-chrome-dividido.json (cinco aprobados), credito-chrome-inicio.json (último aprobado) y credito-chrome-diagnostico.txt. Las dos pruebas largas iniciales fallaron por tiempo; no se cuentan como aprobadas. Total focal: 25 pruebas (20 existentes y catálogo, más 5 de presentación). Todos los resultados son locales y simulados.
Dependencia compartida: se localizan únicamente el título y la guía de BuscarClientesPage cuando modo=solicitudes. El modo normal de Clientes conserva sus textos y comportamiento. Esos dos cambios estuvieron presentes en build, lint y los recorridos de Chrome aprobados.
