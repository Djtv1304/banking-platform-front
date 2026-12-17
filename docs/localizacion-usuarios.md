# Usuarios ES/EN: cierre funcional local

Estado: traducción de la interfaz de Usuarios completada y recorridos representativos verificados en Chrome con datos simulados. No se ha publicado ni hecho merge. Base local: `68ac8bc`; cambios de esta entrega en el árbol de trabajo.

## Alcance verificado

Listado y filtros; ficha; alta con borrador; edición de datos personales; rol, estado, acceso y asignaciones de agencias; traslado; seguimiento de solicitudes y avisos. Los diálogos intervenidos permiten cambiar el idioma dentro de ellos. Se preservan entradas, selección, códigos, permisos, nombres y respuestas externas desconocidas. Los estados de los avisos se traducen al renderizar, sin congelar el idioma anterior.

## Resultado de las comprobaciones

- Vitest de `src/features/usuarios` e integridad del catálogo: 6 archivos, 64 pruebas aprobadas; una ejecución.
- Chrome: 3 escenarios bilingües nuevos y 3 regresiones existentes aprobados. Cubren filtro y bloqueo con validación/borrador sin recarga, alta y edición, errores conocidos y externos, asignaciones, roles/aprobación, traslado, protección de edición propia y separación/conciliación del correo. Se repitieron sólo los casos fallidos o pendientes al ajustar idioma inicial y selectores del entorno simulado.
- ESLint de archivos afectados: aprobado; se repitió sólo sobre los ajustes posteriores.
- UTF-8 y espacios del diff: aprobados para los 28 archivos nuevos/modificados de la entrega comprobados.
- `npm run typecheck`: las incidencias de Usuarios detectadas se corrigieron y ya no aparecen. El chequeo global sigue fallando por trabajo pendiente fuera de Usuarios, en Bóveda, Caja, Catálogos, Contabilidad y Organización. No se declara el frontend completo listo para integrar ni se reconstruyó toda la aplicación.

Terra revisó el módulo y detectó un aviso con estado traducido almacenado. Se corrigió guardando el estado estable y se verificó el cambio de idioma del aviso en Chrome. También se corrigió mecánicamente una colisión de variable previa en `ConfirmarCuentaDialog.tsx` que impedía arrancar la aplicación; no se continuó la localización de Contabilidad.

## Repetir el recorrido focalizado

```powershell
$env:E104_SIMULADO='1'
npx --no-install playwright test e2e/localizacion-usuarios.spec.ts
```

El modo E104 reutiliza Vite y Chrome. Sus pruebas comienzan en español y cambian explícitamente a inglés y de vuelta. Todas las respuestas de API se interceptan; algunos cambios se simulan para comprobar avisos y aprobación. No hay escrituras reales ni integración acreditada con WorkOS o un backend real. Los escenarios antiguos de `e2e/usuarios.spec.ts` se reutilizaron, sin repetir toda la batería.

## Método de esta entrega

Un ejecutor ligero para completar el lote, una revisión Terra y comprobaciones agrupadas del principal. La traducción fue manejable reutilizando lo existente; los ajustes adicionales estuvieron principalmente en los fixtures y selectores de las pruebas. Para otra familia se reutilizarán el idioma inicial explícito, el selector accesible real y localizadores estables entre idiomas, sin volver a preparar esa infraestructura. No se inicia otro módulo con esta entrega.
