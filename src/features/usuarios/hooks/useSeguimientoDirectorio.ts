import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '@/features/auth'
import { enCurso, solicitudesPropias, type Seguimiento } from '@/features/usuarios/api/seguimientoDirectorio'

export function useSeguimientoDirectorio(permitido: boolean, usuario?: number) {
  const actor = useAuthStore(s => s.user)
  const sujeto = actor?.idUsuario ?? ''
  const alcance = JSON.stringify([actor?.idOrganizacion, sujeto, actor?.idAgencia, actor?.autorizacion?.version])
  const activo = permitido && !!sujeto
  const [recientes, guardar] = useState<{ alcance: string; filas: Seguimiento[] }>({ alcance, filas: [] })
  const consulta = useQuery({
    queryKey: ['aprobaciones', 'seguimiento-directorio', alcance],
    queryFn: ({ signal }) => solicitudesPropias(sujeto, signal),
    enabled: activo, retry: false, gcTime: 0,
    refetchInterval: query => {
      const filas = query.state.data ?? []
      const esperando = recientes.alcance === alcance && recientes.filas.some(r => !filas.some(f => f.idSolicitud === r.idSolicitud))
      return esperando || filas.some(s => enCurso(s) && (!usuario || s.idObjetivo === String(usuario))) ? 30000 : false
    },
  })
  const filas = activo && !consulta.isError ? consulta.data ?? [] : []
  const propias = usuario ? filas.filter(s => s.idObjetivo === String(usuario)) : filas
  const recibidas = new Set(propias.map(s => s.idSolicitud))
  const nuevas = activo && recientes.alcance === alcance ? recientes.filas.filter(s => !recibidas.has(s.idSolicitud)) : []
  const solicitudes = [...nuevas, ...propias]
  const registrar = (idSolicitud: number, idObjetivo = String(usuario)) => {
    // La invalidación tras el 202 vuelve a leer la bandeja. Cubrir el intervalo hasta que aparezca allí.
    guardar({ alcance, filas: [{ idSolicitud, idObjetivo, estado: 'Pendiente' }, ...nuevas.filter(s => s.idSolicitud !== idSolicitud)] })
  }
  return {
    solicitudes, registrar, sujeto, alcance,
    ocupado: consulta.isFetching, error: activo ? consulta.error : null,
    bloqueado: !activo || !consulta.isSuccess || (!!usuario && solicitudes.some(enCurso)),
    actualizar: () => void consulta.refetch(),
  }
}

export type SeguimientoDirectorio = ReturnType<typeof useSeguimientoDirectorio>
