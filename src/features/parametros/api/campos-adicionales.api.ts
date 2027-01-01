import { z } from 'zod'

import { ROLES_USUARIO } from '@/features/usuarios/api/usuarios.contract'
import { apiClient } from '@/shared/api'

export const ambitosCampo = ['PRODUCTO', 'CLIENTE', 'EMPRESA', 'GARANTIA', 'OFICINA', 'CANAL'] as const
export const tiposCampo = ['TEXTO', 'ENTERO', 'DECIMAL', 'FECHA', 'BOOLEANO'] as const
const definirCampo = z.strictObject({
  ambito: z.enum(ambitosCampo),
  clave: z.string().regex(/^[a-z0-9_]{1,48}$/),
  etiqueta: z.string().min(1).max(100),
  tipo: z.enum(tiposCampo),
  obligatorio: z.boolean(),
  esPersonal: z.boolean(),
  finalidad: z.string().min(1).max(300).nullable(),
  longitudMaxima: z.number().int().min(1).max(1000).nullable(),
  minimo: z.string().regex(/^-?(?:0|[1-9]\d{0,13})(?:\.\d{1,4})?$/).nullable(),
  maximo: z.string().regex(/^-?(?:0|[1-9]\d{0,13})(?:\.\d{1,4})?$/).nullable(),
  roles: z.array(z.object({ rol: z.enum(ROLES_USUARIO), puedeEditar: z.boolean() })).min(1),
}).refine(campo => campo.esPersonal === Boolean(campo.finalidad)
  && (!campo.obligatorio || campo.roles.some(rol => rol.puedeEditar)))

export function leerDefinicionCampo(formulario: FormData) {
  const texto = (clave: string) => String(formulario.get(clave) ?? '').trim()
  const tipo = texto('tipo')
  const esPersonal = formulario.has('esPersonal')
  const numerico = tipo === 'ENTERO' || tipo === 'DECIMAL'
  const longitud = texto('longitudMaxima')
  const roles = ROLES_USUARIO.flatMap(rol => {
    const acceso = texto(rol)
    return acceso === 'leer' || acceso === 'editar' ? [{ rol, puedeEditar: acceso === 'editar' }] : []
  })
  return definirCampo.safeParse({
    ambito: texto('ambito'),
    clave: texto('clave'),
    etiqueta: texto('etiqueta'),
    tipo,
    obligatorio: formulario.has('obligatorio'),
    esPersonal,
    finalidad: esPersonal ? texto('finalidad') : null,
    longitudMaxima: tipo === 'TEXTO' && longitud ? Number(longitud) : null,
    minimo: numerico ? texto('minimo') || null : null,
    maximo: numerico ? texto('maximo') || null : null,
    roles,
  })
}

export async function crearDefinicionCampo({ ambito, ...campo }: z.infer<typeof definirCampo>) {
  const { data } = await apiClient.post(`/api/v1/parametros/campos-adicionales/${ambito}`, campo)
  return z.object({ idCampo: z.number().int().positive() }).parse(data)
}
