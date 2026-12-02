import { useState } from 'react'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { Check, RefreshCw, X } from 'lucide-react'

import { cn } from '@/shared/lib'
import { Aviso, Button, Cargando, DialogoConfirmacion, InsigniaEstado } from '@/shared/ui'
import { useDenominaciones } from '@/features/catalogos'
import { etiquetaValor, formatearCantidad } from '@/features/boveda'
import { mensajeErrorCaja } from '@/features/caja/api/caja.api'
import type { CajaFisica, SolicitudDotacion } from '@/features/caja/api/caja.contract'
import {
  CAJA_KEY,
  useBovedasAgencia,
  useCajasFisicas,
  useConfirmarDotacion,
  useJornadasAbiertas,
  useRechazarDotacion,
  useSolicitudesPorJornada,
} from '@/features/caja/hooks/useCaja'
import { pendientesPorConfirmar } from '@/features/caja/lib/dotacion'
import { etiquetaTipoDotacion, formatearFechaHora, formatearMonto, nombreVentanilla } from '@/features/caja/lib/formato'

const SIN_CONFIRMAR = 'No pudimos saber si la operación quedó hecha. Actualiza la lista y revisa antes de volver a intentarlo.'

type Accion = { tipo: 'confirmar' | 'rechazar'; solicitud: SolicitudDotacion }

/**
 * E7-02 paso 2 · El supervisor ve las dotaciones que piden los cajeros de su agencia y confirma la
 * entrega del efectivo o la rechaza con un motivo. Solo puede resolver las que el cajero le asignó: el
 * backend lo valida (la sesión no trae el id interno del usuario para filtrarlas aquí).
 */
export function DotacionesPorConfirmarPage() {
  const cache = useQueryClient()
  const jornadas = useJornadasAbiertas()
  const listaJornadas = jornadas.data?.items ?? []
  const solicitudes = useSolicitudesPorJornada(listaJornadas)
  const cajas = useCajasFisicas(true)
  // El alcance es la agencia del supervisor: todas las jornadas abiertas son de la misma
  const idAgencia = listaJornadas[0]?.idAgencia ?? ''
  const bovedas = useBovedasAgencia(idAgencia, idAgencia !== '')
  const nombreBoveda = (idBoveda: number) => bovedas.data?.find((item) => item.idBoveda === idBoveda)?.codigoBoveda ?? `Bóveda ${idBoveda}`
  const catalogo = useDenominaciones()
  const confirmar = useConfirmarDotacion()
  const rechazar = useRechazarDotacion()
  const actualizando = useIsFetching({ queryKey: CAJA_KEY }) > 0
  const [accion, setAccion] = useState<Accion | null>(null)
  const [resultado, setResultado] = useState<{ tono: 'info' | 'error'; texto: string } | null>(null)

  const pendientes = pendientesPorConfirmar(solicitudes.map((consulta) => consulta.data))
  const fallidas = solicitudes.filter((consulta) => consulta.isError)
  const cargandoSolicitudes = solicitudes.some((consulta) => consulta.isPending)
  const valores = new Map(catalogo.data.map((item) => [item.idDenominacion, item.valor]))
  const ventanilla = (idJornada: number) => {
    const jornada = listaJornadas.find((item) => item.idJornadaCaja === idJornada)
    if (!jornada) return `Jornada ${idJornada}`
    const caja: Pick<CajaFisica, 'idCajaFisica' | 'codigoCaja'> = cajas.data?.find((item) => item.idCajaFisica === jornada.idCajaFisica) ?? {
      idCajaFisica: jornada.idCajaFisica,
      codigoCaja: null,
    }
    return nombreVentanilla(caja)
  }
  const procesando = confirmar.isPending || rechazar.isPending

  const resolver = async (motivo?: string) => {
    if (!accion) return
    const { solicitud } = accion
    try {
      if (accion.tipo === 'confirmar') {
        const dotacion = await confirmar.mutateAsync(solicitud.idSolicitud)
        const alerta = dotacion.bovedaBajoMinimo ? ' La bóveda quedó bajo su mínimo.' : ''
        setResultado({ tono: 'info', texto: `Entrega confirmada: ${formatearMonto(solicitud.monto)} a ${ventanilla(solicitud.idJornada)}.${alerta}` })
      } else {
        await rechazar.mutateAsync({ idSolicitud: solicitud.idSolicitud, motivo: motivo ?? '' })
        setResultado({ tono: 'info', texto: `Solicitud de ${ventanilla(solicitud.idJornada)} rechazada.` })
      }
    } catch (error) {
      const que = accion.tipo === 'confirmar' ? 'confirmar dotaciones' : 'rechazar dotaciones'
      setResultado({ tono: 'error', texto: mensajeErrorCaja(error, que, SIN_CONFIRMAR) })
    }
    setAccion(null)
  }

  const contenido = (() => {
    if (jornadas.isPending) return <Cargando texto="Buscando las jornadas abiertas…" />
    if (jornadas.isError) {
      return (
        <Aviso tono="error">
          {mensajeErrorCaja(jornadas.error, 'consultar las jornadas de caja')}
          <Button variant="outline" size="sm" disabled={jornadas.isFetching} onClick={() => void jornadas.refetch()} className="w-fit">
            <RefreshCw className={cn(jornadas.isFetching && 'animate-spin')} />
            Reintentar
          </Button>
        </Aviso>
      )
    }
    if (listaJornadas.length === 0) return <Aviso>No hay jornadas de caja abiertas en tu agencia.</Aviso>
    if (cargandoSolicitudes) return <Cargando texto="Cargando las solicitudes…" />
    return (
      <>
        {fallidas.length > 0 && (
          <Aviso tono="error">
            No pudimos cargar las solicitudes de {fallidas.length === 1 ? 'una ventanilla' : `${fallidas.length} ventanillas`}.{' '}
            {mensajeErrorCaja(fallidas[0].error, 'consultar las solicitudes de dotación')}
          </Aviso>
        )}
        {pendientes.length === 0 ? (
          fallidas.length < listaJornadas.length && <Aviso>No hay dotaciones por confirmar.</Aviso>
        ) : (
          <ul className="flex flex-col gap-4">
            {pendientes.map((solicitud) => (
              <li key={solicitud.idSolicitud} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-heading">
                      {ventanilla(solicitud.idJornada)} · {formatearMonto(solicitud.monto)}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {formatearFechaHora(solicitud.fechaSolicitud)} · Sale de {nombreBoveda(solicitud.idBoveda)}
                    </p>
                  </div>
                  <InsigniaEstado tono="advertencia">{`Dotación ${etiquetaTipoDotacion(solicitud.tipoDotacion).toLowerCase()}`}</InsigniaEstado>
                </div>
                <table className="w-full max-w-md text-left text-sm">
                  <caption className="sr-only">Piezas solicitadas</caption>
                  <thead className="text-muted-foreground">
                    <tr>
                      <th scope="col" className="py-1.5 pr-4 font-medium">Denominación</th>
                      <th scope="col" className="py-1.5 pr-4 text-right font-medium">Piezas</th>
                      <th scope="col" className="py-1.5 text-right font-medium">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {solicitud.desglose.map((pieza) => {
                      const valor = valores.get(pieza.idDenominacion)
                      return (
                        <tr key={pieza.idDenominacion} className="border-t border-border">
                          <td className="py-1.5 pr-4">{valor !== undefined ? etiquetaValor(valor) : `Denominación ${pieza.idDenominacion}`}</td>
                          <td className="py-1.5 pr-4 text-right tabular-nums">{formatearCantidad(pieza.cantidad)}</td>
                          <td className="py-1.5 text-right tabular-nums">{valor !== undefined ? formatearMonto((Math.round(valor * 100) * pieza.cantidad) / 100) : '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                {solicitud.observacion && <p className="text-sm text-muted-foreground">Observación: {solicitud.observacion}</p>}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={procesando} onClick={() => setAccion({ tipo: 'confirmar', solicitud })}>
                    <Check />
                    Confirmar entrega
                  </Button>
                  <Button variant="outline" size="sm" disabled={procesando} onClick={() => setAccion({ tipo: 'rechazar', solicitud })}>
                    <X />
                    Rechazar
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </>
    )
  })()

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] leading-tight font-bold tracking-tight text-heading sm:text-[40px]">Dotaciones por confirmar</h1>
          <p className="mt-2 max-w-2xl text-base text-muted-foreground">
            Efectivo que piden los cajeros de tu agencia. Confírmalo cuando lo entregues en la ventanilla.
          </p>
        </div>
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
        abierto={accion?.tipo === 'confirmar'}
        onAbiertoChange={(abierto) => !abierto && setAccion(null)}
        titulo="Confirmar entrega"
        descripcion={
          accion
            ? `Confirmas que entregaste ${formatearMonto(accion.solicitud.monto)} a ${ventanilla(accion.solicitud.idJornada)}. El efectivo sale de la bóveda y entra a la ventanilla.`
            : ''
        }
        textoConfirmar="Confirmar entrega"
        onConfirmar={() => resolver()}
        procesando={confirmar.isPending}
      />
      <DialogoConfirmacion
        abierto={accion?.tipo === 'rechazar'}
        onAbiertoChange={(abierto) => !abierto && setAccion(null)}
        titulo="Rechazar dotación"
        descripcion={accion ? `El cajero de ${ventanilla(accion.solicitud.idJornada)} verá el motivo y podrá pedir otra.` : ''}
        textoConfirmar="Rechazar"
        destructiva
        motivo={{ obligatorio: true, minimo: 5 }}
        onConfirmar={(motivo) => resolver(motivo)}
        procesando={rechazar.isPending}
      />
    </div>
  )
}
