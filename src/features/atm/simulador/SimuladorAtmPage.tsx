import { etiquetaMovimiento } from '@/shared/lib/tipos-transaccion'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowLeft } from 'lucide-react'

import { formatearMonto } from '@/features/atm/lib/acceso'
import { Teclado } from '@/features/atm/simulador/Teclado'
import {
  armarPinBlock, autenticar, cambiarPin, cerrarSesion, consultarSaldo, enmascararPan, ErrorCanal, esEntornoNoDev,
  listarMovimientos, mensajeCanal, nuevoRegistroUnico, retirar, transferir,
  type Comprobante, type Movimiento, type SesionAtm, type Terminal,
} from '@/features/atm/simulador/canal'

type Pantalla = 'tarjeta' | 'pin' | 'menu' | 'retiro' | 'transferencia' | 'movimientos' | 'cambioPin' | 'recibo'
type Recibo = { titulo: string; lineas: [string, string][] }

const campo = 'h-11 w-full rounded-lg border border-slate-500 bg-slate-900 px-3 text-white placeholder:text-slate-400'
const boton = 'h-12 rounded-xl bg-sky-600 px-5 font-semibold text-white hover:bg-sky-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 disabled:opacity-50'
const botonSec = 'h-12 rounded-xl border border-slate-500 px-5 font-semibold text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300'

const Mensaje = ({ tipo, children }: { tipo: 'error' | 'info'; children: ReactNode }) => (
  <p role={tipo === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-3 py-2 text-sm ${tipo === 'error' ? 'border-red-400 bg-red-950 text-red-100' : 'border-sky-400 bg-sky-950 text-sky-100'}`}>{children}</p>
)

const fechaHora = (iso: string) => new Date(iso).toLocaleString('es-EC')
const pasarPorCaracteres = (valor: string, d: string, max: number) => (valor.length < max ? valor + d : valor)

/** Entrada de dígitos con el teclado en pantalla; el valor se muestra enmascarado o como monto */
function EntradaNumerica({ etiqueta, valor, maxLen, onCambio, onAceptar, ocultar, dinero, etiquetaAceptar, deshabilitado }: {
  etiqueta: string; valor: string; maxLen: number; onCambio: (v: string) => void; onAceptar: () => void
  ocultar?: boolean; dinero?: boolean; etiquetaAceptar?: string; deshabilitado?: boolean
}) {
  const visible = ocultar ? '●'.repeat(valor.length) + '○'.repeat(maxLen - valor.length) : dinero ? formatearMonto(Number(valor || 0)) : valor
  return (
    <div className="flex flex-col items-center gap-4">
      <p className="text-slate-200">{etiqueta}</p>
      <output aria-label={etiqueta} className="rounded-lg bg-slate-900 px-6 py-3 font-mono text-3xl tracking-[0.4em]">{ocultar ? <span aria-label={`${valor.length} de ${maxLen} dígitos`}>{visible}</span> : visible}</output>
      <Teclado
        onDigito={(d) => onCambio(pasarPorCaracteres(valor, d, maxLen))}
        onBorrar={() => onCambio(valor.slice(0, -1))}
        onAceptar={onAceptar}
        deshabilitado={deshabilitado}
        etiquetaAceptar={etiquetaAceptar}
      />
    </div>
  )
}

export function SimuladorAtmPage() {
  const [pantalla, setPantalla] = useState<Pantalla>('tarjeta')
  const [codigoATM, setCodigoATM] = useState('')
  const [credencial, setCredencial] = useState('')
  const [pan, setPan] = useState('')
  const [pin, setPin] = useState('')
  const [pinNuevo, setPinNuevo] = useState('')
  const [paso, setPaso] = useState<'actual' | 'nuevo' | 'confirmar'>('actual')
  const [sesion, setSesion] = useState<SesionAtm | null>(null)
  const [idCuenta, setIdCuenta] = useState<number | null>(null)
  const [monto, setMonto] = useState('')
  const [destino, setDestino] = useState('')
  const [movimientos, setMovimientos] = useState<Movimiento[] | null>(null)
  const [recibo, setRecibo] = useState<Recibo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [noDev, setNoDev] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [segundos, setSegundos] = useState(0)
  // Una clave por operación: solo se renueva tras un resultado definitivo, así un reintento por red no duplica
  const clave = useRef<string | null>(null)
  const claveDe = () => (clave.current ??= nuevoRegistroUnico())
  const t: Terminal = { codigoATM: codigoATM.trim(), credencial: credencial.trim() }
  const token = sesion?.sessionToken ?? ''

  const salir = useCallback((mensaje?: string, exito = false) => {
    if (sesion) void cerrarSesion({ codigoATM: codigoATM.trim(), credencial: credencial.trim() }, sesion.sessionToken)
    setSesion(null); setPan(''); setPin(''); setPinNuevo(''); setMonto(''); setDestino(''); setMovimientos(null); setRecibo(null)
    setIdCuenta(null); setPaso('actual'); clave.current = null; setSegundos(0)
    setPantalla('tarjeta'); setError(exito ? null : (mensaje ?? null)); setAviso(exito ? (mensaje ?? null) : null)
  }, [sesion, codigoATM, credencial])

  // La sesión del ATM dura 5 minutos: al vencer se expulsa la tarjeta
  useEffect(() => {
    if (!sesion) return
    const fin = Date.now() + sesion.expiresIn * 1000
    const id = window.setInterval(() => {
      const resto = Math.max(0, Math.round((fin - Date.now()) / 1000))
      setSegundos(resto)
      if (resto === 0) salir('La sesión del cajero venció. Inserta la tarjeta de nuevo.')
    }, 1000)
    return () => window.clearInterval(id)
  }, [sesion, salir])

  const ejecutar = async (accion: () => Promise<void>) => {
    setOcupado(true); setError(null); setAviso(null)
    try { await accion() } catch (e) {
      if (esEntornoNoDev(e)) setNoDev(true)
      if (e instanceof ErrorCanal && e.codigo === 'SESION_ATM_INVALIDA' && sesion) { salir(mensajeCanal(e)); return }
      if (e instanceof ErrorCanal && e.status >= 400 && e.status < 500) clave.current = null
      setError(mensajeCanal(e))
    } finally { setOcupado(false) }
  }

  const insertar = () => {
    if (!/^[A-Za-z0-9_-]{8}$/.test(t.codigoATM)) return setError('El código del cajero tiene 8 caracteres.')
    if (!/^[A-Za-z0-9_-]{16,64}\.[A-Za-z0-9_-]{43}$/.test(t.credencial)) return setError('La credencial del terminal no tiene el formato esperado.')
    if (!/^\d{12,19}$/.test(pan)) return setError('El número de tarjeta debe tener entre 12 y 19 dígitos.')
    setError(null); setPantalla('pin')
  }

  const iniciarSesion = () => {
    if (pin.length !== 4) return setError('El PIN tiene 4 dígitos.')
    void ejecutar(async () => {
      const bloque = await armarPinBlock(pan, pin)
      setPin('')
      const s = await autenticar(t, pan, bloque)
      setNoDev(false); setSesion(s); setIdCuenta(s.cuentas[0]?.idCuenta ?? null)
      if (s.cambioPinRequerido) { setPaso('actual'); setPantalla('cambioPin') } else setPantalla('menu')
    })
  }

  const cuenta = sesion?.cuentas.find((c) => c.idCuenta === idCuenta)
  const volverMenu = () => { setError(null); setMonto(''); setDestino(''); setPin(''); setPinNuevo(''); setPaso('actual'); clave.current = null; setPantalla('menu') }
  const conComprobante = (titulo: string, c: Comprobante): Recibo => ({
    titulo,
    lineas: [['Comprobante', c.numeroComprobante], ['Fecha', fechaHora(c.fechaHoraSistema)], ['Tarjeta', enmascararPan(pan)], ['Cuenta', cuenta?.numeroCuentaEnmascarado ?? ''],
      ['Monto', formatearMonto(c.monto)], ['Comisión', formatearMonto(c.comision)], ['Saldo disponible', formatearMonto(c.saldoDisponible)]],
  })
  const mostrar = (r: Recibo) => { clave.current = null; setMonto(''); setDestino(''); setRecibo(r); setPantalla('recibo') }

  const verSaldo = () => idCuenta && void ejecutar(async () => {
    const s = await consultarSaldo(t, token, idCuenta, claveDe())
    mostrar({ titulo: 'Consulta de saldo', lineas: [['Comprobante', s.numeroComprobante], ['Fecha', fechaHora(s.fechaHoraSistema)], ['Tarjeta', enmascararPan(pan)], ['Cuenta', cuenta?.numeroCuentaEnmascarado ?? ''],
      ['Saldo contable', formatearMonto(s.saldoContable)], ['Retenido', formatearMonto(s.saldoRetenido)], ['Disponible', formatearMonto(s.saldoDisponible)]] })
  })
  const hacerRetiro = () => {
    const v = Number(monto)
    if (!idCuenta || v <= 0) return setError('Ingresa un monto mayor que cero.')
    void ejecutar(async () => mostrar(conComprobante('Retiro de efectivo', await retirar(t, token, idCuenta, v, claveDe()))))
  }
  const hacerTransferencia = () => {
    const v = Number(monto)
    if (!idCuenta || v <= 0 || !destino.trim()) return setError('Indica la cuenta destino y un monto mayor que cero.')
    void ejecutar(async () => mostrar(conComprobante('Transferencia', await transferir(t, token, idCuenta, destino.trim(), v, claveDe()))))
  }
  const verMovimientos = () => idCuenta && void ejecutar(async () => { setMovimientos(await listarMovimientos(t, token, idCuenta)); setPantalla('movimientos') })
  const hacerCambioPin = () => {
    if ((paso === 'actual' ? pin : paso === 'nuevo' ? pinNuevo : monto).length !== 4) return setError('El PIN tiene 4 dígitos.')
    if (paso === 'actual') { setError(null); return setPaso('nuevo') }
    if (paso === 'nuevo') { setError(null); return setPaso('confirmar') }
    // paso confirmar: se reutiliza `monto` solo como buffer de la confirmación (nunca se persiste)
    if (monto !== pinNuevo) { setMonto(''); return setError('La confirmación no coincide con el PIN nuevo.') }
    void ejecutar(async () => {
      const a = await armarPinBlock(pan, pin)
      const n = await armarPinBlock(pan, pinNuevo)
      await cambiarPin(t, token, a.encryptedPinBlock, n.encryptedPinBlock, a.keyReference)
      salir('PIN cambiado. Inserta la tarjeta e ingresa el PIN nuevo.', true)
    })
  }

  if (!import.meta.env.DEV) {
    return <Marco><Mensaje tipo="error">El simulador de ATM solo está disponible en el entorno de desarrollo.</Mensaje></Marco>
  }

  const cuentas = sesion?.cuentas ?? []
  return (
    <Marco>
      {noDev && <Mensaje tipo="error">El servidor no permite el simulador: solo funciona con app_env=development y el HSM simulado configurado.</Mensaje>}
      {sesion && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-300">
          <span>Titular: <strong className="text-white">{sesion.titular}</strong> · Tarjeta {enmascararPan(pan)}</span>
          <span aria-live="off">Sesión: {Math.floor(segundos / 60)}:{String(segundos % 60).padStart(2, '0')}</span>
        </div>
      )}
      {error && <Mensaje tipo="error">{error}</Mensaje>}
      {aviso && <Mensaje tipo="info">{aviso}</Mensaje>}

      {pantalla === 'tarjeta' && (
        <form className="flex flex-col gap-3" autoComplete="off" onSubmit={(e) => { e.preventDefault(); insertar() }}>
          <h2 className="text-xl font-semibold">Inserta la tarjeta</h2>
          <label className="flex flex-col gap-1 text-sm">Código del cajero (8 caracteres)
            <input className={campo} value={codigoATM} onChange={(e) => setCodigoATM(e.target.value)} maxLength={8} autoComplete="off" />
          </label>
          <label className="flex flex-col gap-1 text-sm">Credencial del terminal
            <input className={campo} type="password" value={credencial} onChange={(e) => setCredencial(e.target.value)} autoComplete="off" />
          </label>
          <label className="flex flex-col gap-1 text-sm">Número de tarjeta (de prueba)
            <input className={campo} type="password" inputMode="numeric" value={pan} onChange={(e) => setPan(e.target.value.replace(/\D/g, '').slice(0, 19))} autoComplete="off" />
          </label>
          <p className="text-xs text-slate-400">Nada de esto se guarda: se descarta al expulsar la tarjeta o cerrar la pestaña.</p>
          <button type="submit" className={boton}>Insertar tarjeta</button>
        </form>
      )}

      {pantalla === 'pin' && (
        <>
          <EntradaNumerica etiqueta={`Ingresa tu PIN · tarjeta ${enmascararPan(pan)}`} valor={pin} maxLen={4} onCambio={setPin} onAceptar={iniciarSesion} ocultar deshabilitado={ocupado} />
          <button type="button" className={botonSec} onClick={() => salir()}>Cancelar y expulsar tarjeta</button>
        </>
      )}

      {pantalla === 'menu' && (
        <div className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">¿Qué deseas hacer?</h2>
          {cuentas.length > 1 && (
            <label className="flex flex-col gap-1 text-sm">Cuenta
              <select className={campo} value={idCuenta ?? ''} onChange={(e) => setIdCuenta(Number(e.target.value))}>
                {cuentas.map((c) => <option key={c.idCuenta} value={c.idCuenta}>{c.tipoCuenta} {c.numeroCuentaEnmascarado}</option>)}
              </select>
            </label>
          )}
          {cuentas.length === 1 && <p className="text-sm text-slate-300">Cuenta {cuenta?.tipoCuenta} {cuenta?.numeroCuentaEnmascarado}</p>}
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className={boton} disabled={ocupado} onClick={verSaldo}>Consultar saldo</button>
            <button type="button" className={boton} disabled={ocupado} onClick={() => { setError(null); setPantalla('retiro') }}>Retiro</button>
            <button type="button" className={boton} disabled={ocupado} onClick={() => { setError(null); setPantalla('transferencia') }}>Transferencia</button>
            <button type="button" className={boton} disabled={ocupado} onClick={verMovimientos}>Movimientos</button>
            <button type="button" className={boton} disabled={ocupado} onClick={() => { setError(null); setPaso('actual'); setPin(''); setPantalla('cambioPin') }}>Cambiar PIN</button>
            <button type="button" className={botonSec} onClick={() => salir()}>Expulsar tarjeta</button>
          </div>
        </div>
      )}

      {pantalla === 'retiro' && (
        <>
          <EntradaNumerica etiqueta="Monto a retirar (USD)" valor={monto} maxLen={5} onCambio={setMonto} onAceptar={hacerRetiro} dinero etiquetaAceptar="Retirar" deshabilitado={ocupado} />
          <button type="button" className={botonSec} onClick={volverMenu}>Volver al menú</button>
        </>
      )}

      {pantalla === 'transferencia' && (
        <>
          <label className="flex flex-col gap-1 text-sm">Cuenta destino
            <input className={campo} type="password" value={destino} onChange={(e) => setDestino(e.target.value)} maxLength={20} autoComplete="off" />
          </label>
          <EntradaNumerica etiqueta="Monto a transferir (USD)" valor={monto} maxLen={5} onCambio={setMonto} onAceptar={hacerTransferencia} dinero etiquetaAceptar="Transferir" deshabilitado={ocupado} />
          <button type="button" className={botonSec} onClick={volverMenu}>Volver al menú</button>
        </>
      )}

      {pantalla === 'movimientos' && (
        <div className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">Últimos movimientos</h2>
          {movimientos?.length === 0 && <Mensaje tipo="info">Esta cuenta no tiene movimientos.</Mensaje>}
          {!!movimientos?.length && (
            <table className="w-full text-sm">
              <caption className="sr-only">Últimos 10 movimientos de la cuenta</caption>
              <thead><tr className="text-left text-slate-300"><th scope="col">Fecha</th><th scope="col">Tipo</th><th scope="col" className="text-right">Monto</th><th scope="col" className="text-right">Saldo</th></tr></thead>
              <tbody>
                {movimientos.map((m) => (
                  <tr key={m.idMovimiento} className="border-t border-slate-600">
                    <td>{fechaHora(m.fechaHoraSistema)}</td><td>{etiquetaMovimiento(m.tipoTransaccion, m.tipoMovimiento)}</td>
                    <td className="text-right">{m.tipoMovimiento === 'D' ? '-' : '+'}{formatearMonto(m.monto)}</td><td className="text-right">{formatearMonto(m.saldoPosterior)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <button type="button" className={botonSec} onClick={volverMenu}>Volver al menú</button>
        </div>
      )}

      {pantalla === 'cambioPin' && (
        <>
          {sesion?.cambioPinRequerido && <Mensaje tipo="info">Tu PIN es temporal: debes cambiarlo para operar.</Mensaje>}
          {paso === 'actual' && <EntradaNumerica etiqueta="PIN actual" valor={pin} maxLen={4} onCambio={setPin} onAceptar={hacerCambioPin} ocultar etiquetaAceptar="Siguiente" deshabilitado={ocupado} />}
          {paso === 'nuevo' && <EntradaNumerica etiqueta="PIN nuevo (4 dígitos, no repetido ni secuencia)" valor={pinNuevo} maxLen={4} onCambio={setPinNuevo} onAceptar={hacerCambioPin} ocultar etiquetaAceptar="Siguiente" deshabilitado={ocupado} />}
          {paso === 'confirmar' && <EntradaNumerica etiqueta="Confirma el PIN nuevo" valor={monto} maxLen={4} onCambio={setMonto} onAceptar={hacerCambioPin} ocultar etiquetaAceptar="Cambiar PIN" deshabilitado={ocupado} />}
          <button type="button" className={botonSec} onClick={() => (sesion?.cambioPinRequerido ? salir() : volverMenu())}>Cancelar</button>
        </>
      )}

      {pantalla === 'recibo' && recibo && (
        <div className="flex flex-col gap-3">
          <div className="rounded-lg bg-white p-4 font-mono text-sm text-slate-900" aria-label="Recibo">
            <h2 className="mb-2 text-center text-base font-bold uppercase">{recibo.titulo}</h2>
            <dl className="flex flex-col gap-1">
              {recibo.lineas.map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt>{k}</dt><dd className="text-right">{v}</dd></div>)}
            </dl>
          </div>
          <button type="button" className={boton} onClick={volverMenu}>Otra operación</button>
          <button type="button" className={botonSec} onClick={() => salir()}>Expulsar tarjeta</button>
        </div>
      )}
      {ocupado && <p role="status" className="text-center text-sm text-slate-300">Procesando…</p>}
    </Marco>
  )
}

function Marco({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-svh bg-slate-950 p-4 text-white">
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        <Link to="/atm" className="inline-flex w-fit items-center gap-1 text-sm text-sky-300 underline-offset-4 hover:underline"><ArrowLeft className="size-4" aria-hidden />Volver al panel de ATM</Link>
        <h1 className="text-2xl font-bold">Simulador de ATM</h1>
        <nav aria-label="Seguimiento del terminal" className="flex flex-wrap gap-3 text-sm">
          <Link to="/atm?vista=movimientos" className="rounded-lg border border-slate-500 px-3 py-1.5 text-sky-300 hover:bg-slate-800">Ver movimientos y reversos del terminal</Link>
          <Link to="/atm?vista=cuadres" className="rounded-lg border border-slate-500 px-3 py-1.5 text-sky-300 hover:bg-slate-800">Ver cuadres del terminal</Link>
        </nav>
        <p className="rounded-lg border border-amber-400 bg-amber-950 px-3 py-2 text-sm text-amber-100">Entorno de pruebas: usa tarjetas y credenciales de desarrollo. Las operaciones son reales sobre la base de desarrollo.</p>
        <section aria-label="Pantalla del cajero" className="flex flex-col gap-4 rounded-2xl border-4 border-slate-600 bg-slate-800 p-5">{children}</section>
      </div>
    </main>
  )
}
