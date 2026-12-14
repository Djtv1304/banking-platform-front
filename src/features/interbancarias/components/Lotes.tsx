import { useState, type FormEvent } from 'react'
import { Download } from 'lucide-react'

import { Aviso, Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input } from '@/shared/ui'
import type { Lote } from '@/features/interbancarias/api/interbancarias.contract'
import { useDescargarLote, useGenerarLote } from '@/features/interbancarias/hooks/useInterbancarias'
import { esIncierta, sha256Hex } from '@/features/interbancarias/lib/idempotencia'
import { corteConZona, formatearFechaUtc, formatearMonto } from '@/features/interbancarias/lib/presentacion'
import { aria } from '@/features/interbancarias/lib/formulario'
import { Campo, Datos, ErrorOperacion } from '@/features/interbancarias/components/Comunes'

const hoyEcuador = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(new Date())

export function DatosLote({ lote }: { lote: Lote }) {
  return (
    <Datos
      datos={[
        ['Lote', `#${lote.idLote}`],
        ['Corte', formatearFechaUtc(lote.corte)],
        ['Órdenes', lote.cantidad],
        ['Total', <span className="tabular-nums">{formatearMonto(lote.montoTotal)}</span>],
        ['Formato', lote.versionFormato],
        ['SHA-256', <code className="font-mono text-xs break-all">{lote.sha256}</code>],
      ]}
    />
  )
}

/**
 * Descarga los bytes que generó el servidor sin reescribirlos. Antes de guardar se comprueba que su SHA-256 coincide
 * con el declarado (cabecera y, si se conoce, el del lote): si no coincide, no se entrega el archivo.
 */
export function DescargarLote({ idLote, shaEsperado }: { idLote: number; shaEsperado?: string }) {
  const descarga = useDescargarLote()
  const [falloIntegridad, setFalloIntegridad] = useState(false)

  const descargar = () => {
    if (descarga.isPending) return
    setFalloIntegridad(false)
    descarga.mutate(idLote, {
      onSuccess: async (archivo) => {
        const calculado = await sha256Hex(archivo.bytes)
        const esperados = [archivo.sha256, shaEsperado?.toLowerCase()].filter((v): v is string => !!v)
        if (!esperados.length || esperados.some((e) => e !== calculado)) {
          setFalloIntegridad(true)
          return
        }
        const url = URL.createObjectURL(new Blob([archivo.bytes], { type: 'text/csv' }))
        const enlace = document.createElement('a')
        enlace.href = url
        enlace.download = archivo.nombre
        document.body.appendChild(enlace)
        enlace.click()
        enlace.remove()
        setTimeout(() => URL.revokeObjectURL(url), 0)
      },
    })
  }

  return (
    <div className="grid gap-2">
      <Button type="button" variant="outline" className="w-fit" onClick={descargar} disabled={descarga.isPending}>
        <Download aria-hidden />
        {descarga.isPending ? 'Descargando…' : 'Descargar CSV'}
      </Button>
      {falloIntegridad && <Aviso tono="error">El archivo recibido no coincide con su SHA-256. No se guardó; vuelve a intentarlo o reporta el lote.</Aviso>}
      <ErrorOperacion error={descarga.error} />
    </div>
  )
}

/** Genera el lote de un corte (TIB-SIM-1). Repetir con la misma clave devuelve el mismo lote */
export function GenerarLoteDialog({ agencia, abierto, onAbiertoChange }: { agencia: string; abierto: boolean; onAbiertoChange: (v: boolean) => void }) {
  const [fecha, setFecha] = useState(hoyEcuador)
  const [hora, setHora] = useState('15:00')
  const [error, setError] = useState<string>()
  const [lote, setLote] = useState<Lote | null>(null)
  const generar = useGenerarLote(agencia)

  const cerrar = (siguiente: boolean) => {
    if (generar.isPending) return
    onAbiertoChange(siguiente)
    if (!siguiente) {
      setLote(null)
      setError(undefined)
      generar.reset()
    }
  }

  const enviar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    if (generar.isPending) return
    const corte = corteConZona(fecha, hora)
    if (!corte) {
      setError('Indica una fecha y hora válidas.')
      return
    }
    setError(undefined)
    generar.mutate(corte, { onSuccess: setLote })
  }

  const incierta = generar.isError && esIncierta(generar.error)

  return (
    <Dialog open={abierto} onOpenChange={cerrar}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{lote ? 'Lote generado' : 'Generar lote por corte'}</DialogTitle>
          <DialogDescription>Incluye las órdenes aprobadas hasta el corte, en hora de Ecuador (UTC−05:00).</DialogDescription>
        </DialogHeader>
        {lote ? (
          <div className="grid gap-5">
            <DatosLote lote={lote} />
            <Aviso>Las órdenes quedan enviadas. El resultado de cada una se registra cuando la red confirme o rechace.</Aviso>
            <div className="flex flex-wrap justify-end gap-2">
              <DescargarLote idLote={lote.idLote} shaEsperado={lote.sha256} />
              <Button type="button" onClick={() => cerrar(false)}>Cerrar</Button>
            </div>
          </div>
        ) : (
          <form className="grid gap-4" onSubmit={enviar} noValidate>
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <Campo id="tib-corte-fecha" etiqueta="Fecha de corte" error={error}>
                <Input {...aria('tib-corte-fecha', error)} type="date" value={fecha} disabled={incierta} onChange={(e) => setFecha(e.target.value)} />
              </Campo>
              <Campo id="tib-corte-hora" etiqueta="Hora de corte">
                <Input id="tib-corte-hora" type="time" value={hora} disabled={incierta} onChange={(e) => setHora(e.target.value)} />
              </Campo>
            </div>
            <ErrorOperacion error={generar.error} />
            <Button type="submit" className="justify-self-end" disabled={generar.isPending}>
              {generar.isPending ? 'Generando…' : generar.isError ? 'Reintentar' : 'Generar lote'}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
