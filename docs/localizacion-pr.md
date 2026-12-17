# Integración del conjunto validado ES/EN para PR en borrador

17/12/2026. Rama feat/frontend-localizacion-validada-pr, checkout C:/Users/andre/.codex/worktrees/enquo-localizacion-validada-pr/banking-platform-front. Integrado sobre develop 0254062a8ea83ec8d8347207403b0bfadc152451, conservando las correcciones del equipo añadidas durante la preparación. Sin merge a develop.

## Qué incluye

Selector y dependencias comunes; Usuarios, Catálogos, Seguridad/roles, Agencias, Entidad, Directorios, Parámetros, Aprobaciones y los cortes de Clientes de consulta/ficha general, riesgo, direcciones, correos, documentos/archivos, relacionados, estado/reincorporación e historial. Los cambios nuevos del equipo en develop se conservan y se verifican en las superficies afectadas.

El origen feat/frontend-localizacion-completa-local (HEAD 68ac8bc con cambios sin publicar) permanece intacto. Se guardaron huellas de 1.085 archivos para comprobarlo. Las 16 guías de cierre y escenarios existentes se conservan como evidencia de los bloques; sus rutas/fechas originales describen aquella ejecución, no una integración real con servicios.

## Qué se separó

Se excluyeron 151 archivos del delta acumulado, entre ellos las pantallas parciales de Caja, Bóveda, Crédito, Contabilidad y Productos, sus pruebas de ola y cambios de rutas/CI ajenos. Se mantiene la versión de develop de esas áreas. Productos y el #242 quedan fuera de esta rama para evitar duplicación.

Los seis catálogos de traducciones de operaciones/finanzas/contabilidad/productos no se arrastran completos. Solo 353 claves consumidas por componentes incluidos se conservaron en validated-dependency-messages.ts; la integridad y los recorridos verificarán el catálogo final. La existencia de una traducción reutilizada no declara cerrado su módulo original.

De Auditoría solo se reutilizan la pestaña/tabla visibles en fichas y sus pruebas. De Contabilidad se necesita la presentación de etiquetas usada por Aprobaciones; mantiene el comportamiento de develop cuando no se pasa idioma explícito y conserva nombres personalizados. No se incluyen pantallas contables.

## Integración y validación

Estado local: conjunto integrado y validado, preparado para PR en borrador. Se resolvieron doce conflictos iniciales y uno al actualizar la base, preservando las guardas judiciales/contables de Aprobaciones, las sesiones y el alta por aprobación de Usuarios y el almacenamiento omitido de Archivos. Terra revisó de forma focalizada esas resoluciones, las dependencias y los permisos; no ejecutó las pruebas.

| Comprobación | Resultado |
| --- | --- |
| TypeScript | Aprobado. Ninguno de los 12 diagnósticos del checkout original aparece en el recorte. |
| ESLint | Ronda global sin avisos aprobada; solo se repitió lint de los archivos corregidos. |
| Vitest | 2.076 pruebas distintas en 238 archivos aprobadas. La ronda global aprobó 235 archivos; solo se repitieron los tres afectados por una clave duplicada, la preservación de Error simple y un mock transitivo incompleto. |
| Build | Producción aprobada, incluidos tipos finales. Aviso no bloqueante de tamaño de chunk. |
| Chrome ES/EN | 79 casos de los 16 escenarios de localización aprobados: 16 iniciales y 63 de la continuación, sin repetir los primeros. |
| UTF-8 y diff | 1.105 archivos de texto revisados sin codificación dañada; diff sin errores de espacios. |
| Checkout original | 1.085 huellas coinciden, sin archivos de trabajo alterados. |

El caso de Archivos compartía un localizador entre progreso y éxito simultáneos durante la invalidación de consultas: se precisó al texto exacto del éxito y se continuó solo con los casos pendientes. No se modificó su flujo por ese ajuste de prueba.

Los casos usan API interceptadas y datos ficticios, conservan selección, filtros, borradores, motivos y permisos de UI, y bloquean escrituras reales. La ejecución de Vite con dependencias enlazadas usó fuente alternativa al bloquearse la ruta local de la tipografía; no es una certificación visual exhaustiva. El build de producción sí generó sus archivos de tipografía.

Las funciones nuevas de develop fuera de los cortes de localización conservan su implementación y textos originales. No se declara localización completa de todo el frontend ni integración real con servicios.

Los checks de GitHub y el estado de Cloudflare para el SHA publicado se consultan después de abrir el borrador. El resultado remoto se entrega con el enlace del PR; no se configura ningún servicio ni se hace merge.

## Límites

Solo interfaz del frontend. Sin backend, SQL, Azure, WorkOS, Cloudflare/configuración ni datos compartidos. Los recorridos ES/EN usan datos/respuestas ficticios; no acreditan permisos efectivos ni operaciones reales. El PR se publicará en borrador para revisión; no se habilita auto-merge ni se hace merge.