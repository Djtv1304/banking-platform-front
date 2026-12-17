# Seguridad: roles y accesos ES/EN — cierre funcional local

2026-12-15. Rama existente `feat/frontend-localizacion-completa-local`, HEAD/base de esta entrega `68ac8bc8f41a9a4e01a478beba2fe85aa46b5cd5`. Cambios locales sin commit, push ni merge. Otros módulos pendientes se conservan fuera de esta entrega.

## Resultado

Las rutas activas `/seguridad/roles` y `/seguridad/pestanas` siguen el idioma global. Consulta de roles, etiquetas del menú mostrado por rol, editor de funciones, filtros, validación, estados y diálogos propios cambian entre Español y English sin recargar. Se reutilizó el catálogo existente; se completaron un párrafo y ocho etiquetas faltantes. La búsqueda reconoce nombre de función y módulo visibles y originales; la etiqueta del grupo se calcula sobre todo el catálogo para que no cambie al filtrar.

Se conservan códigos, selección, borrador, motivo, dependencias y funciones protegidas. No se cambian decisiones de autorización, payloads ni persistencia de permisos. Los errores propios se presentan por código; mensajes externos desconocidos y nombres personalizados permanecen literales. No se traduce información almacenada ni se modifica backend.

Los nombres base ya cotejados se presentan en inglés solo por ID estable + campo original coincidente: 81 funciones. Fuente previa reutilizada: funciones_catalogo.py, blob `70d0a33dff4d83009496cd33d99a4c3f676f5a0a`. Motivo protegido: funciones.py, blob `50611c23b4505bac2a01e046c084b91081f0f826`. Un valor reingresado idéntico al original no puede distinguirse sin procedencia adicional; no se cambia el contrato.

## Evidencia ejecutada

- Vitest: 8 archivos, 47/47 pruebas. RolesAccesosPage, nombres/búsqueda, error-acceso, motivo-acceso, borrador-funciones, funciones.api, accesos.api e integridad de idioma. Incluye protección de nombres personalizados y pruebas existentes de dependencias, conflictos y cambios explícitos.
- Chrome instalado, Playwright/Vite E104, datos y sesión simulados: 3/3. Consulta clásica y consulta con autorización por funciones activas, ambas ES→EN→ES. Editor: rol ADMIN, retirar una función localmente, conservar dependencia, función protegida no editable, nombre personalizado literal, búsqueda por módulo inglés, filtro y motivo exactos al alternar. Confirmación abierta ES→EN→ES y vuelta al mismo borrador. Cero solicitudes de escritura de negocio.
- UTF-8 y espacios del diff: aprobados en los 14 archivos del alcance. Las huellas de 69 archivos con avances ajenos permanecen idénticas.
- ESLint focalizado: aprobado. Tipos globales: salida 2, 13 diagnósticos previos ajenos a Seguridad (Bóveda, Caja, Contabilidad y Organización); ninguno en Seguridad ni en sus pruebas nuevas. No se declara build global aprobado.
- Agente ligero reutilizó los avances y realizó ajustes de páginas y escenario. Principal completó integración y pruebas; Terra revisó defectos de búsqueda, etiquetas y diff final, sin hallar cambios en lógica de permisos. Terra no ejecutó suites duplicadas.

Captura del editor inglés: outputs/localizacion-seguridad-cierre-20261215/editor-english.png del proyecto ChatGPT. La captura deja el motivo ficticio deliberadamente en español, conservado exactamente.

## Repetición focalizada

Desde este checkout, PowerShell: `$env:E104_SIMULADO='1'; npx --no-install playwright test e2e/localizacion-seguridad.spec.ts --max-failures=1`. Usa Chrome y Vite en 127.0.0.1:5176 durante la prueba; todas las API de este escenario se interceptan. El servidor se cierra al terminar: no se entrega una URL persistente ni se simula una sesión real de WorkOS.

Esto acredita la interfaz local representativa de roles/accesos y la conservación de su estado, no la autorización del backend ni una integración real con proveedores. El componente legado PestanasRolPage no está enrutado y no amplía el cierre. Sin pruebas globales repetidas, servicios compartidos, publicación ni merge.
