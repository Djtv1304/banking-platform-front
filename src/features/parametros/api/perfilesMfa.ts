import { z } from 'zod'
import { mfaDisponible } from '@/features/usuarios/api/excepcionMfa'
import { rolUsuarioSchema as rol, type RolUsuario } from '@/features/usuarios/api/usuarios.contract'
import { enviarPolitica, primeraFecha } from '@/features/parametros/api/politicas'
import type { Parametro } from '@/features/parametros/api/parametros.contract'

export const claveRoles = 'SEG_POLITICA_ROLES'
const unicos = z.array(rol).refine(v => new Set(v).size === v.length)
const configuracion = z.strictObject({
  activa: z.boolean(), recuperar_correo: z.boolean(), permiso: z.string().max(128).regex(/^[a-zA-Z0-9_:.-]*$/),
  politica: z.strictObject({
    niveles: z.partialRecord(rol, z.number().int().positive()),
    privilegiados: unicos, incompatibles: z.array(z.tuple([rol, rol])), excepcion_authkit: unicos.optional(),
  }),
})

export function perfilesMfa(valor: unknown) {
  if (typeof valor !== 'string' || valor.length > 500) return
  try {
    const config = configuracion.parse(JSON.parse(valor))
    const { niveles, privilegiados, excepcion_authkit = [] } = config.politica
    const perfiles = rol.options.filter(r => niveles[r] !== undefined)
    if (rol.options.some(r => r !== 'CUMPLIMIENTO' && niveles[r] === undefined)) return
    if (privilegiados.some(r => !niveles[r])) return
    const pares = config.politica.incompatibles
    if (pares.some(([a, b]) => a === b || !niveles[a] || !niveles[b]) ||
      new Set(pares.map(par => [...par].sort((a, b) => a.localeCompare(b, 'en')).join(':'))).size !== pares.length) return
    const elegibles = perfiles.filter(r => r !== 'ADMIN' && !privilegiados.includes(r))
    if (!perfiles.length || excepcion_authkit.some(r => !elegibles.some(e => e === r))) return
    return { config, perfiles, elegibles, seleccion: excepcion_authkit }
  } catch { return }
}

export function proponerPerfiles(actual: string, seleccion: RolUsuario[]) {
  const base = perfilesMfa(actual)
  if (!base || !unicos.safeParse(seleccion).success || seleccion.some(r => !base.elegibles.some(e => e === r))) return
  const previa = base.config.politica.excepcion_authkit
  if (previa && previa.length === seleccion.length && seleccion.every(r => previa.includes(r))) return
  const valor = JSON.stringify({ ...base.config, politica: { ...base.config.politica, excepcion_authkit: seleccion } })
  return valor.length <= 500 ? valor : undefined
}

export function politicaGlobal(p: Parametro) {
  return p.clave === claveRoles && p.estado === 'A' && p.agenciaConsultada === null &&
    p.valorActual?.estado === 'A' && p.valorActual.idAgencia === null && !p.proximoValor &&
    !p.valoresProgramados.some(v => v.estado === 'A') ? p.valorActual : undefined
}

export async function solicitarPerfiles(p: Parametro, seleccion: RolUsuario[], fecha: string) {
  const vigente = politicaGlobal(p)
  const valor = vigente && proponerPerfiles(vigente.valor, seleccion)
  if (!mfaDisponible || !valor || !p.puedeEditar || !p.esSensible || !z.iso.date().safeParse(fecha).success || fecha < primeraFecha(p)) throw new Error()
  return enviarPolitica(claveRoles, { valor, vigenciaDesde: fecha })
}
