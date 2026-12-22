# Caja, fase 2. Administración

Base local `13968c5a`. Alcance de la rama `feat/frontend-caja-idioma-local` después de la fase de ventanilla.

| Vista | Implementación |
| --- | --- |
| Tipos de movimiento | Encabezado, metadatos de catálogo, naturaleza y diálogos compartidos. |
| Cajas físicas | Consulta, filtros, estados, alta, activación y desactivación. |
| Detalle de caja | Datos, avisos, solicitud de límite y errores. |
| Jornadas | Columnas, filtro, fechas, estados, validación, ausencia de resultados y paginación. |
| Dotaciones | Solicitudes, devoluciones, piezas, resolución, confirmación, rechazo, errores y resultados reactivos. |
| Cierres | Diferencias, devoluciones, confirmación, autorización y observaciones. |
| Fin del día | Fecha, agencia, estado, resumen, pendientes conocidos, enlaces y mensajes propios por código. |

## Contratos y datos

Las operaciones, permisos y valores enviados permanecen iguales. La descripción de los tipos de movimiento es editable; no hay procedencia acreditada de semillas por código y valor original en este corte. Se preservan tanto descripciones como códigos. El contrato de `src/features/catalogos/api/catalogos.contract.ts` enumera la naturaleza I/E. Los rótulos visibles se presentan Ingreso/Egreso o Inflow/Outflow; el valor del registro y del formulario es el original.

El contrato de Fin de día (`src/features/caja/api/caja.contract.ts`) ofrece nombre y detalle como texto del servicio. No se dispone del código de origen vigente para acreditar las combinaciones de código y textos exactos. Se preservan ambos campos tal como se reciben. Los estados propios, resumen, tipos de pendientes conocidos, fechas y errores documentados se localizan en el frontend. Los errores externos desconocidos conservan el comportamiento previo.

El selector aprobado no se duplica dentro de diálogos. La UI de las siete rutas sigue el idioma de la sesión. Los valores de formulario, filtros y descripciones se mantienen. Los resultados de las bandejas guardan la causa de error y la acción resuelta para renderizar su idioma al cambiar, sin repetir una solicitud.

## Validación

`e2e/localizacion-caja-admin.spec.ts` prepara tres recorridos E104 con API interceptada, bloquea los demás orígenes y todas las escrituras de negocio, y distingue la simulación de cambio de idioma con diálogo abierto. La revisión estática inicial no detectó bloqueantes. La ejecución inicial de TypeScript detectó tres diagnósticos en campos anulables del alta y la referencia al nombre anterior del helper de rutas; se corrigieron y `npm run typecheck` terminó con código 0.

- Integridad de catálogo (`language.test.ts`): 11/11.
- Regresión focalizada de Caja administración: 59/59 en ocho archivos (estadoCaja, finDeDia API, integracionCaja, finDeDia, dotacion, EstadoVentanillas, jornadasAbiertas y useVentanillasAbiertas).
- Chrome: tres recorridos distintos aprobados; resultados y repetición focal documentados en el cierre siguiente.

## Cierre local de la fase administrativa

Build de producción y tipos aprobados, paquete `index-eKpEClDH.js` (código de salida 0 guardado en `outputs/caja-admin-build-final.json` del proyecto). Lint del diff aprobado; integridad del catálogo 11/11 y regresión focal 59/59, sin repetir ventanilla.

Chrome: tres recorridos distintos aprobados con API simulada y escrituras de negocio bloqueadas. La primera ejecución aprobó jornadas/fin de día (26,2 s) y bandejas de supervisor (21,7 s). El recorrido de tipos/cajas/detalle se detuvo por dos encabezados con igual texto; se precisó el título de nivel 1 y pasó su repetición focal (35,8 s). Un filtro previo no seleccionó pruebas y se corrigió sin ejecutar ni repetir los otros casos. Los informes JSON están en los outputs del proyecto. No acreditan integración real con WorkOS ni acciones financieras reales.

La revisión de Terra no identificó bloqueantes en el diff inspeccionado. La comparación de 16 archivos no encontró cambios en estilos ni en argumentos de mutaciones y nombres de campos. Dos propiedades de estado de la interfaz solo sustituyen el título de vacío por su traducción; conservan carga, error, reintento y condiciones. UTF-8 de los 21 archivos comprobados, correcto.

El alcance incluye las siete rutas administrativas y reutiliza la fase de ventanilla. Los textos editables de catálogos y los detalles de servicio sin correspondencia verificable siguen intactos. Selector, login, permisos, filtros y borradores conservados. Todo permanece local, sin publicación ni merge de Caja.
