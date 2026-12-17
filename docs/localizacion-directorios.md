# Directorios ES/EN — cierre funcional local

2026-12-15. Checkout existente C:/Users/andre/.codex/worktrees/enquo-localizacion-completa/banking-platform-front. Rama `feat/frontend-localizacion-completa-local`, HEAD/base `68ac8bc8f41a9a4e01a478beba2fe85aa46b5cd5`. Cambios de esta entrega sin commit, push ni merge.

## Resultado y alcance

La ruta `/organizacion/directorios` sigue el idioma global. Se localizaron las pestañas de agencias y usuarios, filtros, títulos/cabeceras/caption, orden, paginación, estados y roles conocidos, carga/vacío, acciones y avisos propios. Se reutilizaron el diálogo de restauración y AvisoAgencia ya traducidos. Los enlaces a historiales cambian su etiqueta; esas pantallas no forman parte de esta entrega.

Se conservan filtros de formulario y aplicados, página, orden, permiso org-exportar, restauración solo para ADMIN con capacidad correspondiente, y contratos de API. Las consultas de usuarios y el CSV siguen enviando datos personales por POST en el cuerpo; no se añaden a la URL. La presentación se traduce al renderizar sin incorporar el idioma a las claves de consulta.

Estados de agencia A/I/C/E y tipo Matriz/Sucursal se presentan traducidos por valor controlado. Estados de usuario Activo/Inactivo/Bloqueado y roles reconocidos se traducen por código; textos desconocidos de estado y del campo legacy rol se conservan. El enum roles[] sigue sujeto al contrato previo. Nombres, username, códigos de agencia, identificaciones, motivos y demás datos ingresados no se traducen.

ExportarCsvButton recibió solo localización de sus textos propios: etiqueta por defecto, estado de preparación y error de formato. Este último conserva su tipo para cambiar de idioma al mostrarse; errores externos conservan el mensaje recibido. Se mantiene autorización, solicitudes, formato, nombre y contenido del archivo, sin traducir datos ni documentos del servidor.

## Evidencia ejecutada

- Vitest: 22/22, dos archivos existentes: filtros.test.ts de Usuarios e integridad language.test.ts. Se reutilizaron, sin ejecutar la batería completa de Usuarios ni suites globales.
- Chrome/Vite E104: cinco escenarios distintos aprobados. Cuatro nuevos focalizados y una regresión existente de e2e/usuarios.spec.ts (directorios envia filtros personales en el cuerpo para buscar y exportar).
- Agencias ES→EN→ES: página 2 conservada, filtro aplicado, restauración con motivo exacto y diálogo abierto, aviso posterior en inglés. Solo POST de restauración simulado.
- Usuarios ES→EN→ES: nombre/ID/agencia aplicados, nombre posterior sin aplicar, sort nombres ascendente y página 2 preservados. Usuario llamado Activo se conserva mientras el estado conocido cambia a Active; Guardar y ROL_PERSONALIZADO permanecen literales. Consulta verifica filtros aplicados y no el borrador, sin datos en URL.
- CSV: error de formato simulado cambia a inglés sin perder filtros; exportación posterior verifica cuerpo POST, nombre usuarios.csv y contenido idéntico al CSV ficticio, incluido Activo en español. No se modifica el archivo descargado.
- AUDITOR sin org-exportar conserva consulta y página, sin botones de restauración/exportación. Esto acredita presentación local representativa, no autorización real del backend.
- La primera ejecución se detuvo en una expectativa de prueba que suponía Deleted; el catálogo existente usa Removed. Se ajustó solo la expectativa y se ejecutaron el escenario detenido y los pendientes. Ronda final 5/5; no se repitieron módulos ajenos.
- Los cuatro escenarios nuevos interceptan API y bloquean solicitudes externas y métodos fuera de los mocks; comprueban una sola carga del documento y ausencia de solicitudes inesperadas. La regresión existente conserva su simulador. Cero escrituras reales; POST de búsqueda/exportación y restauración siempre se resuelven con respuestas ficticias.
- ESLint focalizado aprobado. Tipos globales: salida 2 con los mismos 12 diagnósticos previos de Bóveda, Caja, Contabilidad y pantallas de Productos de Organización; ninguno en Directorios o ExportarCsvButton. No se declara build global aprobado.
- Terra revisó fuente y fixtures por lectura sin encontrar defectos concretos; no ejecutó suites duplicadas. Agente ligero editó, principal integró y ejecutó la validación.
- Se comprobaron las huellas de 92 archivos anteriores fuera del bloque: permanecen intactos.

Captura revisada: outputs/localizacion-directorios-cierre-20261215/usuarios-english.png en el proyecto ChatGPT. Los nombres ficticios en español son datos conservados deliberadamente.

## Repetición acotada

PowerShell desde el checkout: `$env:E104_SIMULADO='1'; npx --no-install playwright test e2e/localizacion-directorios.spec.ts --max-failures=1`. Para la regresión existente, seleccionar solo su título con --grep en e2e/usuarios.spec.ts. Vite usa 127.0.0.1:5176 mientras duran las pruebas y se cierra al finalizar. No se entrega una URL persistente ni una sesión real de WorkOS.

El cierre corresponde únicamente a Directorios. No acredita integración real con proveedores/backend ni despliegue del frontend completo. Se conserva el trabajo pendiente de los demás módulos y se detiene el avance al terminar este bloque.
