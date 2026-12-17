# Clientes: Riesgo ES/EN — cierre funcional local

2026-12-16. Checkout existente C:/Users/andre/.codex/worktrees/enquo-localizacion-completa/banking-platform-front, rama `feat/frontend-localizacion-completa-local`, HEAD/base `68ac8bc8f41a9a4e01a478beba2fe85aa46b5cd5`. Entrega sin commit, push ni merge.

## Corte cerrado

Riesgo dentro de la ficha: consulta, historial, evaluación autorizada y su confirmación anidada, solicitud de reevaluación y lectura limitada. Se retira únicamente su scope de español; otros contenidos de ficha e historial general conservan su tratamiento previo. En el fallback de consulta limitada se sobreescribe solo el contexto de Riesgo y su lang. DialogoFicha admite selector opcional desactivado por defecto para conservar otros consumidores; Riesgo lo activa.

Se mantienen cliente, evaluaciones existentes y borrador al alternar ES→EN→ES. El historial muestra varios registros; no se inventó un nuevo selector de evaluación. PEP, antecedentes y observaciones persisten en formulario y confirmación. Antecedentes/nombres/grupos de catálogo API, observaciones y motivos se conservan literales, incluso Activo/Guardar cuando coinciden con claves de traducción. Solo el grupo alternativo propio sin clasificación se traduce.

Estados, resultados, validación y avisos propios se presentan por código/datos estructurados; fechas usan idioma preservando calendario y zona declarada. Los mensajes externos desconocidos permanecen literales. Para registro incierto por red/5xx/respuesta inválida, el texto indica comprobar historial antes de reenviar; el flujo, los reintentos y las reglas no cambian.

No se modifican criterios, puntuación, cálculo, vigencia, autorización ni payloads. El backend sigue calculando el resultado. La evaluación no anticipa niveles o resultados antes del envío; los valores de prueba son respuestas fijas ficticias. No se cambia MFA, backend ni servicios compartidos.

## Evidencia ejecutada

- Vitest inicial: 5 archivos, 49/49. GestionRiesgo, EvaluacionRiesgoForm, api/riesgo, FichaClientePage e integridad language; reutiliza pruebas de reglas/contratos/permisos y fechas. Se añadieron aserciones de fecha inglesa dentro de pruebas existentes.
- Hallazgo de Terra corregido: orientación de registro incierto y conservación de errores externos. Se ejecutaron solo consumidores afectados, integridad y nuevo riesgo-presentacion.test: 4 archivos, 30/30. El archivo nuevo aporta cuatro casos (red, 503, respuesta inválida, externo). Total 53 casos unitarios distintos; no se suman los repetidos.
- Chrome/Vite E104: cinco escenarios finales aprobados. Consulta/historial conserva cliente 42, registros 7/6 y observaciones propias. Evaluación conserva PEP, antecedente, observación y validación ES/EN con diálogo abierto, abre confirmación anidada y alterna sin perder el borrador. Único POST ficticio verifica exactamente esPEP/antecedentes/observaciones, sin campos de resultado elegidos por frontend.
- Solicitud de reevaluación conserva motivo y error local exactos ES/EN, verifica POST simulado202 y estado pendiente sin habilitar otra evaluación. Lectura limitada con ASESOR y solo función de consulta de Riesgo conserva historial sin controles de evaluación. Fallo de historial conserva cliente y mensaje externo literal; recuperación cambia de idioma.
- El primer escenario se detuvo en dos ajustes de prueba: traducción existente Assessment en lugar de Evaluation y texto Activo presente legítimamente en varios campos. Se precisaron las aserciones por campo; se ejecutaron los casos detenidos y pendientes. No se repitieron recorridos de navegador ya aprobados. Ronda final 5/5.
- Todos los escenarios interceptan API y bloquean recursos externos/métodos no previstos; una carga de documento por caso. Únicamente un registro201 y una solicitud202, ambos en memoria según su escenario. Cero escrituras reales. No acredita cálculo, autorización, recuperación ni aprobaciones reales de backend/WorkOS.
- ESLint del lote aprobado y se repitió solo E2E tras ajustar sus selectores. Tipos globales: salida 2 con los mismos 12 diagnósticos previos en Bóveda, Caja, Contabilidad y pantallas de Productos de Organización; ninguno en Riesgo. No se declara build global aprobado.
- Agente ligero completó fuente y corrección; Terra revisó el alcance y la orientación de errores por lectura, sin ejecutar suites duplicadas. Las huellas de 125 archivos anteriores protegidos fuera del bloque permanecen intactas.

Captura revisada: outputs/localizacion-clientes-riesgo-cierre-20261216/confirmacion-english.png del proyecto ChatGPT. Activo es un antecedente ficticio personalizado y permanece literal.

Repetición acotada desde el checkout, PowerShell: `$env:E104_SIMULADO='1'; npx --no-install playwright test e2e/localizacion-clientes-riesgo.spec.ts --max-failures=1`. Chrome usa Vite en 127.0.0.1:5176 durante las pruebas y se cierra al terminar. No es URL persistente ni sesión real.

Este cierre supera el pendiente de Riesgo del informe anterior de datos generales. No incluye alta/reincorporación que reutilizan formulario, otras áreas de Clientes ni publicación del frontend completo. Se detiene el avance al terminar Riesgo.
