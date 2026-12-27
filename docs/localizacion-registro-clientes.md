# Registro de clientes ES/EN

Rama local `feat/frontend-registro-clientes-idioma-local` desde `5b33020b33ef29884d0923e79951f820ca5af2e3`. La página directa /registrar-cliente ya seguía el idioma general del encabezado.

## Implementación revisada en fuente

- Comprobación del documento, datos personales/empresa, tutor, correo, direcciones, actividad, representación, antecedentes, adjuntos, salida sin guardar y confirmaciones reutilizan mensajes del registro y los componentes comunes.
- Los errores locales se resuelven al renderizar y los errores desconocidos de API conservan su texto. El nombre de documento CED/PAS se localiza únicamente si coincide código y etiqueta prevista; un valor personalizado queda intacto. Los nombres de archivos, direcciones, actividades y otros elementos de catálogo se muestran como datos.
- El resumen usa etiquetas propias del frontend para tipos/códigos conocidos y mantiene datos originales. Los esquemas conservan los mismos límites y reglas, con mensajes explícitos para selección del documento y longitud.
- El selector real permanece en el encabezado. El cambio de idioma con modal abierto se prueba mediante simulación del estado, sin duplicar el selector ni forzar interacción.

## Verificación

- Typecheck local: exit 0.
- Vitest focal: 4 archivos y 75 pruebas, exit 0 (wizard, esquema de registro, API y catálogo).
- Playwright E104 `--list`: dos escenarios registrados. Primer intento en Chrome: persona jurídica aprobada (6.061 ms). Persona natural llegó al paso de actividad, donde el localizador intentó pulsar el input radio sr-only y el span visible interceptó el clic; se corrigió la prueba para pulsar el label visible y comprobar la selección. La repetición exclusiva de persona natural pasó en 13.166 ms; no se repitió jurídica. Los datos son ficticios; las API se interceptan, no se envía alta/adjunto/solicitud de negocio.
- La representación, tutor, adjuntos y resumen de alta se revisaron en fuente; el recorrido representativo no acredita todas sus combinaciones ni integración real. Mensajes arbitrarios del backend y catálogos personalizados permanecen como datos del servicio.

El código y estas evidencias son locales. Terra completó la revisión focal sin detectar bloqueantes en el diff examinado. Los dos escenarios Chrome quedaron aprobados.


## Cierre local

Build y tipos aprobados, salida 0. Lint de los ocho archivos de código aprobado; después de corregir solo el localizador del radio, lint del spec aprobado nuevamente. Guardas de seis fuentes comparables y UTF-8 de diez archivos sin errores ni diferencias de propiedades protegidas, estilos o argumentos de campos/mutaciones. La prueba jurídica pasó en 6,1 s y natural en 13,2 s, con selección, consentimiento y contenido personalizado conservados; se bloquean registro, envíos y adjuntos reales. No se afirma ejecución de la pantalla de alta completada ni todas las variantes de tutor/errores.

El contrato no expone procedencia de las etiquetas de documento: una personalización reingresada idéntica a la etiqueta prevista y con el mismo código no puede distinguirse. Las demás personalizaciones se conservan como datos. No se modificaron DTO, reglas, permisos, backend ni servicios. El selector mantiene el diseño aprobado y no se duplicó en diálogos.

Evidencia en outputs del proyecto: registro-clientes-{typecheck,focal,e2e-list}.log, registro-clientes-build-final.json, registro-clientes-lint-final.json, registro-clientes-guards-final.json, registro-clientes-chrome.json (jurídica aprobada e intento inicial natural) y registro-clientes-chrome-natural.json / registro-clientes-chrome-natural-exit.json (repetición aprobada). Todo permanece local, sin publicación.
