# Clientes: relaciones, tutores y representantes ES/EN — cierre funcional local

2026-12-16. Checkout existente C:/Users/andre/.codex/worktrees/enquo-localizacion-completa/banking-platform-front; rama feat/frontend-localizacion-completa-local, HEAD/base 68ac8bc8f41a9a4e01a478beba2fe85aa46b5cd5. Sin commit, push ni merge.

## Alcance

Sección Relacionados: tutor e historial/relevo, firmantes, cónyuge/referencias y representación legal. Incluye sus diálogos, títulos, acciones, estados propios, avisos y mensajes visibles. Se reutiliza ConsentimientoEmpresa para cambiar representación y ContactoTutor, que ya tenía sus textos propios localizados. Solo ficha-relacionados deja de forzar español; otras áreas pendientes conservan su alcance.

Los formularios usan el selector de idioma existente dentro del diálogo. Avisos y validaciones propias guardan claves/estado y se traducen al renderizar. Nombres, correos, cargos, alcances, referencias, tipos de respaldo, versiones de consentimiento y nombres de archivos personalizados permanecen literales. Los mensajes externos desconocidos también. Fechas visibles siguen el idioma; fecha de negocio en Ecuador y conversión UTC→Guayaquil de auditoría del tutor conservan su semántica.

No se cambian permisos, endpoints, payloads, consultas, validaciones, reglas de firmas/vínculos ni datos compartidos. No se traducen archivos ni información almacenada. Los cambios pequeños del formulario compartido no certifican el registro completo de empresas, fuera de este cierre.

## Evidencia ejecutada

- Agente ligero: cinco componentes y catálogo con claves nuevas, reutilizando las existentes; ContactoTutor no necesitó edición. Terra revisó los diffs y el escenario por lectura: sin cambios de operaciones/permisos detectados en lo revisado. Señaló aserciones negativas de idioma; antes de Chrome se precisaron validaciones, avisos y selección a valores esperados. No ejecutó suites.
- Vitest: 17/17 en dos archivos existentes (language.test.ts y FichaClientePage.test.tsx), una ejecución. Reutiliza catálogo, ficha, permisos y navegación.
- Chrome/Vite E104: siete escenarios distintos aprobados en su primera ejecución, sin repetir suites ni arreglos funcionales posteriores.
- Tutor: relevo con nueva persona, correo/revisión autorizada, dos respaldos ficticios y referencias exactas conservados ES→EN→ES. Confirmación abierta conserva tutor anterior/nuevo; primer POST simulado falla con Activo literal, segundo comprueba payload y aviso reactivo.
- Firmantes: alta y fin conservan persona, alcance, fecha y respaldo; payloads simulados conservan IDs/valores. Título dinámico conserva nombre y alcance personalizados.
- Vínculos personales: tipo Referencia, persona y fecha conservados; fecha futura muestra validación reactiva exacta; alta y fin comprueban códigos/payloads ficticios.
- Representación: representante, cargo, referencias, archivos de nombramiento/continuidad, mínimo de firmas y checkbox obligatorio conservados. Validación propia cambia a inglés con el diálogo abierto. Fechas y error externo literal conservados; dos POST ficticios comprueban representación y versión anterior.
- Contacto del tutor: revisión/correo y checkbox conservados al alternar; PUT ficticio comprueba ID/revisión sin enviar correos.
- Solo lectura natural y jurídica: contenido personalizado intacto ES→EN→ES, sin botones de modificación ni escrituras. No equivale a probar autorización real de backend o todos los roles.
- Cada escenario verifica una sola carga del documento; todas las API se interceptan y los métodos/rutas no previstos y tráfico externo se bloquean. Respaldos son únicamente metadatos ficticios. Cero operaciones, envíos, cargas o escrituras reales.
- ESLint del lote aprobado; se repitió únicamente el archivo de escenario al precisar sus aserciones antes de ejecutarlo. UTF-8 y diff sin errores de espacios aprobados. Tipos globales: salida 2 con los mismos 12 diagnósticos previos en Bóveda, Caja, Contabilidad y Productos de Organización; ninguno en este bloque. No se declara build global aprobado.
- Las huellas de 152 archivos previos protegidos fuera del bloque permanecen intactas.

## Repetición y límites

PowerShell desde el checkout: $env:E104_SIMULADO='1'; npx --no-install playwright test e2e/localizacion-clientes-relaciones.spec.ts --max-failures=1 --timeout=90000 --trace=off. Se conserva el margen de carga del bloque anterior; Vite/Chrome se cierran al terminar. No es demo persistente ni sesión real.

Capturas revisadas en el proyecto ChatGPT: outputs/localizacion-clientes-relaciones-cierre-20261216/tutor-confirmacion-english.png y representacion-borrador-english.png.

Son recorridos representativos del frontend: no prueban persistencia real, WorkOS/MFA, legalidad o autorización del vínculo, almacenamiento ni aprobación real. Alta inicial de tutor, cónyuge y todas las combinaciones de reglas no se ejecutan por separado; se comparte el formulario localizado probado con relevo/referencia. Los textos nativos del navegador siguen dependiendo de su idioma. Otras áreas de Clientes y el registro completo continúan fuera de este cierre.

Se detiene el bloque sin publicación ni avance al siguiente módulo.