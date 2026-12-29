// Archivo Barril (Barrel file): Expone la configuración pública de la aplicación.

// La presentación institucional se consulta mediante shared/institucion.

// Funciones de desarrollo: fuera del build de producción (ver vite.config.ts). El enrutador repite la expresión
// porque solo así el empaquetador descarta el import de la pantalla.
export const CON_SIMULADOR_ATM = import.meta.env.DEV || import.meta.env.VITE_SIMULADOR_ATM === '1'
