# Clientes: estado y reincorporación ES/EN — cierre funcional local

2026-12-16. Checkout existente C:/Users/andre/.codex/worktrees/enquo-localizacion-completa/banking-platform-front; rama feat/frontend-localizacion-completa-local, HEAD/base 68ac8bc8f41a9a4e01a478beba2fe85aa46b5cd5. Sin commit, push ni merge.

## Alcance

Formulario y diálogo de cambio de estado: encabezado, destinos, motivo, contador, advertencias, aprobación y confirmación de eliminación ES/EN. El selector existente se ofrece dentro del diálogo de estado; solo su scope forzado a español se retira. Historial conserva su alcance pendiente.

Reincorporación reutiliza el aviso de cliente eliminado, botón, progreso, verificación de antecedentes y aviso 202 existentes. Los errores propios se identifican por código/status/validación; los mensajes externos desconocidos quedan literales aunque coincidan con una clave como Activo. Se corrigió la clasificación por igualdad de texto, que dejaba un mensaje conocido sin traducir cuando el servidor devolvía el mismo español.

Cliente, destino, motivo escrito y token ELIMINAR conservan sus valores; ELIMINAR no se convierte en DELETE. Sin cambios de reglas, permisos, transiciones, validaciones, endpoints, consultas o payloads. No se modifica la información almacenada ni se implementa una nueva operación.

## Pruebas ejecutadas

- Agente ligero: edición de EstadoClienteForm/GestionCliente, presentación de errores de reincorporación y prueba focalizada; Terra: revisión por lectura de fuentes/contratos, helper y fixture, sin ejecutar suites. Principal integró y probó.
- Vitest: 138 pruebas distintas aprobadas en nueve archivos de formulario/gestión/wizard, transiciones, reincorporación, API y catálogo. Primera ronda: 137 aprobadas y una colisión de catálogo; se retiró la clave nueva duplicada y se repitió únicamente language.test.ts, 11/11. No se repitieron los ocho archivos ya aprobados.
- Chrome/Vite E104: siete escenarios distintos finalmente aprobados, cinco sobre ficha y dos sobre el wizard existente montado en una página exclusiva de prueba con initialError/initialPayload ya disponibles en sus pruebas unitarias.
- Cambio inmediato: cliente 42, destino Inactivo y motivo exacto conservados ES→EN→ES; error desconocido Activo literal; dos PATCH ficticios comprueban payload y aviso reactivo.
- Desbloquear: estado inicial Bloqueado, destino Activo y motivo conservados; solo respuesta ficticia 202 y solicitud pendiente, sin aplicar la aprobación.
- Eliminar: advertencia traducida, DELETE no habilita envío y ELIMINAR sí; palabra y motivo se conservan al alternar. Solo solicitud ficticia 202, sin anonimización ni eliminación real.
- Consulta sin permiso de cambio, con cliente Bloqueado y Eliminado: no aparecen acciones y el motivo propio se conserva literal en ambos idiomas.
- Reincorporación preparada: se conserva identificación/nombres/datos/antecedentes del payload ficticio. Código conocido REINCORPORACION_PENDIENTE con mensaje español idéntico se traduce; mensaje desconocido Activo queda literal; posterior 202 muestra aprobación pendiente ES/EN.
- Reincorporación sin antecedentes: cambia al formulario de verificación existente; observaciones exactas conservadas ES→EN→ES, texto de reincorporación en inglés y cero envíos.
- Cada caso comprueba una sola carga del documento. API y respuestas totalmente interceptadas; métodos no previstos y tráfico externo bloqueados. Cero cambios de estado, reincorporaciones, aprobaciones o datos reales.

## Incidencias de las pruebas y checks

El caso de aprobación inicialmente eligió Inactivo→Activo, transición inmediata según las reglas existentes. Se corrigió el fixture a Bloqueado→Activo; no se cambió la regla. Solo se ejecutaron de nuevo el caso fallido y los pendientes, conservando válido el cambio inmediato.

El montaje aislado del wizard necesitó corregir la importación CommonJS, declarar UTF-8 en su HTML para conservar María/ñ y ajustar el último botón esperado a Revisar y enviar. Se añadió diagnóstico de arranque y catálogo ficticio de antecedentes. Solo se ejecutaron sus casos pendientes; estos fallos del fixture no se atribuyen a la aplicación. La revisión de Terra también detectó un salto de línea inválido del fixture, corregido antes de Chrome.

ESLint focalizado aprobado; se repitió únicamente el escenario al modificarlo. UTF-8 y diff sin errores de espacios aprobados. Tipos globales: salida 2 con los mismos 12 diagnósticos previos en Bóveda, Caja, Contabilidad y Productos de Organización; ninguno de este bloque. No se declara build global aprobado. Huellas de 160 archivos previos protegidos fuera del bloque: sin cambios.

## Evidencia y límites

Captura revisada en el proyecto ChatGPT: outputs/localizacion-clientes-estado-cierre-20261216/estado-borrador-english.png.

El montaje del wizard reutiliza componentes reales con datos iniciales de prueba, pero no recorre el alta completa ni certifica el permiso de la página Registrar cliente. Las pruebas no acreditan WorkOS, autorización backend, persistencia, anonimización ni aprobación reales. El formulario de riesgo se reutiliza; no se declara una nueva auditoría de ese módulo. Historial y registro completo siguen fuera del cierre.

Repetición focalizada, PowerShell desde el checkout: $env:E104_SIMULADO='1'; npx --no-install playwright test e2e/localizacion-clientes-estado.spec.ts --max-failures=1 --timeout=90000 --trace=off. La ficha usa la ruta habitual con API simuladas; /qa-reincorporacion existe solo por interceptación de Playwright. No se añade una ruta de producción. Vite/Chrome se cierran al terminar; no es una demo persistente.

Se detiene este bloque sin publicación ni avance al siguiente módulo.