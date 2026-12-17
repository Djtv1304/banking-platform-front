# Clientes: Direcciones ES/EN — cierre funcional local

2026-12-16. Checkout existente C:/Users/andre/.codex/worktrees/enquo-localizacion-completa/banking-platform-front; rama `feat/frontend-localizacion-completa-local`, HEAD/base `68ac8bc8f41a9a4e01a478beba2fe85aa46b5cd5`. Entrega sin commit, push ni merge.

## Alcance

Listado de direcciones de ficha, alta/edición, dirección principal, retirada y consulta sin edición. Se reutilizó la localización y el scope global que ya tenía ficha-direcciones; no se modificaron FichaClientePage ni otras pestañas. Los diálogos existentes incorporan el selector de idioma y conservan su estado.

Textos propios, conteos, etiquetas accesibles, avisos y mensajes de validación siguen ES/EN. País, provincia, ciudad, código/tipo de dirección, dirección elegida y borrador se conservan. Nombres de catálogo y datos personalizados permanecen literales; no se traduce información almacenada. Se retiró un mapeo inferido de tipos base porque el contrato no demuestra el nombre original por código. Sin ese dato, se muestra nombre recibido o código; no se requiere cambiar backend para cerrar los textos propios.

No se modificaron schemas, validaciones, permisos, acciones, consultas, payloads ni reglas de principal única. lib/direcciones.ts quedó sin diff. Campos enmascarados de edición empiezan vacíos y solo se envían si se escriben; no se reenvía la máscara. MFA y revelación permanecen intactos.

## Pruebas ejecutadas

- Vitest: cuatro archivos existentes, 39/39 en una sola ronda: GestionDirecciones, lib/direcciones, api/direcciones.api e integridad language. Reutiliza comprobaciones de campos, contratos, principal, acciones y payloads, sin pruebas de módulos ajenos.
- Chrome/Vite E104: cinco escenarios distintos aprobados. Primera ronda aprobó edición, alta, principal y baja. Solo lectura se detuvo porque una aserción buscaba un texto aislado que comparte elemento con la insignia Principal; se precisó al contenido de su tarjeta y se repitió únicamente ese caso (1/1). No hubo cambios funcionales por ese ajuste de prueba.
- Edición: cliente 42/dirección 2, país/provincia/ciudad/tipo y borrador exactos ES→EN→ES; primer PATCH ficticio falla con mensaje externo Activo, conservado literal; reintento simulado guarda solo sector/calle, sin máscaras ni campos vacíos sin cambio. Aviso de éxito reactivo en ambos idiomas.
- Alta: ubicación seleccionada, tipo/código y validación local exacta cambian de idioma conservando el borrador. POST ficticio comprueba todos los valores y tipos esperados.
- Principal: confirmación abierta conserva dirección; respuesta simulada de principal única deja de ofrecer su retirada, respetando las restricciones existentes. Baja: confirmación abierta conserva dirección; DELETE simulado la retira del listado activo y conserva el registro en retiradas.
- Solo lectura: máscara/nombre personalizado conservados, sin controles de modificación ni revelación. Cada caso verifica cliente/ruta y una sola carga de documento. API interceptada, tráfico externo y métodos no previstos bloqueados. Todos los cambios se responden en memoria: cero escrituras reales. No acredita autorización, principal única, MFA o baja en backend real.
- ESLint del lote aprobado; se repitió solo E2E tras ajustar la aserción. Tipos globales: salida 2 con los mismos 12 diagnósticos previos de Bóveda, Caja, Contabilidad y pantallas de Productos de Organización; ninguno en Direcciones. No se declara build global aprobado.
- Agente ligero editó y retiró el mapeo no demostrado; Terra revisó fuente/fixtures por lectura sin otros defectos. Principal integró y probó. Las huellas de 136 archivos anteriores protegidos fuera del bloque siguen intactas.

Captura revisada: outputs/localizacion-clientes-direcciones-cierre-20261216/edicion-english.png en el proyecto ChatGPT. El tipo personalizado y los datos del borrador permanecen deliberadamente en su texto original.

Repetición focalizada desde el checkout, PowerShell: `$env:E104_SIMULADO='1'; npx --no-install playwright test e2e/localizacion-clientes-direcciones.spec.ts --max-failures=1`. Chrome usa Vite en 127.0.0.1:5176 durante las pruebas y se cierra al terminar; no es URL persistente ni sesión real.

Este cierre no incluye las demás áreas de Clientes ni el registro que reutiliza parte de los campos. Se detiene el avance al terminar Direcciones, sin publicación ni merge.
