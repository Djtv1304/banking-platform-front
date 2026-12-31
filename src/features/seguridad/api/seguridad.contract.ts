import { z } from 'zod'
import { RUTA_RECLASIFICACION } from '@/features/contabilidad/lib/reclasificacion'

/** SEG-01..08 (backend app/modules/seguridad): permisos de los roles en WorkOS y pestañas por rol. */
export const SEGURIDAD_ENDPOINTS = {
  permisos: '/api/v1/seguridad/permisos',
  permiso: (slug: string) => `/api/v1/seguridad/permisos/${encodeURIComponent(slug)}`,
  roles: '/api/v1/seguridad/roles',
  permisosRol: (rol: string) => `/api/v1/seguridad/roles/${encodeURIComponent(rol)}/permisos`,
  permisoRol: (rol: string, slug: string) =>
    `/api/v1/seguridad/roles/${encodeURIComponent(rol)}/permisos/${encodeURIComponent(slug)}`,
  pestanas: '/api/v1/seguridad/pestanas',
} as const

export const permisoSchema = z.object({
  slug: z.string(),
  nombre: z.string(),
  descripcion: z.string().nullable(),
  sistema: z.boolean(),
})
export type PermisoWorkOS = z.infer<typeof permisoSchema>

/** SEG09 · Permisos generales: <área>-<acción>, p. ej. prd-aprobar o con-cerrar (igual que el backend) */
export const SLUG_PERMISO = /^[a-z][a-z0-9]{1,9}-[a-z0-9][a-z0-9-]{1,40}$/
export const nuevoPermisoSchema = z.object({
  slug: z.string().trim().regex(SLUG_PERMISO, 'Usa <área>-<acción> en minúsculas, p. ej. prd-aprobar.'),
  nombre: z.string().trim().min(1, 'Escribe un nombre.').max(80),
  descripcion: z.string().trim().max(255).optional(),
})
export type NuevoPermiso = z.infer<typeof nuevoPermisoSchema>

/** SEG02 · El código no cambia (WorkOS no lo permite); solo nombre y descripción */
export const edicionPermisoSchema = nuevoPermisoSchema.pick({ nombre: true, descripcion: true })
export type EdicionPermiso = z.infer<typeof edicionPermisoSchema>


export const rolPermisosSchema = z.object({
  rol: z.string(),
  slug: z.string(),
  nombre: z.string(),
  descripcion: z.string().nullable(),
  permisos: z.array(z.string()),
})
export type RolPermisos = z.infer<typeof rolPermisosSchema>

export const pestanaRolesSchema = z.object({
  pestana: z.string().regex(/^\/[a-z0-9][a-z0-9/-]{0,78}$/),
  roles: z.array(z.string()),
})
export type PestanaRoles = z.infer<typeof pestanaRolesSchema>

/** Entradas sin configuración individual por rol. Plantillas usa su permiso de WorkOS. */
export const PESTANAS_FIJAS: readonly string[] = ['/', '/organizacion/organigrama', '/organizacion/consejos', '/seguridad/roles', '/seguridad/pestanas', '/seguridad/certificaciones', '/contabilidad/plantillas', RUTA_RECLASIFICACION, '/auditoria', '/auditoria/integridad']
