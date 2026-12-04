// Archivo Barril (Barrel file): Centraliza y controla la API pública de este módulo.
// Sirve para exportar únicamente los componentes, hooks o tipos que otros módulos necesitan usar, ocultando los archivos internos.

export { BitacoraPage } from '@/features/auditoria/pages/BitacoraPage'
export { DetalleEventoPage } from '@/features/auditoria/pages/DetalleEventoPage'
export { IntegridadPage } from '@/features/auditoria/pages/IntegridadPage'
export { TareasPage } from '@/features/auditoria/pages/TareasPage'
export { puedeReejecutarTarea } from '@/features/auditoria/lib/tareas'
export { TAREAS_ROLES } from '@/features/auditoria/api/tareas.contract'
export { PestanaHistorial } from '@/features/auditoria/components/PestanaHistorial'
