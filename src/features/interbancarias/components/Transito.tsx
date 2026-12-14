import { useState, type FormEvent } from 'react'

import { Aviso, Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, Textarea } from '@/shared/ui'
import { useBuscarCuentas } from '@/features/cuenta'
import { devolverTransitoSchema, type RecibidaResumen, type Resolucion } from '@/features/interbancarias/api/interbancarias.contract'
import { useAsignarTransito, useDevolverTransito, useResolucion } from '@/features/interbancarias/hooks/useInterbancarias'
import { aria, erroresPorCampo } from '@/features/interbancarias/lib/formulario'
import { esIncierta } from '@/features/interbancarias/lib/idempotencia'
import { formatearMonto } from '@/features/interbancarias/lib/presentacion'
import { AvisoAceptada, BotonActualizar, Campo, Datos, EnlaceSolicitud, ErrorOperacion, Estado } from '@/features/interbancarias/components/Comunes'

export type AccionTransito = 'asignar' | 'devolver'

/** Sigue la resolución (TIB-RESOLUCION) tras el 202 */
export function SeguimientoResolucion({ agencia, inicial }: { agencia: string; inicial: Resolucion }) {
  const consulta = useResolucion(agencia, inicial.idResolucion)
  const r = consulta.data ?? inicial
  return (
    <div className="grid gap-4">
      {r.estado === 'Aplicada' ? (
        <Aviso>El servidor aplicó la {r.tipo === 'Asignacion' ? 'asignación' : 'devolución'}.</Aviso>
      ) : (
        <AvisoAceptada>La {r.tipo === 'Asignacion' ? 'asignación' : 'devolución'} se aplica cuando otra persona la apruebe y el servidor la procese.</AvisoAceptada>
      )}
      <Datos
        datos={[
          ['Resolución', `#${r.idResolucion}`],
          ['Tipo', <Estado valor={r.tipo} />],
          ['Estado', <Estado valor={r.estado} />],
          ['Aprobación', <EnlaceSolicitud idSolicitud={r.idSolicitud} />],
          ['Decisión', <Estado valor={r.estadoDecision} />],
          ['Procesamiento', <Estado valor={r.estadoTrabajo} />],
          ...(r.codigoError ? [['Error', r.codigoError] as const] : []),
        ]}
      />
      {consulta.isError && <ErrorOperacion error={consulta.error} />}
      <BotonActualizar onClick={() => void consulta.refetch()} ocupado={consulta.isFetching} />
    </div>
  )
}

/** Asignación a una cuenta o devolución al ordenante de una partida en tránsito */
export function TransitoDialog({ agencia, partida, accion, onCerrar }: { agencia: string; partida: RecibidaResumen; accion: AccionTransito; onCerrar: () => void }) {
  const [resolucion, setResolucion] = useState<Resolucion | null>(null)
  const asignar = useAsignarTransito(agencia, partida.idRecibida)
  const devolver = useDevolverTransito(agencia, partida.idRecibida)
  const mutacion = accion === 'asignar' ? asignar : devolver
  const cerrar = () => {
    if (!mutacion.isPending) onCerrar()
  }

  return (
    <Dialog open onOpenChange={(v) => !v && cerrar()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{accion === 'asignar' ? 'Asignar fondos en tránsito' : 'Devolver fondos en tránsito'}</DialogTitle>
          <DialogDescription>
            Partida {partida.numeroLinea} del lote #{partida.idLote} · {formatearMonto(partida.monto)}
          </DialogDescription>
        </DialogHeader>
        {resolucion ? (
          <div className="grid gap-4">
            <SeguimientoResolucion agencia={agencia} inicial={resolucion} />
            <Button type="button" className="justify-self-end" onClick={onCerrar}>Cerrar</Button>
          </div>
        ) : accion === 'asignar' ? (
          <FormularioAsignar mutacion={asignar} onAceptada={setResolucion} />
        ) : (
          <FormularioDevolver mutacion={devolver} onAceptada={setResolucion} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function FormularioAsignar({ mutacion, onAceptada }: { mutacion: ReturnType<typeof useAsignarTransito>; onAceptada: (r: Resolucion) => void }) {
  const [numero, setNumero] = useState('')
  const [buscada, setBuscada] = useState('')
  const [error, setError] = useState<string>()
  const cuentas = useBuscarCuentas({ numeroCuenta: buscada }, buscada !== '')
  const cuenta = cuentas.data?.items.find((c) => c.numeroCuenta === buscada) ?? null
  const incierta = mutacion.isError && esIncierta(mutacion.error)

  const enviar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    if (mutacion.isPending) return
    if (!cuenta) {
      setError('Busca y confirma la cuenta de destino.')
      return
    }
    setError(undefined)
    mutacion.mutate({ idCuentaDestino: cuenta.idCuenta }, { onSuccess: onAceptada })
  }

  return (
    <form className="grid gap-4" onSubmit={enviar} noValidate>
      <Campo id="tib-asignar-cuenta" etiqueta="Cuenta de destino" error={error}>
        <div className="flex flex-wrap gap-2">
          <Input {...aria('tib-asignar-cuenta', error)} className="min-w-0 flex-1" inputMode="numeric" autoComplete="off" maxLength={20} disabled={incierta} value={numero} onChange={(e) => { setNumero(e.target.value.replace(/\D/g, '')); setError(undefined) }} />
          <Button type="button" variant="outline" disabled={!numero || cuentas.isFetching || incierta} onClick={() => setBuscada(numero)}>
            {cuentas.isFetching ? 'Buscando…' : 'Buscar'}
          </Button>
        </div>
      </Campo>
      {buscada && !cuentas.isFetching && (cuenta ? (
        <div className="rounded-xl bg-muted/50 px-4 py-3 text-sm">
          <p className="font-semibold text-heading">{cuenta.nombreTitular ?? 'Titular no disponible'}</p>
          <p className="text-muted-foreground">{cuenta.numeroCuenta} · {cuenta.estado}</p>
        </div>
      ) : cuentas.isError ? <ErrorOperacion error={cuentas.error} /> : <p className="text-sm text-destructive">No se encontró esa cuenta.</p>)}
      <ErrorOperacion error={mutacion.error} />
      <Button type="submit" className="justify-self-end" disabled={mutacion.isPending}>
        {mutacion.isPending ? 'Solicitando…' : mutacion.isError ? 'Reintentar' : 'Solicitar asignación'}
      </Button>
    </form>
  )
}

function FormularioDevolver({ mutacion, onAceptada }: { mutacion: ReturnType<typeof useDevolverTransito>; onAceptada: (r: Resolucion) => void }) {
  const [datos, setDatos] = useState({ motivo: '', referencia: '' })
  const [errores, setErrores] = useState<Record<string, string>>({})
  const incierta = mutacion.isError && esIncierta(mutacion.error)

  const enviar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    if (mutacion.isPending) return
    const body = devolverTransitoSchema.safeParse(datos)
    if (!body.success) {
      setErrores(erroresPorCampo(body.error.issues))
      return
    }
    setErrores({})
    mutacion.mutate(body.data, { onSuccess: onAceptada })
  }

  return (
    <form className="grid gap-4" onSubmit={enviar} noValidate>
      <fieldset className="grid gap-4" disabled={incierta}>
        <Campo id="tib-dev-motivo" etiqueta="Motivo de la devolución" error={errores.motivo}>
          <Textarea {...aria('tib-dev-motivo', errores.motivo)} rows={3} maxLength={250} value={datos.motivo} onChange={(e) => { setDatos((d) => ({ ...d, motivo: e.target.value })); setErrores((x) => ({ ...x, motivo: '' })) }} />
        </Campo>
        <Campo id="tib-dev-referencia" etiqueta="Referencia de la devolución" error={errores.referencia}>
          <Input {...aria('tib-dev-referencia', errores.referencia)} autoComplete="off" maxLength={80} value={datos.referencia} onChange={(e) => { setDatos((d) => ({ ...d, referencia: e.target.value })); setErrores((x) => ({ ...x, referencia: '' })) }} />
        </Campo>
      </fieldset>
      <ErrorOperacion error={mutacion.error} />
      <Button type="submit" variant="destructive" className="justify-self-end" disabled={mutacion.isPending}>
        {mutacion.isPending ? 'Solicitando…' : mutacion.isError ? 'Reintentar' : 'Solicitar devolución'}
      </Button>
    </form>
  )
}
