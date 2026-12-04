import { useState } from 'react'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { Check, RefreshCw } from 'lucide-react'

import { cn } from '@/shared/lib'
import { Aviso, Button, Cargando, DialogoConfirmacion, InsigniaEstado } from '@/shared/ui'
import { mensajeErrorCierre } from '@/features/caja/api/caja.api'
import type { Cuadre, SolicitudDevolucion } from '@/features/caja/api/caja.contract'
import { Dato, ErrorBloque } from '@/features/caja/components/Bloques'
import { TablaPiezas } from '@/features/caja/components/TablaPiezas'
import { CAJA_KEY, useAutorizarCuadre, useCierresPorJornada, useConfirmarDevolucion } from '@/features/caja/hooks/useCaja'
import { useVentanillasAbiertas } from '@/features/caja/hooks/useVentanillasAbiertas'
import { cierresPorResolver, estadoCuadre, textoDiferencia } from '@/features/caja/lib/cuadre'
import { formatearMonto } from '@/features/caja/lib/formato'

const SIN_CONFIRMAR = 'No pudimos saber si la operación quedó hecha. Actualiza la lista y revisa antes de volver a intentarlo.'

type Accion = { tipo: 'autorizar'; idJornada: number; cuadre: Cuadre } | { tipo: 'recibir'; idJornada: number; solicitud: SolicitudDevolucion }

const montoDevolucion = ({ monto }: SolicitudDevolucion) => (monto == null ? 'el efectivo' : formatearMonto(monto))

/**
 * E7-09 · Lo que el cajero necesita del supervisor para cerrar: que autorice la diferencia del conteo y que
 * confirme que recibió el efectivo. El backend solo lista las devoluciones asignadas a quien consulta.
 */
export function CierresPorConfirmarPage() {
  const cache = useQueryClient()
  const { consulta, jornadas, valores, nombreBoveda, ventanilla } = useVentanillasAbiertas()
  const cierres = useCierresPorJornada(jornadas)
  const autorizar = useAutorizarCuadre()
  const recibir = useConfirmarDevolucion()
  const actualizando = useIsFetching({ queryKey: CAJA_KEY }) > 0
  const [accion, setAccion] = useState<Accion | null>(null)
  const [resultado, setResultado] = useState<{ tono: 'info' | 'error'; texto: string } | null>(null)

  const { diferencias, devoluciones } = cierresPorResolver(cierres.map((cierre) => cierre.data))
  const fallidos = cierres.filter((cierre) => cierre.isError)
  const procesando = autorizar.isPending || recibir.isPending

  const resolver = async (observaciones?: string) => {
    if (!accion) return
    const { idJornada } = accion
    try {
      if (accion.tipo === 'autorizar') {
        await autorizar.mutateAsync({ idJornada, observaciones: observaciones ?? '' })
        setResultado({ tono: 'info', texto: `Diferencia de ${ventanilla(idJornada)} autorizada.` })
      } else {
        const devolucion = await recibir.mutateAsync({ idJornada, solicitud: accion.solicitud })
        const alerta = devolucion.superaLimiteMaximo ? ' La bóveda superó su límite máximo.' : ''
        setResultado({ tono: 'info', texto: `Recibiste ${montoDevolucion(accion.solicitud)} de ${ventanilla(idJornada)}.${alerta}` })
      }
    } catch (error) {
      const que = accion.tipo === 'autorizar' ? 'autorizar diferencias' : 'recibir devoluciones'
      setResultado({ tono: 'error', texto: mensajeErrorCierre(error, que, SIN_CONFIRMAR) })
    }
    setAccion(null)
  }

  const contenido = (() => {
    if (consulta.isPending) return <Cargando texto="Buscando las jornadas abiertas…" />
    if (consulta.isError) {
      return <ErrorBloque error={consulta.error} que="consultar las jornadas de caja" cargando={consulta.isFetching} reintentar={() => void consulta.refetch()} />
    }
    if (jornadas.length === 0) return <Aviso>No hay jornadas de caja abiertas en tu agencia.</Aviso>
    if (cierres.some((cierre) => cierre.isPending)) return <Cargando texto="Cargando los cierres…" />
    return (
      <>
        {fallidos.length > 0 && (
          <Aviso tono="error">
            No pudimos cargar el cierre de {fallidos.length === 1 ? 'una ventanilla' : `${fallidos.length} ventanillas`}.{' '}
            {mensajeErrorCierre(fallidos[0].error, 'consultar los cierres de caja')}
          </Aviso>
        )}
        {diferencias.length + devoluciones.length === 0 && fallidos.length < jornadas.length && <Aviso>No hay cierres por confirmar.</Aviso>}
        <ul className="flex flex-col gap-4">
          {diferencias.map(({ idJornada, cuadre }) => (
            <li key={`cuadre-${idJornada}`} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="text-lg font-semibold text-heading">
                  {ventanilla(idJornada)} · {textoDiferencia(cuadre.diferenciaDinero)}
                </h2>
                <InsigniaEstado tono={estadoCuadre(cuadre.estadoCuadre).tono}>{estadoCuadre(cuadre.estadoCuadre).texto}</InsigniaEstado>
              </div>
              <dl className="flex flex-wrap gap-8">
                <Dato etiqueta="Esperado">{formatearMonto(cuadre.saldoEsperado ?? 0)}</Dato>
                <Dato etiqueta="Contado">{formatearMonto(cuadre.saldoFinalFisico ?? 0)}</Dato>
              </dl>
              {cuadre.observaciones && <p className="text-sm text-muted-foreground">Observación: {cuadre.observaciones}</p>}
              <Button size="sm" disabled={procesando} onClick={() => setAccion({ tipo: 'autorizar', idJornada, cuadre })} className="w-fit">
                <Check />
                Autorizar diferencia
              </Button>
            </li>
          ))}
          {devoluciones.map(({ idJornada, solicitud }) => (
            <li key={solicitud.clave} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-heading">
                    {ventanilla(idJornada)} · {montoDevolucion(solicitud)}
                  </h2>
                  <p className="text-sm text-muted-foreground">Entra a {nombreBoveda(solicitud.datos.idBovedaDestino)}</p>
                </div>
                <InsigniaEstado tono="advertencia">{solicitud.datos.idCuadreCaja == null ? 'Devolución parcial' : 'Devolución'}</InsigniaEstado>
              </div>
              <TablaPiezas titulo="Piezas devueltas" desglose={solicitud.datos.desglose} valores={valores} />
              {solicitud.datos.observacion && <p className="text-sm text-muted-foreground">Observación: {solicitud.datos.observacion}</p>}
              <Button size="sm" disabled={procesando} onClick={() => setAccion({ tipo: 'recibir', idJornada, solicitud })} className="w-fit">
                <Check />
                Confirmar que lo recibí
              </Button>
            </li>
          ))}
        </ul>
      </>
    )
  })()

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[32px] leading-tight font-bold tracking-tight text-heading sm:text-[40px]">Cierres por confirmar</h1>
        <Button
          variant="outline"
          size="sm"
          disabled={actualizando}
          onClick={() => {
            setResultado(null)
            void cache.invalidateQueries({ queryKey: CAJA_KEY })
          }}
        >
          <RefreshCw className={cn(actualizando && 'animate-spin')} />
          Actualizar
        </Button>
      </header>
      {resultado && <Aviso tono={resultado.tono}>{resultado.texto}</Aviso>}
      {contenido}

      <DialogoConfirmacion
        abierto={accion?.tipo === 'autorizar'}
        onAbiertoChange={(abierto) => !abierto && setAccion(null)}
        titulo="Autorizar diferencia"
        descripcion={
          accion?.tipo === 'autorizar'
            ? `${ventanilla(accion.idJornada)}: ${textoDiferencia(accion.cuadre.diferenciaDinero).toLowerCase()}. Después el cajero ya no podrá volver a contar.`
            : ''
        }
        textoConfirmar="Autorizar"
        motivo={{ obligatorio: true, minimo: 5, etiqueta: 'Observación' }}
        onConfirmar={resolver}
        procesando={autorizar.isPending}
      />
      <DialogoConfirmacion
        abierto={accion?.tipo === 'recibir'}
        onAbiertoChange={(abierto) => !abierto && setAccion(null)}
        titulo="Confirmar devolución"
        descripcion={
          accion?.tipo === 'recibir'
            ? `Confirmas que recibiste ${montoDevolucion(accion.solicitud)} de ${ventanilla(accion.idJornada)}. El efectivo sale de la ventanilla y entra a la bóveda.`
            : ''
        }
        textoConfirmar="Confirmar que lo recibí"
        onConfirmar={() => resolver()}
        procesando={recibir.isPending}
      />
    </div>
  )
}
