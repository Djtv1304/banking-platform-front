# Monitor de tareas ES/EN

Base local `344262baed8d2a73b7b9d9a1e20a04eb8f696dae`. Ruta `/sistema/tareas`. La implementación incluye lista, estado A/I, historial, paginación, avisos, editor de horario, errores de validación y diálogos de estado y reejecución. Las fechas conservan la zona de Guayaquil.

El contrato de Tareas recibe cadenas libres para descripción, programación, resultado, motivo y ejecutor. Se muestran literalmente. El monitor reutiliza los nombres conocidos de módulos y eventos, conserva el código interno y mantiene los permisos ADMIN y AUDITOR y los cuerpos de las peticiones.

## Evidencia local

Vitest aprobó 26 pruebas de Tareas, contrato y catálogo, incluidas dos representaciones estáticas con ADMIN ficticio y TranslationScope ES/EN. Tras preservar literalmente el resultado externo, pasaron de nuevo las 13 pruebas de pantalla y catálogo afectadas. TypeScript de la aplicación terminó con código 0 durante la ronda inicial.

## Escenario de navegador verificado

Con `E104_SIMULADO=1` se ejecutó `e2e/localizacion-tareas.spec.ts` después de habilitar el idioma de la ruta. El recorrido usa ADMIN ficticio, API interceptadas y escrituras bloqueadas. Aprobado al primer intento en Chrome nativo (9,449 s). Los pasos permiten reproducir el escenario:

1. Abrir Historial y Editar horario. Ingresar 17 minutos ante una ventana de 15 y un motivo con espacios. Pulsar Guardar horario para comprobar el error local.
2. Cambiar ES → EN → ES desde la cabecera. Verificar el error, historial, valores y texto propio sin recargar.
3. Abrir Desactivar y Reejecutar por separado. Comprobar título, motivo y borrador con el cambio de idioma simulado en el estado de la aplicación mientras el diálogo bloquea el encabezado. Cancelar ambos.
4. Detenerse ante una escritura, recarga o pérdida de valores. La prueba no acredita una ejecución de tareas ni una sesión real.

## Cierre del bloque

Compilación: código 0. Lint del diff: siete archivos, código 0. Guard de atributos y estilos: tres fuentes sin diferencias protegidas; UTF-8: nueve archivos sin errores. Terra revisó la fuente y los datos simulados, confirmó resultados externos literales, reglas de motivo y conservación de permisos, claves de consulta y borradores. No ejecutó pruebas duplicadas.

Chrome verificó ES/EN/ES, el error de horario, el historial, los valores y los motivos exactos de ambos diálogos, sin recarga ni solicitudes de escritura. El cambio dentro del modal usa una simulación explícita del estado; no añade un selector ni acredita interacción con el encabezado detrás del diálogo. No se ejecutaron tareas ni se probaron operaciones reales, WorkOS o todos los roles. No hay una demo persistente.

Evidencia en outputs del proyecto: `tareas-vitest.log`, `tareas-types.log`, `tareas-vitest-final.log`, `tareas-build-final.json`, `tareas-lint-final.json`, `tareas-guards-final.json`, `tareas-chrome.json` y `tareas-chrome-exit.json`. Sin publicación.
