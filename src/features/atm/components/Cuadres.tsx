import { Input as CampoNumerico } from '@/shared/ui'
import { useState, type FormEvent } from 'react'

import { Aviso, Button, Cargando, DialogoConfirmacion } from '@/shared/ui'
import { mensajeErrorAtm } from '@/features/atm/api/atm.api'
import {
  ESTADOS_CUADRE,
  ETIQUETA_ESTADO_CUADRE,
  MOTIVO_REINGRESO_MAX,
  OBSERVACIONES_MAX,
  RESOLUCION_MAX,
  RESOLUCION_MIN,
  type Cuadre,
} from '@/features/atm/api/atm.contract'
import {
  useAbrirCuadre,
  useAlertaIntegridadCuadre,
  useCerrarCuadre,
  useCodigosAtm,
  useCuadres,
  useIniciarRevision,
  useRegistrarArqueo,
  useSolicitarReingreso,
  useTerminales,
} from '@/features/atm/hooks/useAtm'
import { formatearMonto } from '@/features/atm/lib/acceso'

const campo = 'h-10 rounded-xl border border-border bg-field px-3 text-sm'

function AbrirCuadre({ habilitado }: { habilitado: boolean }) {
  const terminales = useTerminales({ pageSize: '100' }, habilitado)
  const abrir = useAbrirCuadre()
  const [idATM, setIdATM] = useState('')
  const [fecha, setFecha] = useState('')
  const [saldo, setSaldo] = useState('')
  const valido = idATM !== '' && fecha !== '' && saldo !== '' && Number(saldo) >= 0
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    if (valido) abrir.mutate({ idATM: Number(idATM), cuerpo: { fechaContable: fecha, saldoInicial: Number(saldo) } })
  }
  return (
    <form onSubmit={enviar} className="flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card p-4">
      <label className="flex flex-col gap-1 text-sm">ATM
        <select value={idATM} onChange={(e) => setIdATM(e.target.value)} className={campo}>
          <option value="">Elige un ATM</option>
          {terminales.data?.items.map((t) => <option key={t.idATM} value={t.idATM}>{t.codigoATM}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">Fecha contable
        <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={campo} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Saldo inicial
        <CampoNumerico inputMode="decimal" type="number" min="0" step="0.01" value={saldo} onChange={(e) => setSaldo(e.target.value)} className={campo} />
      </label>
      <Button type="submit" disabled={!valido || abrir.isPending}>{abrir.isPending ? 'Abriendo…' : 'Abrir cuadre'}</Button>
      {abrir.isError && <Aviso tono="error" className="w-full">{mensajeErrorAtm(abrir.error, 'abrir el cuadre')}</Aviso>}
    </form>
  )
}

function ResolverDiferencia({ cuadre }: { cuadre: Cuadre }) {
  const revision = useIniciarRevision()
  const cierre = useCerrarCuadre()
  const [dialogo, setDialogo] = useState<'revision' | 'cierre' | null>(null)
  const enRevision = cuadre.estadoCuadre === 'EN_REVISION'
  const cerrar = () => setDialogo(null)
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <Button type="button" onClick={() => setDialogo(enRevision ? 'cierre' : 'revision')}>{enRevision ? 'Cerrar con resolución' : 'Iniciar revisión'}</Button>
      <p className="text-xs text-muted-foreground">{enRevision ? 'El cierre lo hace una persona distinta de quien hizo el arqueo.' : 'Pasa la diferencia a revisión; luego se cierra con una resolución.'}</p>
      {(revision.isError || cierre.isError) && (
        <Aviso tono="error" className="w-full">{mensajeErrorAtm(enRevision ? cierre.error : revision.error, enRevision ? 'cerrar el cuadre' : 'iniciar la revisión')}</Aviso>
      )}
      <DialogoConfirmacion
        abierto={dialogo === 'revision'}
        onAbiertoChange={(a) => !a && cerrar()}
        titulo="Iniciar la revisión del cuadre"
        descripcion="El cuadre con diferencia pasará a «En revisión». No cambia montos ni asientos."
        textoConfirmar="Iniciar revisión"
        procesando={revision.isPending}
        onConfirmar={() => revision.mutate(cuadre.idCuadreATM, { onSettled: cerrar })}
      />
      <DialogoConfirmacion
        abierto={dialogo === 'cierre'}
        onAbiertoChange={(a) => !a && cerrar()}
        titulo="Cerrar el cuadre con resolución"
        descripcion="Registra cómo se resolvió la diferencia. El cuadre quedará «Cerrado» y ya no se podrá modificar."
        textoConfirmar="Cerrar cuadre"
        destructiva
        procesando={cierre.isPending}
        motivo={{ obligatorio: true, minimo: RESOLUCION_MIN, maximo: RESOLUCION_MAX, etiqueta: 'Resolución' }}
        onConfirmar={(resolucion) => {
          if (resolucion) cierre.mutate({ id: cuadre.idCuadreATM, resolucion }, { onSettled: cerrar })
        }}
      />
    </div>
  )
}

function SolicitarReingreso({ cuadre }: { cuadre: Cuadre }) {
  const reingreso = useSolicitarReingreso()
  const [abierto, setAbierto] = useState(false)
  const cerrar = () => setAbierto(false)
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      {reingreso.isSuccess ? (
        <Aviso className="w-full">
          Solicitud #{reingreso.data.idSolicitud} enviada: quedó pendiente de aprobación (doble control). El cuadre no se cierra hasta su aprobación.
        </Aviso>
      ) : (
        <>
          <Button type="button" onClick={() => setAbierto(true)}>Solicitar reingreso</Button>
          <p className="text-xs text-muted-foreground">Crea una solicitud de aprobación (doble control); no cierra el cuadre directamente.</p>
        </>
      )}
      {reingreso.isError && (
        <Aviso tono="error" className="w-full">{mensajeErrorAtm(reingreso.error, 'solicitar el reingreso')}</Aviso>
      )}
      <DialogoConfirmacion
        abierto={abierto}
        onAbiertoChange={(a) => !a && cerrar()}
        titulo="Solicitar reingreso del cuadre"
        descripcion="Se enviará una solicitud de aprobación (doble control) para reingresar el cuadre. Esta acción no cierra el cuadre directamente."
        textoConfirmar="Solicitar reingreso"
        procesando={reingreso.isPending}
        motivo={{ obligatorio: false, maximo: MOTIVO_REINGRESO_MAX }}
        onConfirmar={(motivo) => reingreso.mutate({ id: cuadre.idCuadreATM, motivo }, { onSettled: cerrar })}
      />
    </div>
  )
}

function Fila({ cuadre, puedeOperar, codigo }: { cuadre: Cuadre; puedeOperar: boolean; codigo: string }) {
  const arqueo = useRegistrarArqueo()
  const [fisico, setFisico] = useState('')
  const [obs, setObs] = useState('')
  const pendiente = cuadre.estadoCuadre === 'PENDIENTE_ARQUEO'
  const enAlerta = cuadre.estadoCuadre === 'ALERTA_INTEGRIDAD'
  const alerta = useAlertaIntegridadCuadre(cuadre.idCuadreATM, enAlerta)
  return (
    <li className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-heading">{codigo} · {cuadre.fechaContable ?? '—'}</p>
        <span className="text-sm text-muted-foreground">{ETIQUETA_ESTADO_CUADRE[cuadre.estadoCuadre]}</span>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-5">
        <div><dt className="text-muted-foreground">Inicial</dt><dd className="tabular-nums">{formatearMonto(cuadre.saldoInicial)}</dd></div>
        <div><dt className="text-muted-foreground">Abastecido</dt><dd className="tabular-nums">{formatearMonto(cuadre.totalDepositos)}</dd></div>
        <div><dt className="text-muted-foreground">Retirado</dt><dd className="tabular-nums">{formatearMonto(cuadre.totalRetiros)}</dd></div>
        <div><dt className="text-muted-foreground">Teórico</dt><dd className="tabular-nums">{formatearMonto(cuadre.saldoFinalTeorico)}</dd></div>
        <div><dt className="text-muted-foreground">Diferencia</dt><dd className={`tabular-nums ${cuadre.diferencia ? 'font-semibold text-destructive' : ''}`}>{formatearMonto(cuadre.diferencia)}</dd></div>
      </dl>
      {(cuadre.estadoCuadre === 'CON_DIFERENCIA' || cuadre.estadoCuadre === 'EN_REVISION') && (
        <p className="mt-2 text-sm text-muted-foreground">Diferencia pendiente de resolver.</p>
      )}
      {puedeOperar && (cuadre.estadoCuadre === 'CON_DIFERENCIA' || cuadre.estadoCuadre === 'EN_REVISION') && <ResolverDiferencia cuadre={cuadre} />}
      {enAlerta && (
        <Aviso tono="error" className="mt-3">
          <p className="font-semibold">Alerta de integridad: el saldo físico declarado no coincide con el saldo de las gavetas.</p>
          {alerta.isPending ? (
            <p>Cargando el detalle de la alerta…</p>
          ) : alerta.isError ? (
            <p>{mensajeErrorAtm(alerta.error, 'consultar la alerta de integridad')}</p>
          ) : alerta.data ? (
            <dl className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-3">
              <div><dt className="text-xs opacity-80">Saldo de gavetas</dt><dd className="font-semibold tabular-nums">{formatearMonto(alerta.data.saldoGavetasArqueo)}</dd></div>
              <div><dt className="text-xs opacity-80">Saldo físico declarado</dt><dd className="font-semibold tabular-nums">{formatearMonto(alerta.data.saldoFisicoDeclarado)}</dd></div>
              <div><dt className="text-xs opacity-80">Diferencia de integridad</dt><dd className="font-semibold tabular-nums">{formatearMonto(alerta.data.diferenciaIntegridad)}</dd></div>
            </dl>
          ) : null}
        </Aviso>
      )}
      {puedeOperar && enAlerta && <SolicitarReingreso cuadre={cuadre} />}
      {cuadre.resolucionCierre && <p className="mt-2 text-sm">Resolución: {cuadre.resolucionCierre}</p>}
      {cuadre.observaciones && <p className="mt-2 text-sm">Observaciones: {cuadre.observaciones}</p>}
      {pendiente && puedeOperar && (
        <form
          className="mt-3 flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (fisico !== '') arqueo.mutate({ id: cuadre.idCuadreATM, cuerpo: { saldoFinalFisico: Number(fisico), ...(obs.trim() ? { observaciones: obs.trim() } : {}) } })
          }}
        >
          <label className="flex flex-col gap-1 text-sm">Conteo físico
            <CampoNumerico type="number" min="0" step="0.01" value={fisico} onChange={(e) => setFisico(e.target.value)} className={campo} />
          </label>
          <label className="flex min-w-64 flex-1 flex-col gap-1 text-sm">Observaciones (obligatorias si hay diferencia)
            <input value={obs} maxLength={OBSERVACIONES_MAX} onChange={(e) => setObs(e.target.value)} className={campo} />
          </label>
          <Button type="submit" disabled={fisico === '' || arqueo.isPending}>{arqueo.isPending ? 'Registrando…' : 'Cerrar arqueo'}</Button>
          <p className="w-full text-xs text-muted-foreground">El arqueo lo registra una persona distinta de quien abrió el cuadre.</p>
          {arqueo.isError && <Aviso tono="error" className="w-full">{mensajeErrorAtm(arqueo.error, 'registrar el arqueo')}</Aviso>}
        </form>
      )}
    </li>
  )
}

export function Cuadres({ puedeOperar }: { puedeOperar: boolean }) {
  const [estado, setEstado] = useState('')
  const [idATM, setIdATM] = useState('')
  const cuadres = useCuadres({ pageSize: '50', ...(estado ? { estado } : {}), ...(idATM ? { idATM } : {}) }, true)
  const terminales = useTerminales({ pageSize: '100' }, true)
  const codigoDe = useCodigosAtm()
  return (
    <div className="flex flex-col gap-4">
      {puedeOperar && <AbrirCuadre habilitado />}
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1 text-sm">ATM
          <select value={idATM} onChange={(e) => setIdATM(e.target.value)} className={campo}><option value="">Todos</option>{terminales.data?.items.map((t) => <option key={t.idATM} value={t.idATM}>{t.codigoATM}</option>)}</select>
        </label>
        <label className="flex flex-col gap-1 text-sm">Estado
          <select value={estado} onChange={(e) => setEstado(e.target.value)} className={campo}><option value="">Todos</option>{ESTADOS_CUADRE.map((e) => <option key={e} value={e}>{ETIQUETA_ESTADO_CUADRE[e]}</option>)}</select>
        </label>
      </div>
      {cuadres.isPending ? (
        <Cargando texto="Cargando los cuadres…" />
      ) : cuadres.isError && !cuadres.data ? (
        <Aviso tono="error">{mensajeErrorAtm(cuadres.error, 'consultar los cuadres')}</Aviso>
      ) : cuadres.data.items.length === 0 ? (
        <Aviso>Todavía no hay cuadres de ATM.</Aviso>
      ) : (
        <ul className="flex flex-col gap-3">
          {cuadres.data.items.map((c) => <Fila key={c.idCuadreATM} cuadre={c} puedeOperar={puedeOperar} codigo={codigoDe(c.idATM)} />)}
        </ul>
      )}
    </div>
  )
}
