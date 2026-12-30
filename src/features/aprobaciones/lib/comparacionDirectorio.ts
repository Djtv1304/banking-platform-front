import { z } from 'zod'
import type { DetalleSolicitud } from '@/features/aprobaciones/api/aprobaciones.contract'

const texto = z.string().trim().min(1)
const instante = z.iso.datetime({ offset: true }).nullable()
const campos = {
  roles: z.array(texto), estado: texto, agencia: texto.nullable(),
  desde: instante, hasta: instante, soporte: z.boolean(),
}
const acceso = z.object(campos)
const alta = acceso.extend({
  existe: z.literal(true), estado: z.literal('Invitado'), agencia: texto,
  agencias: z.array(texto), roles: campos.roles.length(1),
})
const baja = acceso.extend({
  estado: z.literal('Inactivo'), roles: campos.roles.length(0), hasta: z.null(),
  finInmediato: z.literal(true), revocarAgencias: z.literal(true),
})
const etiquetas = {
  roles: 'Roles', estado: 'Estado administrativo', agencia: 'Agencia principal',
  desde: 'Vigente desde', hasta: 'Vigente hasta', soporte: 'Soporte temporal',
  agencias: 'Agencias asignadas',
}
type Campo = keyof typeof etiquetas
type Foto = Record<string, unknown>
export const ausente = 'Información histórica no disponible'

function completa(antes: Foto, despues: Foto) {
  if (despues.accion === 'Alta') return antes.existe === false && alta.safeParse(despues).success
  if (!acceso.safeParse(antes).success) return false
  if (despues.accion === 'Baja') return baja.safeParse(despues).success
  return despues.accion === 'Cambio' && acceso.safeParse(despues).success
}

function lista(valor: unknown, vacia: string) {
  const datos = z.array(texto).safeParse(valor)
  return datos.success ? [...new Set(datos.data)].sort((a, b) => a.localeCompare(b, 'es')).join(', ') || vacia : ausente
}

function valor(foto: Foto, campo: Campo, fin: boolean) {
  const dato = foto[campo]
  switch (campo) {
    case 'roles': return lista(dato, 'Sin roles')
    case 'agencias': return lista(dato, 'Sin agencias')
    case 'agencia': return dato === null ? 'Sin agencia principal' : texto.safeParse(dato).data ?? ausente
    case 'estado': return texto.safeParse(dato).data ?? ausente
    case 'soporte': return typeof dato === 'boolean' ? (dato ? 'Sí' : 'No') : ausente
    case 'desde':
    case 'hasta': {
      if (fin && campo === 'hasta') return 'Al ejecutar la baja'
      const fecha = instante.safeParse(dato)
      if (!fecha.success) return ausente
      return fecha.data === null ? 'Sin fecha límite' : new Date(fecha.data).toISOString()
    }
  }
}

export function compararDirectorio({ antes, despues }: Pick<DetalleSolicitud, 'antes' | 'despues'>) {
  const nueva = despues.accion === 'Alta' && antes.existe === false
  const esBaja = despues.accion === 'Baja'
  const filas = (Object.keys(etiquetas) as Campo[])
    .filter(campo => campo !== 'agencias' || despues.accion === 'Alta' || esBaja)
    .map(campo => ({
      campo, etiqueta: etiquetas[campo],
      anterior: nueva ? 'Cuenta nueva' : valor(antes, campo, false),
      propuesta: esBaja && campo === 'agencias' && despues.revocarAgencias === true
        ? 'Se revocan todas las agencias'
        : valor(despues, campo, esBaja && despues.finInmediato === true),
    }))
  return { filas, completa: completa(antes, despues), esBaja, nueva }
}
