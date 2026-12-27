# Localización ES/EN: conjunto integrado para revisión

Este corte continúa los PR #338 y #348, ya integrados, y amplía el PR #242 para evitar otro PR con contenido duplicado. Base de integración: `f3ba9a00e4de37e65f20e7074dbbac3563dd57a9` de `develop`. El cierre local anterior y los informes individuales conservan su carácter histórico; esta es la evidencia del conjunto preparado para publicación en borrador. No autoriza merge.

## Alcance

Textos que el frontend muestra al personal: navegación, pantallas, formularios, diálogos, estados, validación, avisos y etiquetas accesibles. Se reutilizan los catálogos y la preferencia ES/EN. Los recorridos representativos incluyen administración, Clientes, Productos, Catálogos, cuentas, tarjetas, crédito, caja, bóveda, ventanilla, contabilidad, reportes, transacciones, ATM, auditoría y tareas. La matriz conserva la evidencia por bloque; no equivale a probar todas las combinaciones de roles y estados.

Se mantienen permisos, contratos, códigos, cálculos, valores enviados, filtros, selección y borradores. Los nombres y descripciones personalizados no se traducen. Los valores base propios solo se presentan traducidos por código estable y coincidencia del original por campo; un valor original reingresado idéntico sigue siendo indistinguible. Backend, datos guardados, WorkOS alojado, documentos externos y errores externos desconocidos quedan fuera.

El selector aprobado permanece compacto junto al perfil y en inicio de sesión, sin añadirse a diálogos. Las pruebas con modal abierto cambian el estado de idioma de forma simulada: no afirman que el encabezado sea interactuable detrás de un modal.

## Integración del trabajo del equipo

Se conservaron la carga diferida de páginas, módulos y espacios SaaS, sesión y cambio de agencia, contraste y accesibilidad. También se incorporaron los cambios posteriores de atajos, cierre de aprobaciones fallidas, enlace entre asiento y transacción, historial de reportes y trazabilidad DevSecOps. Se resolvieron los conflictos por fragmentos, conservando guardas, acciones, rutas y contratos. El nuevo historial de reportes también sigue ES/EN.

La revisión lectora de GPT-6.1 Terra no encontró bloqueos en los cuatro conflictos finales. Confirmó que los efectos de consulta de Productos del antiguo #242 se conservan y que las nuevas aserciones recuperan estados, conteos y enlaces. El agente ligero realizó las ediciones y las comprobaciones focalizadas; el principal coordinó Chrome y consolidó resultados por archivo, sin sumar dos veces las repeticiones.

## Resultado local

| Comprobación | Evidencia |
| --- | --- |
| Tipos y compilación | `npm run build` aprobado, incluido `tsc -b`, tras integrar la base final. Vite mantiene el aviso de tamaño de algunos chunks. |
| Lint | Ronda completa aprobada; tras integrar los cambios posteriores se comprobaron los archivos afectados y, por último, los dos specs corregidos. Sin modificar reglas. |
| Unitarias | 2297 casos distintos de 265 archivos aprobados, sin omisiones. Se reutilizó la ronda global y se sustituyeron únicamente los resultados de archivos repetidos; la última integración ejecutó 86 casos focalizados. |
| Chrome | 135 escenarios distintos de 32 archivos aprobados, sin omisiones. Ronda global: 126 aprobados y un fallo de Reportes. Ronda focal de integración: 22 aprobados y nueve fallos de Productos por codificación del spec. Última ronda: 14/14 en Productos y Reportes. Las consolidaciones sustituyen archivos completos y conservan los logs originales. |
| Idioma y datos | Alternancia sin recarga, datos personalizados, filtros y borradores en recorridos representativos. El nuevo historial conserva filtros y valores propios; su escenario comprueba fechas de filtro, no el formato visible de fecha/hora de cada fila. |
| UTF-8 | 1233 archivos de texto aprobados después de reparar la codificación del spec de Productos. |
| DevSecOps | Script vigente aprobado: 0/36 requisitos con etiqueta, piso 0, igual a develop. El resultado respeta el control del equipo y no acredita cobertura de esos requisitos. |
| Red | Chrome y Vite usan un destino local que deniega conexiones no simuladas. Preflight bloquea otro loopback y HTTP/HTTPS externos. No se usaron servicios ni datos de negocio reales. |

El fallo inicial de Reportes ocurrió antes de alternar idioma. Se reforzó la selección por valor y sus aserciones antes y después de validar; la aplicación no se cambió para ocultarlo. Las dos ejecuciones posteriores del recorrido aprobaron. No se afirma una causa raíz no demostrada. La reparación de Productos recuperó UTF-8 del archivo de prueba sin eliminar aserciones.

## Evidencia y límites

Los artefactos locales están en `outputs` del proyecto ChatGPT: `pr-completa-vitest-consolidado-f3.json`, `pr-completa-chrome-consolidado.json`, `pr-completa-integracion-f3.json`, las carpetas `pr-completa-chrome`, `pr-completa-chrome-f3`, `pr-completa-chrome-final` y los logs `pr-completa-f3-*`. No se publican secretos ni esos logs completos dentro del repositorio.

Árbol comprobado antes de añadir este informe: `7623499875cb706c9ec1ef94b80484f89c97e5c4`. Los cambios posteriores de preparación son documentación y metadatos Git; la comprobación de fuentes registra que no alteran el código probado. El commit de continuidad de #242 debe conservar exactamente el árbol final, sin volver a aplicar el parche antiguo y sin force push.

Estas pruebas son simuladas. No certifican WorkOS real, operaciones de negocio ni todas las combinaciones de permisos. CI, Sonar y Cloudflare deben evaluarse para el SHA publicado; no se presentan aquí como aprobados anticipadamente. El PR permanece en borrador, sin merge.