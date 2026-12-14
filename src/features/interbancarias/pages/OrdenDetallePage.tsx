import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft } from 'lucide-react'

import { Aviso, Button, Cargando, DialogoConfirmacion, ErrorApi, Input, LineaDeTiempo, SelectorCatalogo } from '@/shared/ui'
import { resultadoOrdenSchema, type OrdenDetalle } from '@/features/interbancarias/api/interbancarias.contract'
import { useAgenciaOperativa, useCancelarOrden, useInstituciones, useMotivosRechazo, useOrden, useRegistrarResultado } from '@/features/interbancarias/hooks/useInterbancarias'
import { useAccesoInterbancario } from '@/features/interbancarias/lib/acceso'
import { aria } from '@/features/interbancarias/lib/formulario'
import { esIncierta, hayClavePendiente } from '@/features/interbancarias/lib/idempotencia'
import { etiquetaEstado, formatearFechaUtc, formatearMonto, ordenEnCurso } from '@/features/interbancarias/lib/presentacion'
import { AvisoAceptada, BotonActualizar, Campo, Datos, EnlaceSolicitud, ErrorOperacion, Estado, TARJETA } from '@/features/interbancarias/components/Comunes'
import { DescargarLote } from '@/features/interbancarias/components/Lotes'

const conZona = (valor: string) => (/[zZ]|[+-]\d{2}:?\d{2}$/.test(valor) ? valor : `${valor}Z`)

const EVENTOS: Record<string, string> = {
  TIB_ORDEN_ESTADO: 'Cambio de estado',
  TIB_RESULTADO_REACTIVADO: 'Resultado reactivado',
}

function eventos(orden: OrdenDetalle) {
  return orden.historial.map((e, i) => ({
    clave: `${i}-${e.evento}-${e.fechaUtc}`,
    etiqueta:
      e.estadoAnterior || e.estadoNuevo
        ? `${EVENTOS[e.evento] ?? e.evento}: ${etiquetaEstado(e.estadoAnterior)} → ${etiquetaEstado(e.estadoNuevo)}`
        : (EVENTOS[e.evento] ?? e.evento),
    fecha: conZona(e.fechaUtc),
    responsable: 'Registro del servidor',
    comentario: e.codigoMotivo ? `Motivo: ${e.codigoMotivo}` : null,
  }))
}

/** E7-14 · Detalle, historial, cancelación y resultado de una orden enviada */
export function OrdenDetallePage() {
  const { idOrden: parametro } = useParams()
  const idOrden = /^\d{1,18}$/.test(parametro ?? '') && Number(parametro) > 0 ? Number(parametro) : null
  const { agencia, cargando } = useAgenciaOperativa()
  const acceso = useAccesoInterbancario()
  const consulta = useOrden(agencia, idOrden)
  const instituciones = useInstituciones(agencia)
  // Tras enviar, la orden se relee y su resultado pasa a Pendiente: la sección se conserva para mostrar el acuse
  const [resultadoEnviado, setResultadoEnviado] = useState(false)

  const volver = (
    <Button asChild variant="ghost" className="w-fit">
      <Link to="/interbancarias/enviadas"><ArrowLeft aria-hidden />Volver a enviadas</Link>
    </Button>
  )

  if (idOrden === null) return <div className="mx-auto grid max-w-5xl gap-4">{volver}<Aviso tono="error">El identificador de la orden no es válido.</Aviso></div>
  if (!cargando && !agencia) return <div className="mx-auto grid max-w-5xl gap-4">{volver}<Aviso tono="error">Selecciona una agencia asignada para consultar las transferencias interbancarias.</Aviso></div>
  if (consulta.isPending) return <div className="mx-auto grid max-w-5xl gap-4">{volver}<Cargando texto="Consultando la orden…" /></div>
  if (consulta.isError) return <div className="mx-auto grid max-w-5xl gap-4">{volver}<ErrorApi error={consulta.error} reintentar={() => void consulta.refetch()} /></div>

  const orden = consulta.data
  const institucion = instituciones.data?.find((i) => i.idInstitucion === orden.idInstitucion)
  const enCurso = ordenEnCurso(orden)
  const enRevision = orden.estadoResultado === 'Revision'
  // El backend solo reactiva un resultado en Revision con la misma Idempotency-Key y los mismos datos (resultados.solicitar)
  const puedeReactivar = enRevision && !!agencia && hayClavePendiente(agencia, `resultado:${orden.idOrden}`)
  const primerResultado = orden.estado === 'Enviada' && !orden.estadoResultado

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      {volver}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] leading-tight font-bold tracking-tight text-heading sm:text-[40px]">Orden #{orden.idOrden}</h1>
          <p className="mt-2 text-base text-muted-foreground">Agencia {orden.idAgencia}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Estado valor={orden.estado} />
          <BotonActualizar onClick={() => void consulta.refetch()} ocupado={consulta.isFetching} />
        </div>
      </header>

      <section aria-label="Datos de la orden" className={TARJETA}>
        <Datos
          datos={[
            ['Monto', <span className="text-xl tabular-nums">{formatearMonto(orden.principal)}</span>],
            ['Institución de destino', institucion ? `${institucion.codigo} · ${institucion.nombre}` : `ID ${orden.idInstitucion}`],
            ['Fecha de registro', formatearFechaUtc(orden.fechaUtc)],
            ['Transacción', `#${orden.idTransaccion}`],
            ['Aprobación', <EnlaceSolicitud idSolicitud={orden.idSolicitud} />],
            ['Lote', orden.idLote ? `#${orden.idLote}` : 'Sin lote'],
          ]}
        />
        {orden.idLote && acceso.operarLote && <DescargarLote idLote={orden.idLote} />}
      </section>

      <section aria-label="Seguimiento" className={TARJETA}>
        <h2 className="text-lg font-semibold text-heading">Seguimiento</h2>
        <Datos
          datos={[
            ['Resultado', <Estado valor={orden.estadoResultado} />],
            ['Cancelación', <Estado valor={orden.estadoCancelacion} />],
            ['Reintegro', <Estado valor={orden.estadoReintegro} />],
            ['Recuperación', <Estado valor={orden.estadoRecuperacion} />],
          ]}
        />
        {enCurso && <Aviso>Hay un proceso en curso. El estado se actualiza solo durante unos minutos; luego usa «Actualizar».</Aviso>}
        {enRevision && (
          <Aviso tono="error">
            {puedeReactivar
              ? 'El resultado quedó en revisión tras agotar los reintentos. Repite exactamente el mismo resultado para reactivarlo; no se registra otro.'
              : `El resultado quedó en revisión tras agotar los reintentos. Solo puede reactivarse con la clave original, que no está en esta sesión. No registres otro resultado: escala la orden #${orden.idOrden} a soporte.`}
          </Aviso>
        )}
      </section>

      {acceso.crearOrden && orden.estado === 'Creada' && <CancelarOrden idOrden={orden.idOrden} />}
      {acceso.operarLote && (primerResultado || puedeReactivar || resultadoEnviado) && agencia && (
        <ResultadoOrden agencia={agencia} idOrden={orden.idOrden} reactivar={enRevision} onEnviado={() => setResultadoEnviado(true)} />
      )}

      <section aria-label="Historial" className={TARJETA}>
        <h2 className="text-lg font-semibold text-heading">Historial</h2>
        {orden.historial.length ? <LineaDeTiempo eventos={eventos(orden)} etiqueta="Historial de la orden" /> : <p className="text-muted-foreground">Sin eventos registrados.</p>}
      </section>
    </div>
  )
}

function CancelarOrden({ idOrden }: { idOrden: number }) {
  const [abierto, setAbierto] = useState(false)
  const cancelar = useCancelarOrden()
  return (
    <section aria-label="Cancelación" className={TARJETA}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-heading">Cancelar orden</h2>
          <p className="text-sm text-muted-foreground">Solo quien la creó puede cancelarla mientras está en estado Creada.</p>
        </div>
        <Button variant="destructive" onClick={() => setAbierto(true)} disabled={cancelar.isPending || cancelar.isSuccess}>
          Cancelar orden
        </Button>
      </div>
      {cancelar.isSuccess && <AvisoAceptada>La cancelación se registró (trabajo #{cancelar.data.idTrabajo}). La orden figura cancelada cuando el servidor la procese y reintegre el débito.</AvisoAceptada>}
      <ErrorOperacion error={cancelar.error} />
      <DialogoConfirmacion
        abierto={abierto}
        onAbiertoChange={setAbierto}
        titulo={`¿Cancelar la orden #${idOrden}?`}
        descripcion="El servidor encola la cancelación y el reintegro. Repetirla no crea otra cancelación."
        textoConfirmar="Cancelar orden"
        destructiva
        procesando={cancelar.isPending}
        onConfirmar={() => cancelar.mutate(idOrden, { onSettled: () => setAbierto(false) })}
      />
    </section>
  )
}

function ResultadoOrden({ agencia, idOrden, reactivar, onEnviado }: { agencia: string; idOrden: number; reactivar: boolean; onEnviado: () => void }) {
  const [resultado, setResultado] = useState<'Confirmada' | 'Rechazada'>('Confirmada')
  const [referencia, setReferencia] = useState('')
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState<string>()
  const motivos = useMotivosRechazo(agencia, resultado === 'Rechazada')
  const registrar = useRegistrarResultado(agencia, idOrden)
  const aceptado = registrar.data
  const incierta = registrar.isError && esIncierta(registrar.error)

  const enviar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    if (registrar.isPending) return
    const body = resultadoOrdenSchema.safeParse(resultado === 'Confirmada' ? { resultado, referencia: referencia.trim() } : { resultado, motivo })
    if (!body.success) {
      setError(resultado === 'Confirmada' ? 'Escribe la referencia de la red (letras, dígitos y _ . : / -).' : 'Selecciona el motivo del rechazo.')
      return
    }
    setError(undefined)
    // Antes de enviar: la relectura de la orden no debe desmontar la sección ni perder el acuse
    onEnviado()
    registrar.mutate(body.data)
  }

  return (
    <section aria-label="Resultado de la red" className={TARJETA}>
      <h2 className="text-lg font-semibold text-heading">{reactivar ? 'Reactivar resultado en revisión' : 'Registrar resultado de la red'}</h2>
      {aceptado ? (
        <AvisoAceptada>
          {aceptado.estado === 'Hecho'
            ? 'El servidor ya registró este resultado. Revisa el estado de la orden.'
            : 'El resultado se procesará en el servidor. La orden cambia de estado cuando se aplique; si fue rechazada, el reintegro se sigue en esta página.'}
        </AvisoAceptada>
      ) : (
        <form className="grid gap-4" onSubmit={enviar} noValidate>
          <fieldset className="flex flex-wrap gap-4" disabled={incierta || registrar.isPending}>
            <legend className="sr-only">Resultado</legend>
            {(['Confirmada', 'Rechazada'] as const).map((opcion) => (
              <label key={opcion} className="flex items-center gap-2 text-sm font-medium">
                <input type="radio" name="tib-resultado" value={opcion} checked={resultado === opcion} onChange={() => { setResultado(opcion); setError(undefined) }} className="size-4 accent-primary" />
                {opcion === 'Confirmada' ? 'Confirmada por la red' : 'Rechazada por la red'}
              </label>
            ))}
          </fieldset>
          {resultado === 'Confirmada' ? (
            <Campo id="tib-referencia" etiqueta="Referencia de confirmación" error={error}>
              <Input {...aria('tib-referencia', error)} autoComplete="off" maxLength={80} value={referencia} disabled={incierta} onChange={(e) => { setReferencia(e.target.value); setError(undefined) }} />
            </Campo>
          ) : (
            <div className="grid gap-1.5">
              <SelectorCatalogo
                etiqueta="Motivo del rechazo"
                id="tib-motivo-rechazo"
                consulta={motivos}
                opcion={(m) => ({ valor: m.codigo, etiqueta: `${m.codigo} · ${m.descripcion}` })}
                valor={motivo}
                onCambiar={(v) => { setMotivo(v); setError(undefined) }}
                disabled={incierta}
                invalido={!!error}
                descripcionError={error ? 'tib-motivo-rechazo-error' : undefined}
              />
              {error && <p id="tib-motivo-rechazo-error" className="text-sm text-destructive">{error}</p>}
            </div>
          )}
          <ErrorOperacion error={registrar.error} />
          <Button type="submit" className="justify-self-end" variant={resultado === 'Rechazada' ? 'destructive' : 'default'} disabled={registrar.isPending}>
            {registrar.isPending ? 'Registrando…' : registrar.isError ? 'Reintentar' : 'Registrar resultado'}
          </Button>
        </form>
      )}
    </section>
  )
}
