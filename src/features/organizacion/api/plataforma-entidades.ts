import { z } from 'zod'

import { MENSAJE_CORREO, MENSAJE_NOMBRE, MENSAJE_RAZON_SOCIAL, esCorreo, esNombre, esRazonSocial } from '@/shared/lib/validaciones'
import { apiClient } from '@/shared/api'
import { esRucValido } from '@/features/clientes/lib/identificacion'
import { esCedulaValida } from '@/shared/lib'

export const PLATAFORMA_ENTIDADES_ENDPOINT = '/api/v1/plataforma/entidades'
export const PLATAFORMA_ENTIDADES_KEY = ['plataforma', 'entidades'] as const
/** La cooperativa que ya opera: no se desactiva y su organización ya está configurada */
export const ID_ENTIDAD_PRINCIPAL = 1

export const entidadPlataformaSchema = z.object({
  idEntidad: z.number().int(),
  nombre: z.string().nullable(),
  ruc: z.string().nullable(),
  estado: z.enum(['A', 'I']),
  organizacionPendiente: z.boolean(),
})
export type EntidadPlataforma = z.infer<typeof entidadPlataformaSchema>

const rucNuevo = z.string()
  .regex(/^[0-9]{10}001$/, 'El RUC debe tener 13 dígitos y terminar en 001.')
  .refine(esRucValido, 'El RUC no es válido.')

/** Como «Datos de la cooperativa» al guardar: el RUC ya registrado no viaja ni se vuelve a validar. */
export function entidadPlataformaFormSchema(rucRegistrado?: string | null, nombreRegistrado?: string | null) {
  return z.object({
    nombre: z.string().trim().min(1, 'Completa este campo.').max(250, 'Usa hasta 250 caracteres.')
      .refine((nombre) => nombre === nombreRegistrado || esRazonSocial(nombre), MENSAJE_RAZON_SOCIAL),
    ruc: z.string().trim().superRefine((ruc, contexto) => {
      if (ruc === rucRegistrado) return
      const resultado = rucNuevo.safeParse(ruc)
      if (!resultado.success) contexto.addIssue({ code: 'custom', message: resultado.error.issues[0].message })
    }),
    estado: z.enum(['A', 'I']),
  })
}
export type EntidadPlataformaForm = z.infer<ReturnType<typeof entidadPlataformaFormSchema>>

export async function listarEntidades(signal?: AbortSignal) {
  const { data } = await apiClient.get<unknown>(PLATAFORMA_ENTIDADES_ENDPOINT, { signal })
  return z.array(entidadPlataformaSchema).parse(data)
}

export async function registrarEntidad({ nombre, ruc }: EntidadPlataformaForm) {
  const { data } = await apiClient.post<unknown>(PLATAFORMA_ENTIDADES_ENDPOINT, { nombre, ruc })
  return entidadPlataformaSchema.parse(data)
}

/** Solo lo que cambió respecto de la ficha abierta */
export function cambiosEntidadPlataforma(original: EntidadPlataforma, datos: EntidadPlataformaForm) {
  return Object.fromEntries(
    (['nombre', 'ruc', 'estado'] as const)
      .filter((campo) => datos[campo] !== original[campo])
      .map((campo) => [campo, datos[campo]]),
  )
}

export async function editarEntidadPlataforma(id: number, cambios: Partial<EntidadPlataformaForm>) {
  const { data } = await apiClient.patch<unknown>(`${PLATAFORMA_ENTIDADES_ENDPOINT}/${id}`, cambios)
  return entidadPlataformaSchema.parse(data)
}

export async function crearOrganizacionEntidad(id: number) {
  const { data } = await apiClient.post<unknown>(`${PLATAFORMA_ENTIDADES_ENDPOINT}/${id}/organizacion`)
  return entidadPlataformaSchema.parse(data)
}

export const moduloSchema = z.object({
  codigo: z.string(),
  nombre: z.string(),
  base: z.boolean(),
  dependencias: z.array(z.string()),
})
export type Modulo = z.infer<typeof moduloSchema>

const modulosEntidadSchema = z.object({ idEntidad: z.number().int(), modulos: z.array(z.string()) })

export const PLATAFORMA_MODULOS_ENDPOINT = '/api/v1/plataforma/modulos'

export async function listarModulos(signal?: AbortSignal) {
  const { data } = await apiClient.get<unknown>(PLATAFORMA_MODULOS_ENDPOINT, { signal })
  return z.array(moduloSchema).parse(data)
}

export async function obtenerModulosEntidad(id: number, signal?: AbortSignal) {
  const { data } = await apiClient.get<unknown>(`${PLATAFORMA_ENTIDADES_ENDPOINT}/${id}/modulos`, { signal })
  return modulosEntidadSchema.parse(data).modulos
}

export async function guardarModulosEntidad(id: number, modulos: readonly string[]) {
  const { data } = await apiClient.put<unknown>(`${PLATAFORMA_ENTIDADES_ENDPOINT}/${id}/modulos`, { modulos })
  return modulosEntidadSchema.parse(data).modulos
}

/** Marcar arrastra las dependencias; desmarcar arrastra a quienes dependen del módulo. */
export function alternarModulo(catalogo: readonly Modulo[], seleccion: ReadonlySet<string>, codigo: string, marcar: boolean) {
  const siguiente = new Set(seleccion)
  const visitar = (actual: string) => {
    if (siguiente.has(actual) === marcar) return
    if (marcar) siguiente.add(actual)
    else siguiente.delete(actual)
    const afectados = marcar
      ? catalogo.find((m) => m.codigo === actual)?.dependencias ?? []
      : catalogo.filter((m) => m.dependencias.includes(actual)).map((m) => m.codigo)
    afectados.forEach(visitar)
  }
  visitar(codigo)
  return siguiente
}

const obligatorio = (maximo: number, mensaje: string) =>
  z.string().trim().min(1, 'Completa este campo.').max(maximo, mensaje)

/** Primer administrador de la cooperativa. La agencia no viaja: el backend usa la matriz sembrada. */
export const primerAdministradorSchema = z.object({
  username: z.string().trim()
    .min(3, 'Usa al menos 3 caracteres.')
    .max(50, 'Usa hasta 50 caracteres.')
    .regex(/^[A-Za-z0-9._-]+$/, 'Usa solo letras sin tildes, números, punto, guion o guion bajo, sin espacios.'),
  nombres: obligatorio(100, 'Usa hasta 100 caracteres.').refine(esNombre, MENSAJE_NOMBRE),
  apellidos: obligatorio(100, 'Usa hasta 100 caracteres.').refine(esNombre, MENSAJE_NOMBRE),
  email: obligatorio(100, 'Usa hasta 100 caracteres.').refine(esCorreo, MENSAJE_CORREO),
  cedula: z.string().trim().refine(esCedulaValida, 'Ingresa una cédula ecuatoriana válida de 10 dígitos.'),
})
export type PrimerAdministrador = z.infer<typeof primerAdministradorSchema>

/** La cooperativa arranca con dos personas distintas: la segunda aprueba lo que pide la primera */
export const administradoresSchema = z.array(primerAdministradorSchema).length(2).superRefine((personas, contexto) => {
  const [primera, segunda] = personas
  for (const campo of ['username', 'email', 'cedula'] as const) {
    if (primera?.[campo] && primera[campo].toLowerCase() === segunda?.[campo]?.toLowerCase()) {
      contexto.addIssue({ code: 'custom', path: [1, campo], message: 'Los dos administradores deben ser personas distintas.' })
    }
  }
})

const administradorInvitadoSchema = z.object({
  username: z.string(),
  email: z.string(),
  estadoInvitacion: z.string().nullish(),
})

const entidadInicializadaSchema = z.object({
  entidad: entidadPlataformaSchema,
  sembrada: z.literal(true),
  administradores: z.array(administradorInvitadoSchema),
})
export type EntidadInicializada = z.infer<typeof entidadInicializadaSchema>

const soloDatos = ({ username, nombres, apellidos, email, cedula }: PrimerAdministrador) => ({ username, nombres, apellidos, email, cedula })

/** Siembra los catálogos iniciales e invita a los dos administradores. Repetible con los mismos datos. */
export async function inicializarEntidad(id: number, administradores: PrimerAdministrador[]) {
  const { data } = await apiClient.post<unknown>(
    `${PLATAFORMA_ENTIDADES_ENDPOINT}/${id}/inicializacion`,
    { administradores: administradores.map(soloDatos) },
  )
  return entidadInicializadaSchema.parse(data)
}

const conteoAdministradoresSchema = z.object({ vigentes: z.number().int().nonnegative(), requeridos: z.number().int().positive() })
const administradoresEntidadSchema = conteoAdministradoresSchema.extend({
  sinIngresar: z.array(z.object({
    idUsuario: z.number().int().positive(),
    username: z.string(),
    email: z.string(),
    invitacionVigente: z.boolean(),
  })),
})
const administradorAgregadoSchema = conteoAdministradoresSchema.extend({ administrador: administradorInvitadoSchema })

export async function obtenerAdministradoresEntidad(id: number, signal?: AbortSignal) {
  const { data } = await apiClient.get<unknown>(`${PLATAFORMA_ENTIDADES_ENDPOINT}/${id}/administradores`, { signal })
  return administradoresEntidadSchema.parse(data)
}

export async function agregarAdministradorEntidad(id: number, datos: PrimerAdministrador) {
  const { data } = await apiClient.post<unknown>(`${PLATAFORMA_ENTIDADES_ENDPOINT}/${id}/administradores`, soloDatos(datos))
  return administradorAgregadoSchema.parse(data)
}

/** Para quien tiene el rol y aún no ingresa: falló o venció su invitación */
export async function reenviarInvitacionAdministrador(id: number, idUsuario: number) {
  const { data } = await apiClient.post<unknown>(`${PLATAFORMA_ENTIDADES_ENDPOINT}/${id}/administradores/${idUsuario}/invitacion`)
  return administradorAgregadoSchema.parse(data)
}
