# Localización ES/EN de Cuentas

Base 3c7bc538, rama local feat/frontend-cuentas-idioma-local.

## Implementación

- Consulta, detalle, cupos, movimientos y apertura. Catálogo propio integrado sin colisiones y activación del idioma exclusivamente en estas cinco rutas.
- Formularios de búsqueda/apertura, confirmación de apertura, cambio de estado y subproducto, autorizados, anulación, cierre, cupos e historial, retenciones y pago judicial con evidencia, certificados e intereses. Se traducen textos propiedad del frontend y estados de código conocidos.
- Los nombres, descripciones, observaciones, identificadores, referencias y selecciones ingresadas se conservan. No se cambia lógica de negocio, cálculo, contrato de API, permisos ni reglas judiciales. Importes de lectura siguen siendo USD. Fechas contables se leen en UTC como antes.
- Los errores de negocio conocidos de cupos, apertura, movimientos y pago judicial se localizan por código. El detalle de errores externos y datos de catálogos desconocidos se conserva. Los documentos emitidos por el backend quedan fuera de traducción.
- La confirmación de apertura reutiliza el buscador de clientes de Tarjetas; se localizó el texto compartido de ese buscador. No se añadió selector dentro de diálogos.

## Evidencia local

- TypeScript **0** después de las correcciones de formatos, estados y catálogo. Ver log y JSON de salida del proyecto, cuentas-typecheck.
- Regresión focal y catálogo **87 de 87 pruebas** (8 archivos, incluye 11 de catálogo) tras correcciones de Terra. Se añaden casos de errores propios y externos y fecha de vigencia inglesa. Ver cuentas-focal.log, cuentas-focal.json y cuentas-focal-exit.json.
- Playwright E104 **1 escenario descubierto** en e2e/localizacion-cuentas.spec.ts (cuentas-e104-list). El escenario prepara cinco pantallas y conserva filtro y borrador de cupo, y simula cambio de estado de idioma con diálogo abierto. Bloquea orígenes externos y escrituras de negocio; la búsqueda POST se trata como consulta.
- Chrome: 1 escenario pasó por las cinco pantallas, filtro y borrador de cupo con validación ES→EN→ES (14,7 s; ejecución completa 20,7 s). Catálogo y regresión focal: 87/87, incluidas las 11 de catálogo. Build y tipos terminaron con salida 0. Lint detectó un BOM interior en RetencionesCuenta; se retiró y el lint de ese archivo pasó con JavaScript emitido idéntico. El resto del lint focal pasó. Guardas de 32 archivos fuente y UTF-8 de 37 archivos sin diferencias protegidas. Terra revisó el conjunto y sus correcciones sin bloqueos. Los demás diálogos tienen revisión estática; no se afirma ejecución Chrome de cada variante o rol.

## Límites

La prueba es simulada; no acredita WorkOS, servicio backend ni transacciones reales. Los detalles textuales entregados por el servidor (por ejemplo verificaciones de cierre o bloqueos de redención) necesitan evidencia de contrato de traducción antes de localizarse. Los estados y códigos desconocidos conservan su valor. No hay publicación de rama, PR ni merge.
