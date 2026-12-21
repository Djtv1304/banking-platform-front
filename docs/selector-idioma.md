# Selector de idioma aprobado

El portal autenticado conserva un único selector compacto de idioma en el encabezado, después del texto del usuario y antes del avatar. En escritorio mide 36 × 36 px y queda separado 16 px del texto. Se mantienen los ajustes móviles previos del equipo. No se cambia el selector de inicio de sesión ni sus opciones, persistencia o idioma inicial.

Se retiraron los controles de idioma de los diálogos y de sus formularios embebidos, incluida la propiedad showLanguageMenu. Se conservan las traducciones, los borradores, las validaciones, los permisos y la contención del foco modal. Esta corrección no incluye las traducciones nuevas de Productos ni cambios de backend, infraestructura o datos.

## Pruebas

- e2e/selector-idioma.spec.ts prueba la posición y separación aprobadas, tamaño, selección con teclado, ausencia del control dentro de un diálogo, foco modal, persistencia y conservación del selector del login.
- En pruebas de localización, switchLanguage usa el control real del encabezado cuando no hay modal abierto. Si un modal está abierto, se registra un paso SIMULACIÓN que actualiza el estado de idioma en memoria para verificar reactividad. Esa parte no representa una acción disponible para el usuario y no desactiva el foco modal.
- Las respuestas API de estos escenarios son simuladas; se bloquean escrituras de negocio. No acreditan integración con WorkOS ni operaciones reales.

La ubicación y separación fueron elegidas por Andrés mediante comparación visual. Cualquier cambio adicional de diseño o reubicación requiere consultar antes.
