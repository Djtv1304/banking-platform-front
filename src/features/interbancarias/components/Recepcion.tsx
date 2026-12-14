import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'

import { Aviso, Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, MontoInput } from '@/shared/ui'
import { COLUMNAS_CSV, recibidaIndividualSchema, type LoteRecibido } from '@/features/interbancarias/api/interbancarias.contract'
import { useLoteRecibido, useRecibirArchivo, useRecibirIndividual } from '@/features/interbancarias/hooks/useInterbancarias'
import { aria, erroresPorCampo } from '@/features/interbancarias/lib/formulario'
import { esIncierta } from '@/features/interbancarias/lib/idempotencia'
import { formatearMonto, montoParaApi, revisarCsv, type RevisionCsv } from '@/features/interbancarias/lib/presentacion'
import { AvisoAceptada, BotonActualizar, Campo, Datos, EnlaceSolicitud, ErrorOperacion, Estado } from '@/features/interbancarias/components/Comunes'

/** Resumen de un lote recibido con su seguimiento (TIB-LOTE) */
export function ResumenLoteRecibido({ agencia, inicial }: { agencia: string; inicial: LoteRecibido }) {
  const consulta = useLoteRecibido(agencia, inicial.idLote)
  const lote = consulta.data ?? inicial
  return (
    <div className="grid gap-4">
      <Datos
        datos={[
          ['Lote', `#${lote.idLote}`],
          ['Estado', <Estado valor={lote.estado} />],
          ['Registros', lote.cantidad],
          ['Total', <span className="tabular-nums">{formatearMonto(lote.montoTotal)}</span>],
          ['Aprobación', <EnlaceSolicitud idSolicitud={lote.idSolicitud} />],
          ['Decisión', <Estado valor={lote.estadoAprobacion} />],
          ['Procesamiento', <Estado valor={lote.estadoRecuperacion} />],
          ['Formato', lote.versionFormato],
        ]}
      />
      {consulta.isError && <ErrorOperacion error={consulta.error} />}
      <div className="flex flex-wrap gap-2">
        <BotonActualizar onClick={() => void consulta.refetch()} ocupado={consulta.isFetching} />
        <Button asChild variant="outline">
          <Link to={`/interbancarias/recibidas/lotes/${lote.idLote}`}>Ver partidas</Link>
        </Button>
      </div>
    </div>
  )
}

const VACIO = { cuentaDestino: '', monto: '', ordenante: '', referencia: '' }

export function RecepcionIndividualDialog({ agencia, abierto, onAbiertoChange }: { agencia: string; abierto: boolean; onAbiertoChange: (v: boolean) => void }) {
  const [datos, setDatos] = useState(VACIO)
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [lote, setLote] = useState<LoteRecibido | null>(null)
  const recibir = useRecibirIndividual(agencia)
  const incierta = recibir.isError && esIncierta(recibir.error)

  const cambiar = (campo: keyof typeof VACIO) => (valor: string) => {
    setDatos((d) => ({ ...d, [campo]: valor }))
    setErrores((e) => ({ ...e, [campo]: '' }))
  }

  const cerrar = (siguiente: boolean) => {
    if (recibir.isPending) return
    onAbiertoChange(siguiente)
    if (!siguiente) {
      setDatos(VACIO)
      setErrores({})
      setLote(null)
      recibir.reset()
    }
  }

  const enviar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    if (recibir.isPending) return
    const monto = montoParaApi(datos.monto)
    const body = recibidaIndividualSchema.safeParse({ ...datos, cuentaDestino: datos.cuentaDestino.trim(), monto: monto ?? '' })
    if (!body.success) {
      const porCampo = erroresPorCampo(body.error.issues)
      if (monto === null) porCampo.monto = 'Escribe un monto mayor que cero con hasta dos decimales.'
      setErrores(porCampo)
      return
    }
    recibir.mutate(body.data, { onSuccess: setLote })
  }

  return (
    <Dialog open={abierto} onOpenChange={cerrar}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{lote ? 'Recepción presentada' : 'Recepción individual'}</DialogTitle>
          <DialogDescription>Registra una transferencia recibida de otra institución. Otra persona aprueba su aplicación.</DialogDescription>
        </DialogHeader>
        {lote ? (
          <div className="grid gap-4">
            <AvisoAceptada>Los fondos se acreditan cuando se apruebe el lote y el servidor lo aplique. Si la cuenta no puede recibirlos, quedan en tránsito.</AvisoAceptada>
            <ResumenLoteRecibido agencia={agencia} inicial={lote} />
            <Button type="button" className="justify-self-end" onClick={() => cerrar(false)}>Cerrar</Button>
          </div>
        ) : (
          <form className="grid gap-4" onSubmit={enviar} noValidate>
            <fieldset className="grid gap-4" disabled={incierta}>
              <Campo id="tib-rec-cuenta" etiqueta="Cuenta de destino" error={errores.cuentaDestino} ayuda="Número de cuenta de la cooperativa (5 a 20 dígitos).">
                <Input {...aria('tib-rec-cuenta', errores.cuentaDestino)} inputMode="numeric" autoComplete="off" maxLength={20} value={datos.cuentaDestino} onChange={(e) => cambiar('cuentaDestino')(e.target.value.replace(/\D/g, ''))} />
              </Campo>
              <Campo id="tib-rec-monto" etiqueta="Monto" error={errores.monto}>
                <MontoInput {...aria('tib-rec-monto', errores.monto)} value={datos.monto} onChange={cambiar('monto')} />
              </Campo>
              <Campo id="tib-rec-ordenante" etiqueta="Ordenante" error={errores.ordenante}>
                <Input {...aria('tib-rec-ordenante', errores.ordenante)} autoComplete="off" maxLength={150} value={datos.ordenante} onChange={(e) => cambiar('ordenante')(e.target.value)} />
              </Campo>
              <Campo id="tib-rec-referencia" etiqueta="Referencia de la red" error={errores.referencia}>
                <Input {...aria('tib-rec-referencia', errores.referencia)} autoComplete="off" maxLength={80} value={datos.referencia} onChange={(e) => cambiar('referencia')(e.target.value)} />
              </Campo>
            </fieldset>
            <ErrorOperacion error={recibir.error} />
            {incierta && <Aviso tono="error">No sabemos si la recepción quedó registrada. Reintenta (misma clave, sin duplicar) antes de cambiar los datos.</Aviso>}
            <Button type="submit" className="justify-self-end" disabled={recibir.isPending}>
              {recibir.isPending ? 'Presentando…' : recibir.isError ? 'Reintentar' : 'Presentar recepción'}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function CargaCsvDialog({ agencia, abierto, onAbiertoChange }: { agencia: string; abierto: boolean; onAbiertoChange: (v: boolean) => void }) {
  const [archivo, setArchivo] = useState<File | null>(null)
  const [revision, setRevision] = useState<RevisionCsv | null>(null)
  const [lote, setLote] = useState<LoteRecibido | null>(null)
  const recibir = useRecibirArchivo(agencia)
  const incierta = recibir.isError && esIncierta(recibir.error)

  const cerrar = (siguiente: boolean) => {
    if (recibir.isPending) return
    onAbiertoChange(siguiente)
    if (!siguiente) {
      setArchivo(null)
      setRevision(null)
      setLote(null)
      recibir.reset()
    }
  }

  const elegir = async (seleccionado: File | undefined) => {
    recibir.reset()
    setArchivo(seleccionado ?? null)
    setRevision(seleccionado ? revisarCsv(seleccionado.name, new Uint8Array(await seleccionado.arrayBuffer())) : null)
  }

  const enviar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    if (!archivo || !revision || revision.errores.length || recibir.isPending) return
    recibir.mutate(archivo, { onSuccess: setLote })
  }

  return (
    <Dialog open={abierto} onOpenChange={cerrar}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{lote ? 'Archivo presentado' : 'Cargar archivo CSV'}</DialogTitle>
          <DialogDescription>
            CSV UTF-8 con la cabecera <code className="font-mono text-xs">{COLUMNAS_CSV.join(',')}</code> y montos con punto decimal (125.50).
          </DialogDescription>
        </DialogHeader>
        {lote ? (
          <div className="grid gap-4">
            <AvisoAceptada>Los fondos se acreditan cuando se apruebe el lote y el servidor lo aplique. Revisa cada partida en el detalle.</AvisoAceptada>
            <ResumenLoteRecibido agencia={agencia} inicial={lote} />
            <Button type="button" className="justify-self-end" onClick={() => cerrar(false)}>Cerrar</Button>
          </div>
        ) : (
          <form className="grid gap-4" onSubmit={enviar} noValidate>
            <Campo id="tib-csv" etiqueta="Archivo" ayuda="El servidor aplica el límite de líneas y bytes vigente para tu agencia.">
              <Input
                id="tib-csv"
                type="file"
                accept=".csv,text/csv"
                disabled={incierta || recibir.isPending}
                onChange={(e) => void elegir(e.target.files?.[0])}
              />
            </Campo>
            {revision && (
              revision.errores.length ? (
                <Aviso tono="error">
                  <p className="font-semibold">Corrige el archivo antes de presentarlo:</p>
                  <ul className="list-disc pl-5">{revision.errores.map((e) => <li key={e}>{e}</li>)}</ul>
                </Aviso>
              ) : (
                <Datos datos={[['Registros', revision.lineas], ['Total', <span className="tabular-nums">{formatearMonto(revision.total)}</span>]]} />
              )
            )}
            <ErrorOperacion error={recibir.error} />
            {incierta && <Aviso tono="error">No sabemos si el archivo quedó registrado. Reintenta con el mismo archivo: se usa la misma clave y no se duplica.</Aviso>}
            <Button type="submit" className="justify-self-end" disabled={!archivo || !revision || revision.errores.length > 0 || recibir.isPending}>
              {recibir.isPending ? 'Presentando…' : recibir.isError ? 'Reintentar' : 'Presentar archivo'}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
