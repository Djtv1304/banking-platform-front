import { useEffect, useRef, useState } from 'react'
import { Outlet } from 'react-router'
import { Clock3, ContactRound, Eye, Search, TriangleAlert } from 'lucide-react'
import { useAuthStore } from '@/features/auth'
import { ApiError } from '@/shared/api'
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, Input } from '@/shared/ui'
import { useJornadaActual } from '@/features/caja/hooks/useCaja'
import { formatearMonto } from '@/features/caja/lib/formato'
import { consultarFicha, finalizarFicha, pedirReto, revelarCampo, type Campo, type Ficha, type Reto } from '@/features/caja/api/ficha'

export function AtencionVentanilla() {
  const user = useAuthStore(s => s.status === 'authenticated' ? s.user : null)
  const { data: jornada, isError } = useJornadaActual(!!user)
  const permisos = user?.autorizacion?.funciones
  const consultar = !permisos || ['clientes.consultar', 'cuentas.consultar', 'cuentas.verSaldo'].every(p => permisos.includes(p))
  const revelar = permisos ? permisos.includes('clientes.verSensible') : !!user?.roles.some(r => ['ADMIN', 'SUPERVISOR', 'ASESOR'].includes(r))
  return <>
    {!isError && consultar && user?.roles.includes('CAJERO') && jornada?.estado === 'ABIERTA' && jornada.idAgencia === user.idAgencia &&
      <Panel key={JSON.stringify([user.idOrganizacion, user.idUsuario, user.idAgencia, jornada.idJornadaCaja, user.autorizacion?.version, revelar])} revelar={revelar} />}
    <Outlet />
  </>
}

function duracion(ms: number) {
  const segundos = Math.floor(ms / 1000)
  return [Math.floor(segundos / 60), segundos % 60].map(n => String(n).padStart(2, '0')).join(':')
}

function Reloj({ inicio }: { inicio: number }) {
  const [tiempo, cambiar] = useState('00:00')
  useEffect(() => {
    const actualizar = () => cambiar(duracion(performance.now() - inicio))
    actualizar()
    const id = setInterval(actualizar, 1000)
    return () => clearInterval(id)
  }, [inicio])
  return <span role="timer" className="inline-flex items-center gap-1 text-sm tabular-nums"><Clock3 size={15} />{tiempo}</span>
}

function Identificador({ valor, campo, revelar }: { valor: string; campo: Campo; revelar: boolean }) {
  const [reto, cambiarReto] = useState<Reto>()
  const [visible, mostrar] = useState<string>()
  const [espera, esperar] = useState(false)
  const [error, fallar] = useState(false)
  const solicitud = useRef<AbortController | null>(null)
  useEffect(() => () => solicitud.current?.abort(), [])
  useEffect(() => {
    if (!visible) return
    const id = setTimeout(() => mostrar(undefined), 15000)
    return () => clearTimeout(id)
  }, [visible])

  async function verificar(codigo?: string) {
    const control = new AbortController()
    solicitud.current = control
    esperar(true)
    fallar(false)
    try {
      if (reto && codigo) {
        cambiarReto(undefined)
        mostrar((await revelarCampo(campo, reto, codigo, control.signal)).valor)
      } else cambiarReto(await pedirReto(campo, control.signal))
    } catch {
      fallar(true)
    } finally {
      esperar(false)
    }
  }

  return <div className="flex flex-wrap items-center gap-2 text-sm tabular-nums">
    {visible ?? valor}
    {revelar && !reto && <Button size="sm" variant="ghost" disabled={espera}
      aria-label={visible ? 'Ocultar dato' : campo.campo === 'identificacion' ? 'Ver identificación' : 'Ver cuenta ' + (campo.indice + 1)}
      onClick={() => visible ? mostrar(undefined) : void verificar()}>
      <Eye aria-hidden />{visible ? 'Ocultar' : espera ? 'Verificando…' : 'Ver'}
    </Button>}
    {reto && <form className="flex w-full flex-wrap gap-2" autoComplete="off" onSubmit={e => {
      e.preventDefault()
      void verificar(String(new FormData(e.currentTarget).get('codigo')))
    }}>
      <label className="w-full">Código de la app de autenticación
        <Input name="codigo" type="password" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="off" />
      </label>
      <Button size="sm">Verificar</Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => cambiarReto(undefined)}>Cancelar</Button>
    </form>}
    {error && <p role="alert">No se pudo verificar. Solicita otro código.</p>}
  </div>
}

function Alertas({ lista }: { lista: string[] }) {
  return lista.map((a, i) => <p key={i} className="flex items-center gap-2 rounded-lg bg-muted p-2 text-sm">
    <TriangleAlert size={16} aria-hidden />{a === 'SALDO_RETENIDO' ? 'Saldo retenido' : a === 'CLIENTE_NO_ACTIVO' ? 'Cliente inactivo' : a.replaceAll('_', ' ').toLowerCase()}
  </p>)
}

function Resumen({ ficha, revelar }: { ficha: Ficha; revelar: boolean }) {
  const { idAtencion } = ficha
  return <>
    <section>
      <h3 className="text-lg font-semibold">{ficha.nombre}</h3>
      <Identificador valor={ficha.identificacion} campo={{ idAtencion, campo: 'identificacion' }} revelar={revelar} />
      <div className="mt-3 grid grid-cols-2 gap-3">
        {([['Foto', ficha.fotoPng], ['Firma', ficha.firmaPng]] as const).map(([tipo, png]) => png &&
          <figure key={tipo} className="text-center text-xs text-muted-foreground">
            <img className="mb-1 w-full rounded-xl border bg-white object-contain" width="160" height="96" draggable={false} alt={tipo + ' sintética'} src={'data:image/png;base64,' + png} />
            {tipo} de prueba
          </figure>)}
      </div>
    </section>
    <Alertas lista={ficha.alertas} />
    <section className="space-y-3">
      <h3 className="font-semibold">Cuentas ({ficha.cuentas.length})</h3>
      {ficha.cuentas.map((c, indice) => <article key={indice} className="space-y-3 rounded-xl border p-4">
        <div>
          <div className="flex flex-wrap justify-between gap-1"><strong>{c.tipoCuenta}</strong><span className="text-muted-foreground">{c.estado}</span></div>
          <Identificador valor={c.numeroCuenta} campo={{ idAtencion, campo: 'numeroCuenta', indice }} revelar={revelar} />
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-2 tabular-nums">
          <dt>Saldo</dt><dd className="text-right">{formatearMonto(c.saldo)}</dd>
          <dt>Retenido</dt><dd className="text-right">{formatearMonto(c.saldoRetenido)}</dd>
          <dt className="font-semibold text-link">Disponible</dt><dd className="text-right font-semibold text-link">{formatearMonto(c.saldoDisponible)}</dd>
        </dl>
        <Alertas lista={c.alertas} />
      </article>)}
    </section>
  </>
}

function Panel({ revelar }: { revelar: boolean }) {
  const [abierto, abrir] = useState(false)
  const [cuenta, porCuenta] = useState(false)
  const [actual, cambiar] = useState<{ ficha: Ficha; inicio: number }>()
  const [pendiente, cerrar] = useState<string>()
  const [ocupado, esperar] = useState(false)
  const [aviso, informar] = useState('')
  const solicitud = useRef<AbortController | null>(null)
  useEffect(() => () => solicitud.current?.abort(), [])

  async function procesar(clave?: string) {
    if (ocupado) return
    const control = new AbortController()
    solicitud.current = control
    esperar(true)
    informar('')
    const id = actual?.ficha.idAtencion ?? pendiente
    try {
      if (id) {
        cambiar(undefined)
        cerrar(id)
        const fin = await finalizarFicha(id, control.signal)
        cerrar(undefined)
        informar('Atención finalizada en ' + duracion(fin.duracionMs))
        abrir(false)
      } else if (clave) {
        const ficha = await consultarFicha(cuenta ? { numeroCuenta: clave } : { cedula: clave }, control.signal)
        cambiar({ ficha, inicio: performance.now() })
      }
    } catch (error) {
      const status = error instanceof ApiError ? error.status : undefined
      if (id && [403, 404, 409].includes(status ?? 0)) cerrar(undefined)
      informar(id ? 'No se pudo confirmar el cierre.' : status === 404 ? 'No se encontró un cliente. Revisa el dato.' :
        status === 403 ? 'Sin permiso para consultar la ficha.' : 'No se pudo consultar. Inténtalo de nuevo.')
    } finally {
      esperar(false)
    }
  }

  return <div className="mb-3 flex flex-wrap items-center justify-end gap-3">
    {!abierto && aviso && <span role="status" className="text-sm">{aviso}</span>}
    <Dialog open={abierto} onOpenChange={v => { abrir(v); if (v && !pendiente) informar('') }}>
      <DialogTrigger asChild>
        <Button variant="outline" className="text-link"><ContactRound />Ficha del cliente {actual && <Reloj inicio={actual.inicio} />}</Button>
      </DialogTrigger>
      <DialogContent className="top-0 right-0 left-auto flex h-dvh max-w-full translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0 sm:max-w-md">
        <header className="border-b p-5 pr-12">
          <DialogTitle>Ficha del cliente</DialogTitle>
          <DialogDescription className="mt-1">{actual ? 'Consulta de ventanilla' : pendiente ? 'Cierre de atención' : 'Busca al cliente para iniciar la atención.'}</DialogDescription>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-5 wrap-anywhere">
          {!actual && !pendiente && <form autoComplete="off" className="space-y-4" onSubmit={e => {
            e.preventDefault()
            const clave = String(new FormData(e.currentTarget).get('clave'))
            e.currentTarget.reset()
            void procesar(clave)
          }}>
            <div className="flex gap-2">
              {['Cédula', 'Número de cuenta'].map((tipo, i) => <Button key={tipo} type="button" disabled={ocupado} aria-pressed={cuenta === !!i}
                variant={cuenta === !!i ? 'default' : 'outline'} onClick={() => { porCuenta(!!i); informar('') }}>{tipo}</Button>)}
            </div>
            <label className="block font-medium">{cuenta ? 'Número de cuenta' : 'Cédula'}
              <Input key={String(cuenta)} className="mt-2" name="clave" required disabled={ocupado} autoComplete="off" spellCheck={false}
                inputMode={cuenta ? 'text' : 'numeric'} maxLength={cuenta ? 20 : 10} pattern={cuenta ? '[A-Za-z0-9\\x2d]{1,20}' : '[0-9]{10}'}
                placeholder={cuenta ? 'Hasta 20 caracteres' : '10 dígitos'} />
            </label>
            <Button className="w-full" disabled={ocupado}><Search />{ocupado ? 'Buscando…' : 'Buscar cliente'}</Button>
          </form>}
          {abierto && aviso && <p role="status">{aviso}</p>}
          {actual && abierto && <Resumen ficha={actual.ficha} revelar={revelar} />}
        </div>
        {(actual || pendiente) && <footer className="flex flex-wrap items-center justify-between gap-2 border-t p-4">
          {actual && <Reloj inicio={actual.inicio} />}
          <Button disabled={ocupado} onClick={() => void procesar()}>{ocupado ? 'Finalizando…' : pendiente ? 'Reintentar cierre' : 'Finalizar atención'}</Button>
        </footer>}
      </DialogContent>
    </Dialog>
  </div>
}
