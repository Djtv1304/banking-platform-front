# Alta de ventanillas y asociación de agencia

El contrato local de Caja en `79a6bc0a` declara `POST /api/v1/caja/cajas-fisicas` para ADMIN. La pantalla exige Matriz seleccionada y usa las agencias permitidas activas de la sesión. Sin alcance global solo ofrece la agencia operativa.

El alta envía el identificador de tres dígitos, el código alfanumérico de hasta 30 caracteres (guiones y guiones bajos solo después del primer carácter), el estado booleano y la descripción de hasta 150 caracteres, obligatoria al crear inactiva. La respuesta esperada es 201 con la caja creada. El servidor normaliza el código a mayúsculas y controla duplicados por agencia.

La apertura requiere estado activo y límite positivo. El límite se solicita por separado con el PUT de límite de efectivo y aprobación independiente E0-08. Ante una respuesta incierta se debe consultar la caja antes de repetir el alta.

## Pendiente de certificación

En la revisión local el servicio comprueba ADMIN, alcance, estado de agencia y unicidad. Falta confirmar la exigencia de Matriz en servidor para el administrador global y cualquier restricción posterior. Verificar el contrato desplegado, el rechazo desde otra agencia, el evento CAJ_CAJA_CREADA, la correlación de errores y la apertura después de la aprobación. Las pruebas de navegador interceptan el API.
