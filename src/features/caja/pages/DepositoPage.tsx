import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'

import { mensajeErrorCaja } from '@/features/caja/api/caja.api'
import type { ComprobanteDeposito, Deposito, PrevalidacionDeposito } from '@/features/caja/api/deposito.contract'
import { ConfirmacionDeposito } from '@/features/caja/components/ConfirmacionDeposito'
import { FormularioDeposito } from '@/features/caja/components/FormularioDeposito'
import { ResultadoDeposito } from '@/features/caja/components/ResultadoDeposito'
import { CAJA_KEY, useJornadaActual } from '@/features/caja/hooks/useCaja'
import { nuevoRegistroDeposito } from '@/features/caja/lib/deposito'
import { EstadoCuentaBadge, useBuscarCuentas, useCuenta, type Cuenta } from '@/features/cuenta'
import { Aviso, Button, Cargando, Input, Label } from '@/shared/ui'

interface Revision {
  cuenta: Cuenta
  deposito: Deposito
  previsto: PrevalidacionDeposito
}

function FlujoDeposito({ idJornada }: { idJornada: number }) {
  const cache = useQueryClient()
  const [numero, setNumero] = useState('')
  const [filtro, setFiltro] = useState('')
  const [revision, setRevision] = useState<Revision>()
  const [comprobante, setComprobante] = useState<ComprobanteDeposito>()
  const busqueda = useBuscarCuentas({ numeroCuenta: filtro, pageSize: '2' }, !!filtro)
  const idCuenta = busqueda.data?.items.length === 1 ? busqueda.data.items[0].idCuenta : null
  const detalle = useCuenta(idCuenta)
  const cuenta = detalle.data
  const cuentaNoAdmiteDepositos = cuenta?.estado === 'CERRADA' || cuenta?.estado === 'Anulada'

  function buscar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const nuevoFiltro = numero.trim()
    if (!nuevoFiltro) return
    if (nuevoFiltro === filtro) {
      if (detalle.isError) void detalle.refetch()
      else void busqueda.refetch()
    } else {
      setFiltro(nuevoFiltro)
    }
  }

  function nuevoDeposito() {
    setComprobante(undefined)
    setRevision(undefined)
    setFiltro('')
    setNumero('')
  }

  function completar(resultado: ComprobanteDeposito) {
    setComprobante(resultado)
    void cache.invalidateQueries({ queryKey: CAJA_KEY })
    void cache.invalidateQueries({ queryKey: ['cuentas'] })
  }

  return (
    <>
      <div hidden={!!revision}>
        <div className="grid gap-5">
          <section aria-labelledby="deposito-cuenta" className="grid gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
            <h2 id="deposito-cuenta" className="text-lg font-semibold text-heading">Cuenta de destino</h2>
            <form className="flex flex-wrap items-end gap-3" onSubmit={buscar}>
              <div className="grid min-w-0 flex-1 gap-2 sm:max-w-sm">
                <Label htmlFor="deposito-numero-cuenta">Número de cuenta</Label>
                <Input
                  id="deposito-numero-cuenta"
                  autoComplete="off"
                  maxLength={20}
                  value={numero}
                  onChange={(evento) => { setNumero(evento.target.value); setFiltro('') }}
                />
              </div>
              <Button type="submit" size="lg" disabled={!numero.trim() || busqueda.isFetching || detalle.isFetching}>Buscar cuenta</Button>
            </form>
            {filtro && (busqueda.isFetching || detalle.isFetching) && <Cargando texto="Buscando la cuenta…" />}
            {filtro && busqueda.isError && <Aviso tono="error">{mensajeErrorCaja(busqueda.error, 'buscar la cuenta')}</Aviso>}
            {idCuenta && detalle.isError && <Aviso tono="error">{mensajeErrorCaja(detalle.error, 'consultar la cuenta')}</Aviso>}
            {filtro && busqueda.isSuccess && busqueda.data.items.length === 0 && <Aviso>No se encontró una cuenta con ese número.</Aviso>}
            {filtro && busqueda.isSuccess && busqueda.data.items.length > 1 && <Aviso tono="error">Hay más de una coincidencia. Verifica el número de cuenta.</Aviso>}
            {cuenta && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/50 px-4 py-3">
                <div>
                  <p className="font-semibold text-heading">{cuenta.nombreTitular || 'Titular sin nombre disponible'}</p>
                  <p className="text-sm text-muted-foreground">{cuenta.numeroCuenta} · {cuenta.tipoCuenta}</p>
                </div>
                <EstadoCuentaBadge estado={cuenta.estado} />
              </div>
            )}
            {cuenta?.estado === 'PendienteDeposito' && <Aviso>El depósito activará la cuenta si alcanza el mínimo de apertura.</Aviso>}
            {cuentaNoAdmiteDepositos && <Aviso tono="error">El estado de esta cuenta impide recibir depósitos.</Aviso>}
          </section>
          {cuenta && !cuentaNoAdmiteDepositos && (
            <FormularioDeposito
              key={cuenta.idCuenta}
              idJornada={idJornada}
              cuenta={cuenta}
              alRevisar={(datos, previsto) => setRevision({ cuenta, deposito: { ...datos, registroUnico: nuevoRegistroDeposito() }, previsto })}
            />
          )}
        </div>
      </div>
      {revision && !comprobante && (
        <ConfirmacionDeposito
          idJornada={idJornada}
          cuenta={revision.cuenta}
          deposito={revision.deposito}
          previsto={revision.previsto}
          alEditar={() => setRevision(undefined)}
          alNuevo={nuevoDeposito}
          alCompletar={completar}
        />
      )}
      {revision && comprobante && (
        <ResultadoDeposito comprobante={comprobante} numeroCuenta={revision.cuenta.numeroCuenta} datos={revision.deposito} alNuevo={nuevoDeposito} />
      )}
    </>
  )
}

export function DepositoPage() {
  const jornada = useJornadaActual(true)

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <Button asChild variant="ghost" size="lg" className="-ml-2.5 w-fit text-muted-foreground">
        <Link to="/caja"><ArrowLeft aria-hidden /> Mi ventanilla</Link>
      </Button>
      <h1 className="text-3xl font-bold tracking-tight text-heading sm:text-[40px]">Registrar depósito</h1>
      {jornada.isPending && <Cargando texto="Buscando tu jornada…" />}
      {jornada.data === undefined && jornada.isError && (
        <Aviso tono="error">
          {mensajeErrorCaja(jornada.error, 'consultar tu jornada de caja')}
          <Button variant="outline" size="sm" className="w-fit" onClick={() => void jornada.refetch()}>Reintentar</Button>
        </Aviso>
      )}
      {jornada.data === null && <Aviso>Abre una jornada en Mi ventanilla para registrar depósitos.</Aviso>}
      {jornada.data && <FlujoDeposito key={jornada.data.idJornadaCaja} idJornada={jornada.data.idJornadaCaja} />}
    </div>
  )
}
