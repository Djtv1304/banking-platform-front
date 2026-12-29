import { useEffect, useReducer, useRef } from 'react'

import { usePuedeFuncion, useAuthStore, usePermisos } from '@/features/auth'
import { errorRevelacion, pedirDesafioRevelacion, revelarDatos, type CampoRevelable, type Desafio, type RevelacionBody } from '@/features/clientes/api/revelacion'
import { accesoDatosSensibles } from '@/features/clientes/lib/gestion-clientes'
import { OCULTAR_TRAS_MS, REVELACION_INICIAL, revelacionReducer } from '@/features/clientes/lib/revelacion'
import { toApiError } from '@/shared/api'

function falloDeRevelacion(error: unknown) {
  return { tipo: 'fallo' as const, ...errorRevelacion(error), traceId: toApiError(error).traceId }
}

/**
 * E5-05 · Pide el desafío MFA, envía el código y guarda el valor completo SOLO en el estado del
 * componente (sin TanStack Query ni almacenamiento del navegador). Se oculta solo a los 60 s.
 */
export function useRevelacion(idCliente: number, campos: readonly CampoRevelable[]) {
  return useDesafioRevelacion(
    () => pedirDesafioRevelacion(idCliente, campos),
    (prueba) => revelarDatos(idCliente, { campos: [...campos], ...prueba }),
  )
}

export function useDesafioRevelacion<Datos>(
  pedir: () => Promise<Desafio>,
  revelar: (prueba: Omit<RevelacionBody, 'campos'>) => Promise<Datos>,
) {
  const [estado, despachar] = useReducer(revelacionReducer<Datos>, REVELACION_INICIAL)
  const intento = useRef(0)

  useEffect(() => {
    return () => { intento.current += 1 }
  }, [])

  useEffect(() => {
    if (estado.fase !== 'visible') return
    const temporizador = setTimeout(() => despachar({ tipo: 'ocultar' }), OCULTAR_TRAS_MS)
    return () => clearTimeout(temporizador)
  }, [estado.fase])

  async function abrir() {
    const actual = ++intento.current
    despachar({ tipo: 'abrir' })
    try {
      const { idDesafio, comprobante, requiereCodigo } = await pedir()
      if (intento.current !== actual) return
      if (requiereCodigo) {
        if (!idDesafio || !comprobante) throw new Error('No se pudo preparar la verificación.')
        despachar({ tipo: 'desafio', idDesafio, comprobante })
        return
      }
      // Pendiente E5-05: sin MFA el backend solo exige el permiso y audita la revelación.
      despachar({ tipo: 'sinCodigo' })
      const datos = await revelar({})
      if (intento.current === actual) despachar({ tipo: 'revelado', datos })
    } catch (error) {
      if (intento.current === actual) despachar(falloDeRevelacion(error))
    }
  }

  async function enviar() {
    const siguiente = revelacionReducer(estado, { tipo: 'verificar' })
    if (siguiente === estado || !estado.idDesafio || !estado.comprobante) return
    const actual = ++intento.current
    despachar({ tipo: 'verificar' })
    try {
      const datos = await revelar({ idDesafio: estado.idDesafio, comprobante: estado.comprobante, codigo: estado.codigo })
      if (intento.current === actual) despachar({ tipo: 'revelado', datos })
    } catch (error) {
      if (intento.current === actual) despachar(falloDeRevelacion(error))
    }
  }

  return {
    estado,
    abrir: () => void abrir(),
    enviar: () => void enviar(),
    escribirCodigo: (valor: string) => despachar({ tipo: 'codigo', valor }),
    ocultar: () => {
      intento.current += 1
      despachar({ tipo: 'ocultar' })
    },
  }
}

export type ControlRevelacion = ReturnType<typeof useRevelacion>

/** `clientes.verSensible`, con respaldo por rol (ASESOR, SUPERVISOR, ADMIN) */
export function usePuedeVerSensible() {
  const roles = useAuthStore((estado) => estado.user?.roles)
  const permisos = usePermisos()
  return usePuedeFuncion('clientes.verSensible', accesoDatosSensibles(roles ?? [], permisos).verSensible)
}
