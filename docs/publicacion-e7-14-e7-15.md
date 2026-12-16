# Publicación independiente de la retirada de E7-14 y E7-15

La retirada elimina las rutas, los accesos de menú y los clientes API dedicados a las interbancarias enviadas y recibidas. La consulta de transacciones y aprobaciones históricas, las etiquetas de auditoría, las transferencias internas y las redes ATM conservan sus rutas y permisos.

## Orden de publicación

1. Publicar `fix/publicacion-e714-e715` en el frontend. Verificar que la versión servida ya no muestra los accesos interbancarios y que una URL antigua termina en la navegación general. Comprobar que una transacción histórica sigue consultándose y que las entradas de transferencias internas y de redes ATM siguen disponibles con los permisos correspondientes.
2. Publicar el backend #795 cuando el frontend anterior haya salido de servicio. Mantener las dos banderas desactivadas y confirmar que la verificación operativa de órdenes y recepciones pendientes sigue en cero.
3. Publicar `fix/publicacion-ventanilla-interagencia` para el contrato del backend #793, `fix/publicacion-d9` para #792 y `fix/publicacion-e104` para #791, en ese orden. Las tres correcciones corresponden a servicios ya desplegados y se pueden incluir en la misma entrega del frontend. #794 cambia la identidad SQL del corte E2-01 y carece de cambio de interfaz.
4. Reservar `fix/judicial-e605-e716` para una entrega posterior a la certificación autenticada con dos sesiones reales de WorkOS. Las cuatro ramas anteriores se pueden publicar sin ese hito.

## Regresión conocida

La corrida general del frontend integrado del 16 de diciembre completó 152 casos con 132 aprobados y 20 fallidos. Al repetirlos en la base `develop` `fe5dc8b`, se reprodujeron 19 fallos en dotaciones, comprobante de depósito, evidencias y pago de crédito, plantillas contables, productos y tarjetas. La revisión visual de caja en móvil oscuro que agotó el tiempo pasó al repetirla. La base de estas ramas es `origin/develop` `372a629`, que incorpora una corrección posterior de descarga del plan de crédito (#319).

En `372a629` se confirmó que pasan la descarga del PDF generado al momento y su aviso de resguardo. Se reproducen dos expectativas anteriores del navegador: descargar ambos borradores de crédito y volver al inicio al cambiar de agencia desde el detalle de un usuario. La prueba nueva de rutas retiradas falla en esa base porque todavía contiene las pantallas E7-14 y E7-15.

TypeScript, ESLint sin advertencias y build pasaron en las cinco ramas. La combinación publicable pasó 1.986 pruebas de Vitest. En Chrome pasaron 14 de 15 pruebas dirigidas, incluidas la navegación desde rutas retiradas, las operaciones interagencia y el primer aporte. El único fallo repitió la expectativa anterior de redirección de E1-04. El servidor de pruebas liberó el puerto al terminar.

La comprobación interagencia del frontend usa contratos de prueba y cubre búsqueda exacta con la jornada en otra agencia. El backend desplegado conserva la autorización de la jornada y las validaciones monetarias. La consulta de firmantes de una cuenta de otra agencia sigue sujeta al alcance del endpoint correspondiente.
