import { useMemo, useState } from 'react'

import { Aviso, Button, Cargando, DialogoConfirmacion } from '@/shared/ui'
import { toApiError } from '@/shared/api'
import { useRedes } from '@/features/catalogos'
import { usePlanCuentas } from '@/features/contabilidad/hooks/usePlanCuentas'
import { mensajeErrorRedes } from '@/features/atm/api/atm.api'
import { ETIQUETA_RESULTADO_LINEA, MAX_BYTES_LIQUIDACION, type Liquidacion } from '@/features/atm/api/atm.contract'
import { useAplicarLiquidacion, useImportarLiquidacion, usePartidasRed } from '@/features/atm/hooks/useAtm'
import { cuentasBanco, formatearTexto, validarArchivoLiquidacion } from '@/features/atm/lib/acceso'

const campo = 'h-10 rounded-xl border border-border bg-field px-3 text-sm'
const REDES_PERMITIDAS = ['VISA', 'MASTERCARD', 'DINERS', 'AMEX', 'DISCOVER']

function Resumen({ liquidacion }: { liquidacion: Liquidacion }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-5">
      <div><dt className="text-muted-foreground">Líneas</dt><dd className="tabular-nums">{liquidacion.cantidadLineas}</dd></div>
      <div><dt className="text-muted-foreground">Emparejadas</dt><dd className="tabular-nums">{liquidacion.emparejadas}</dd></div>
      <div><dt className="text-muted-foreground">Diferencias</dt><dd className={`tabular-nums ${liquidacion.diferencias ? 'font-semibold text-destructive' : ''}`}>{liquidacion.diferencias}</dd></div>
      <div><dt className="text-muted-foreground">Por cobrar / por pagar</dt><dd className="tabular-nums">{formatearTexto(liquidacion.montoPorCobrar)} / {formatearTexto(liquidacion.montoPorPagar)}</dd></div>
      <div><dt className="text-muted-foreground">Neto del banco</dt><dd className="font-semibold tabular-nums">{formatearTexto(liquidacion.netoBanco)}</dd></div>
    </dl>
  )
}

function Importada({ liquidacion, puedeLiquidar }: { liquidacion: Liquidacion; puedeLiquidar: boolean }) {
  const aplicar = useAplicarLiquidacion()
  const [abierto, setAbierto] = useState(false)
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4" aria-label="Liquidación importada">
      <p className="font-semibold text-heading">{liquidacion.codigoRed} · {liquidacion.nombreArchivo} · {liquidacion.estado}</p>
      <Resumen liquidacion={liquidacion} />
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-muted-foreground"><tr><th className="py-1 pr-3">Fila</th><th className="pr-3">Sentido</th><th className="pr-3">Referencia</th><th className="pr-3">Monto</th><th className="pr-3">Fecha</th><th>Resultado</th></tr></thead>
          <tbody>
            {liquidacion.lineas.map((l) => (
              <tr key={l.numeroFila} className="border-t border-border">
                <td className="py-1 pr-3 tabular-nums">{l.numeroFila}</td>
                <td className="pr-3">{l.sentido === 'C' ? 'Por cobrar' : 'Por pagar'}</td>
                <td className="pr-3">{l.referencia}</td>
                <td className="pr-3 tabular-nums">{formatearTexto(l.monto)}</td>
                <td className="pr-3">{l.fecha}</td>
                <td className={l.resultado === 'Emparejada' ? '' : 'font-semibold text-destructive'}>{ETIQUETA_RESULTADO_LINEA[l.resultado]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {aplicar.isSuccess && <Aviso>Solicitud enviada: la liquidación se aplicará cuando otra persona la apruebe.</Aviso>}
      {aplicar.isError && <Aviso tono="error">{mensajeErrorRedes(aplicar.error, 'aplicar la liquidación')}</Aviso>}
      {puedeLiquidar && liquidacion.estado === 'Importada' && !aplicar.isSuccess && (
        <div>
          <Button type="button" onClick={() => setAbierto(true)}>Aplicar liquidación</Button>
        </div>
      )}
      <DialogoConfirmacion
        abierto={abierto}
        onAbiertoChange={setAbierto}
        titulo="Aplicar la liquidación"
        descripcion="Se enviará una solicitud para registrar el asiento contable. Requiere aprobación de otra persona antes de aplicarse."
        textoConfirmar="Enviar a aprobación"
        procesando={aplicar.isPending}
        onConfirmar={() => aplicar.mutate({ idRed: liquidacion.idRed, id: liquidacion.idLiquidacionRed }, { onSettled: () => setAbierto(false) })}
      />
    </section>
  )
}

function Importar({ onImportada }: { onImportada: (l: Liquidacion) => void }) {
  const redes = useRedes()
  const plan = usePlanCuentas()
  const importar = useImportarLiquidacion()
  const [idRed, setIdRed] = useState('')
  const [idCuenta, setIdCuenta] = useState('')
  const [archivo, setArchivo] = useState<File | null>(null)
  const [errorLocal, setErrorLocal] = useState<string | null>(null)
  const redesLista = useMemo(() => (redes.data ?? []).filter((r) => REDES_PERMITIDAS.includes(r.codigoRed.toUpperCase())), [redes.data])
  const [busquedaCuenta, setBusquedaCuenta] = useState('')
  const cuentas = useMemo(() => cuentasBanco(plan.data ?? [], busquedaCuenta, idCuenta), [plan.data, busquedaCuenta, idCuenta])
  const valido = idRed !== '' && idCuenta !== '' && archivo !== null && errorLocal === null
  const bloqueos = importar.isError ? toApiError(importar.error).bloqueos : []
  return (
    <form
      className="flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (valido) importar.mutate({ idRed: Number(idRed), idCuenta: Number(idCuenta), archivo }, { onSuccess: onImportada })
      }}
    >
      <label className="flex flex-col gap-1 text-sm">Red de pago
        <select value={idRed} onChange={(e) => setIdRed(e.target.value)} className={campo}>
          <option value="">Elige una red</option>
          {redesLista.map((r) => <option key={r.idRed} value={r.idRed}>{r.codigoRed}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">Buscar cuenta del banco
        <input type="search" value={busquedaCuenta} onChange={(e) => setBusquedaCuenta(e.target.value)} placeholder="Código o nombre, p. ej. Bancos" className={`${campo} max-w-48`} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Cuenta contable del banco
        <select value={idCuenta} onChange={(e) => setIdCuenta(e.target.value)} className={`${campo} max-w-72`}>
          <option value="">Elige una cuenta</option>
          {cuentas.map((c) => <option key={c.idCuentaContable} value={c.idCuentaContable}>{c.codigoCuenta} · {c.nombreCuenta}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">Archivo CSV (Sentido, Referencia, Monto, Fecha)
        <input
          type="file"
          accept=".csv,text/csv"
          className={campo}
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null
            setArchivo(f)
            setErrorLocal(f ? validarArchivoLiquidacion(f, MAX_BYTES_LIQUIDACION) : null)
          }}
        />
      </label>
      <Button type="submit" disabled={!valido || importar.isPending}>{importar.isPending ? 'Importando…' : 'Importar'}</Button>
      {errorLocal && <Aviso tono="error" className="w-full">{errorLocal}</Aviso>}
      {importar.isError && (
        <Aviso tono="error" className="w-full">
          {mensajeErrorRedes(importar.error, 'importar la liquidación')}
          {bloqueos.length > 0 && <ul className="mt-1 list-disc pl-5">{bloqueos.map((b) => <li key={b}>{b}</li>)}</ul>}
        </Aviso>
      )}
    </form>
  )
}

function PartidasAbiertas() {
  const partidas = usePartidasRed({ estado: 'Abierta', pageSize: '1' }, true)
  if (partidas.isPending) return <Cargando texto="Cargando las partidas abiertas…" />
  if (partidas.isError && !partidas.data) return <Aviso tono="error">{mensajeErrorRedes(partidas.error, 'consultar las partidas')}</Aviso>
  const filas = partidas.data?.abiertasPorRed ?? []
  if (filas.length === 0) return <Aviso>No hay partidas abiertas por red.</Aviso>
  return (
    <table className="w-full max-w-2xl text-left text-sm" aria-label="Partidas abiertas por red">
      <thead className="text-muted-foreground"><tr><th className="py-1">Red</th><th>Por cobrar</th><th>Por pagar</th></tr></thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.idRed} className="border-t border-border">
            <td className="py-1 font-semibold">{f.codigoRed}</td>
            <td className="tabular-nums">{formatearTexto(f.porCobrar)}</td>
            <td className="tabular-nums">{formatearTexto(f.porPagar)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Liquidación de redes de pago: importar el CSV, revisar diferencias y pedir su aplicación (con aprobación) */
export function RedesPago({ puedeLiquidar }: { puedeLiquidar: boolean }) {
  const [liquidacion, setLiquidacion] = useState<Liquidacion | null>(null)
  return (
    <div className="flex flex-col gap-4">
      {puedeLiquidar && <Importar onImportada={setLiquidacion} />}
      {liquidacion && <Importada liquidacion={liquidacion} puedeLiquidar={puedeLiquidar} />}
      <h2 className="text-lg font-semibold text-heading">Partidas abiertas por red</h2>
      <PartidasAbiertas />
    </div>
  )
}
