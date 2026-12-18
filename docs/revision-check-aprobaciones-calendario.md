# Revisión de CHECK.pdf

Alcance de esta revisión: aprobaciones relacionadas con Caja, Contabilidad y Transacciones, y el calendario contable. Se contrastaron las páginas 2 y 3 de CHECK.pdf con el frontend y el backend en `5ea0e247`.

| Observación | Implementación comprobada | Trabajo pendiente |
| --- | --- | --- |
| Filtrar el histórico | La pestaña Historial busca por estado, operación, agencia, solicitante, aprobador y fechas. `POST /api/v1/aprobaciones/historial/busqueda` recibe los filtros en el cuerpo y devuelve resultados paginados. El acceso depende del rol y el alcance. | Validar con usuarios autorizados que los filtros de cada operación cubren su caso de uso. |
| Descargar el histórico en CSV | La bandeja permite exportar la página consultada mediante su ruta GET y `formato=csv`, con autorización del backend. | La búsqueda del histórico solo devuelve JSON. Backend debe publicar una exportación auditada que aplique esos mismos filtros y restricciones. |
| Detalle de la solicitud | El detalle muestra solicitante, estado, motivo, valores anteriores y propuestos cuando el backend los suministra y el vínculo al objetivo contable cuando corresponde. El corte permite inspeccionar el manifiesto congelado y su huella. | En operaciones que no entregan instantáneas o etiquetas suficientes, la mejora depende del contrato de cada operación. |
| Línea de tiempo | El detalle ya presenta los eventos que devuelve el backend en una línea de tiempo con estado, fecha, responsable y comentario. | La disponibilidad de eventos adicionales depende del registro de eventos del backend. |
| Actualización sin recarga | La bandeja se actualiza periódicamente mientras se consulta. Las resoluciones del usuario invalidan las consultas relacionadas. | La propagación inmediata a otros usuarios o pantallas requeriría un mecanismo de eventos del backend si ese es el requisito. |
| Auditoría y correlación | El backend registra la consulta del histórico y las consultas de supervisión del detalle. Las exportaciones de bandeja pasan por el mecanismo autorizado de CSV. Si el API devuelve un código de soporte con el error de exportación, el usuario puede copiarlo desde la bandeja. | Verificar la persistencia del registro y su correlación con el identificador en el entorno autorizado. |

## Calendario contable

La consulta, alta, edición y eliminación de feriados nacionales ya usan `/api/v1/parametros/feriados`. Las escrituras exigen Matriz. El frontend protege feriados locales y fechas ya alcanzadas por la fecha contable, y refresca tanto la lista de feriados como las consultas de fechas después de cada escritura. Calendario y feriados conserva la fecha vigente, los próximos días y la consulta de una fecha. Cierre diario, cierre mensual, seguro de depósitos y redenciones tienen pestañas propias.
