# Datos de la cooperativa ES/EN — cierre funcional local

2026-12-15. Checkout existente C:/Users/andre/.codex/worktrees/enquo-localizacion-completa/banking-platform-front; rama `feat/frontend-localizacion-completa-local`, HEAD/base `68ac8bc8f41a9a4e01a478beba2fe85aa46b5cd5`. Esta entrega permanece sin commit, push ni merge.

## Resultado

La ruta `/organizacion/entidad` sigue el idioma global. Ficha, formulario inline de alta/edición, ayudas y etiquetas accesibles, carga/vacío, avisos y confirmación de descarte usan i18n existente. Se conservaron el diseño y la lógica. No se inventó un nuevo diálogo para editar: el selector se usa en la cabecera y dentro del diálogo de descarte existente.

Los avisos guardan su clave y se traducen al mostrarse. Los errores propios conocidos se localizan por procedencia/código; los desconocidos conservan su mensaje. La validación generada por Zod se traduce sin cambiar sus reglas; el mensaje parametrizado de longitud se prueba con un error real de 251 caracteres. Fechas civiles conservan el formato día/mes/año existente; fechas con zona mantienen America/Guayaquil y usan idioma elegido; fechas sin zona conservan valor y traducen la aclaración.

No se traduce ni escribe información de base de datos. Razón social, nombres, RUC, identificación, correo, teléfono, web y contenido libre permanecen literales. tipoOrganizacion es texto libre del contrato, incluido el valor predeterminado del formulario; se conserva como dato y se traduce únicamente su etiqueta. Permisos de consulta/edición, payloads parciales, comprobación de entidad existente y borrador se mantienen.

## Validación ejecutada

- Vitest inicial: 7 archivos existentes, 85/85. DatosCooperativaPage, EncabezadoEntidad, entidad, entidad-create, entidad-inicial, useEntidad y language. Reutiliza pruebas de contrato/permisos/serialización/cache, sin repetir otros módulos.
- Tras hallazgo de Terra en la expresión de longitud, se ejecutó solo entidad-inicial: 4/4, con dos pruebas nuevas. Total de casos unitarios distintos aprobados: 87. El resto de la batería aprobada no se repitió.
- Chrome/Vite E104: 3 escenarios distintos finales aprobados. Ficha ASESOR conserva datos y no ofrece edición al alternar ES→EN→ES; edición ADMIN conserva borrador y validación, abre descarte y alterna idioma sin cerrarlo, vuelve al mismo borrador y comprueba error de guardado/reintento/éxito simulados; ausencia de entidad abre alta con validación visible y conserva borrador/default sin crear nada.
- Las tres pruebas funcionales iniciales pasaron. Se reforzaron por revisión para bloquear red externa y contar cargas de documento. Ese refuerzo detectó una medición incorrecta que contaba cambios de historial como navegación; se corrigió para contar únicamente solicitudes de documentos del marco principal. Ronda final 3/3, cada una con una sola carga del documento. No se cambiaron funciones de negocio por ese ajuste de pruebas.
- Todas las API se interceptan. Solo se permiten dos PATCH ficticios de nombre comercial en el escenario de edición: primero error 503 y luego respuesta simulada. Se comprueba payload idéntico y ausencia de envíos inesperados. Fuera de API simulada solo se permiten GET/HEAD del servidor local; demás solicitudes se bloquean. Cero escrituras reales y ninguna integración real de WorkOS/backend acreditada.
- ESLint focalizado aprobado; tras ajustar instrumentación se repitió solo el archivo E2E afectado. Tipos globales: salida 2 con los mismos 12 diagnósticos previos de Bóveda, Caja, Contabilidad y pantallas de Productos de Organización; ninguno en esta entrega. No se declara build global aprobado.
- Agente ligero completó fuente y prueba adicional; Terra revisó los defectos y su corrección final por lectura. Principal integró y ejecutó las pruebas; Terra no ejecutó suites duplicadas.

Captura revisada: outputs/localizacion-entidad-cierre-20261215/edicion-english.png en el proyecto ChatGPT. Muestra el error ficticio en inglés y datos institucionales conservados.

## Repetición acotada

PowerShell desde el checkout: `$env:E104_SIMULADO='1'; npx --no-install playwright test e2e/localizacion-entidad.spec.ts --max-failures=1`. Usa Chrome instalado y Vite en 127.0.0.1:5176 durante la prueba; se cierra al finalizar. No es una URL persistente ni una sesión de negocio real.

Este cierre corresponde solo a Datos de la cooperativa. Otros módulos, publicación y merge quedan fuera; se detiene el avance al terminar este bloque.
