import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { FilePlus, Upload } from 'lucide-react'

import { Aviso, Button, Input } from '@/shared/ui'
import { useAgenciaOperativa } from '@/features/interbancarias/hooks/useInterbancarias'
import { useAccesoInterbancario } from '@/features/interbancarias/lib/acceso'
import { aria } from '@/features/interbancarias/lib/formulario'
import { Campo, Encabezado, TARJETA } from '@/features/interbancarias/components/Comunes'
import { PartidasRecibidas } from '@/features/interbancarias/components/PartidasRecibidas'
import { CargaCsvDialog, RecepcionIndividualDialog } from '@/features/interbancarias/components/Recepcion'

/** E7-15 · Transferencias interbancarias recibidas de la agencia operativa */
export function RecibidasPage() {
  const acceso = useAccesoInterbancario()
  const { agencia, cargando } = useAgenciaOperativa()
  const navegar = useNavigate()
  const [individual, setIndividual] = useState(false)
  const [csv, setCsv] = useState(false)
  const [lote, setLote] = useState('')
  const [errorLote, setErrorLote] = useState<string>()

  const abrirLote = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    if (!/^\d{1,18}$/.test(lote) || Number(lote) <= 0) {
      setErrorLote('Escribe el número del lote.')
      return
    }
    void navegar(`/interbancarias/recibidas/lotes/${Number(lote)}`)
  }

  if (!cargando && !agencia) {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <Encabezado titulo="Interbancarias recibidas" agencia={null} />
        <Aviso tono="error">Selecciona una agencia asignada para consultar las transferencias interbancarias.</Aviso>
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <Encabezado titulo="Interbancarias recibidas" agencia={agencia}>
        {acceso.prepararRecibidas && agencia && (
          <>
            <Button onClick={() => setIndividual(true)}>
              <FilePlus aria-hidden />
              Recepción individual
            </Button>
            <Button variant="outline" onClick={() => setCsv(true)}>
              <Upload aria-hidden />
              Cargar CSV
            </Button>
          </>
        )}
      </Encabezado>

      <section aria-label="Consultar lote" className={TARJETA}>
        <form className="flex flex-wrap items-end gap-3" onSubmit={abrirLote} noValidate>
          <div className="min-w-0 flex-1 sm:max-w-xs">
            <Campo id="tib-buscar-lote" etiqueta="Número de lote recibido" error={errorLote}>
              <Input {...aria('tib-buscar-lote', errorLote)} inputMode="numeric" autoComplete="off" maxLength={18} value={lote} onChange={(e) => { setLote(e.target.value.replace(/\D/g, '')); setErrorLote(undefined) }} />
            </Campo>
          </div>
          <Button type="submit" variant="outline">Ver lote</Button>
        </form>
      </section>

      <section aria-label="Partidas recibidas" className={TARJETA}>
        <h2 className="text-lg font-semibold text-heading">Partidas</h2>
        {agencia && <PartidasRecibidas agencia={agencia} puedeResolver={acceso.prepararRecibidas} />}
      </section>

      {agencia && acceso.prepararRecibidas && (
        <>
          <RecepcionIndividualDialog agencia={agencia} abierto={individual} onAbiertoChange={setIndividual} />
          <CargaCsvDialog agencia={agencia} abierto={csv} onAbiertoChange={setCsv} />
        </>
      )}
    </div>
  )
}
