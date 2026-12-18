# Alta de ventanillas y asociación de agencia

El backend de `develop` incorpora el alta en `ee67f2b8`. El POST a `/api/v1/caja/cajas-fisicas`, el cambio de estado y la solicitud de límite exigen el rol ADMIN, la función `agencias.editar` y Matriz como agencia operativa. La pantalla ofrece las agencias activas permitidas en la sesión. Los administradores con alcance restringido operan únicamente sobre su agencia.

El alta envía el identificador de tres dígitos, el código alfanumérico de hasta 30 caracteres (guiones y guiones bajos solo después del primer carácter), el estado booleano y la descripción de hasta 150 caracteres, obligatoria al crear inactiva. La respuesta esperada es 201 con la caja creada. El servidor normaliza el código a mayúsculas y controla duplicados por agencia.

Las cajas nuevas requieren estado activo y un límite positivo aprobado para abrir jornada. Se conserva la compatibilidad con las cajas anteriores que carecen de límite. Si existe un límite, la apertura comprueba que cubra tanto la dotación mínima vigente como el efectivo inicial. El límite se solicita con el PUT de límite de efectivo y aprobación independiente E0-08. Ante una respuesta incierta se debe consultar la caja antes de repetir el alta.

## Pendiente de certificación

Las pruebas de navegador simulan la API. En el entorno desplegado queda pendiente verificar la disponibilidad de las migraciones, la persistencia del evento `CAJ_CAJA_CREADA`, la correlación de errores y la apertura después de aprobar el límite.
