import { useId, useMemo, useState, type FormEvent, type ReactNode } from 'react'

import { cn } from '@/shared/lib'
import { Button, FechaInput, Input, Label } from '@/shared/ui'
import { useAgencias } from '@/features/catalogos'
import type { CuentaContable } from '@/features/contabilidad/api/contabilidad.contract'
import { MAYOR_RANGO_MAX_DIAS } from '@/features/contabilidad/api/libros.contract'
import { etiquetaAgencia } from '@/features/contabilidad/lib/asientos'
import { cuentaDeTexto, indiceDeCuentas, opcionCuenta } from '@/features/contabilidad/lib/grilla-asiento'
import { rangoMesActual, validarRango, type ErroresRango } from '@/features/contabilidad/lib/libros'

const campoClassName =
  'h-[52px] rounded-xl border-border bg-field px-4 text-base md:text-base placeholder:text-muted-foreground/80 dark:bg-field'

const selectClassName = cn(
  campoClassName,
  'w-full border text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:scheme-dark',
)

function Campo({ id, label, error, ayuda, children }: { id: string; label: string; error?: string; ayuda?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <Label htmlFor={id} className="text-[15px] font-semibold text-heading">
        {label}
      </Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">{error}</p>
      ) : (
        ayuda && <p className="text-sm text-muted-foreground">{ayuda}</p>
      )}
    </div>
  )
}

export interface ConsultaMayor {
  cuenta: CuentaContable
  fechaDesde: string
  fechaHasta: string
  idAgencia: string
}

interface FiltrosMayorProps {
  plan: readonly CuentaContable[]
  consultando: boolean
  /** Código de la cuenta que llega desde el plan de cuentas (?cuenta=) */
  cuentaInicial?: string
  bloquearAgencia?: boolean
  agenciaFija?: string
  permitirTodas?: boolean
  agenciaInicial?: string
  onConsultar: (consulta: ConsultaMayor) => void
}

interface Errores extends ErroresRango {
  cuenta?: string
}

/** E4-02 · Cuenta, rango (hasta 93 días) y agencia del libro mayor */
export function FiltrosMayor({
  plan,
  consultando,
  cuentaInicial,
  bloquearAgencia = false,
  agenciaFija,
  permitirTodas = true,
  agenciaInicial,
  onConsultar,
}: FiltrosMayorProps) {
  const indice = useMemo(() => indiceDeCuentas(plan), [plan])
  const opciones = useMemo(() => [...plan].sort((a, b) => a.codigoCuenta.localeCompare(b.codigoCuenta)), [plan])
  const inicial = cuentaInicial ? indice.get(cuentaInicial) : undefined
  const [cuenta, setCuenta] = useState(inicial ? opcionCuenta(inicial) : cuentaInicial ?? '')
  const [rango, setRango] = useState(rangoMesActual)
  const [idAgencia, setIdAgencia] = useState('')
  const [errores, setErrores] = useState<Errores>({})
  const agencias = useAgencias()
  const listaId = useId()

  const agenciaElegida = bloquearAgencia ? agenciaFija ?? '' : idAgencia || (!permitirTodas ? agenciaInicial ?? '' : '')

  const enviar = (evento: FormEvent) => {
    evento.preventDefault()
    const elegida = cuentaDeTexto(cuenta, indice)
    const nuevos: Errores = {
      ...validarRango(rango.fechaDesde, rango.fechaHasta, MAYOR_RANGO_MAX_DIAS),
      ...(!cuenta.trim() ? { cuenta: 'Elige la cuenta.' } : !elegida ? { cuenta: 'Esa cuenta no está en el plan. Escribe su código o elígela de la lista.' } : {}),
    }
    setErrores(nuevos)
    if (!elegida || Object.keys(nuevos).length > 0) return
    onConsultar({ cuenta: elegida, ...rango, idAgencia: agenciaElegida })
  }

  return (
    <form onSubmit={enviar} noValidate aria-label="Consulta del libro mayor" className="flex flex-col gap-5">
      <datalist id={listaId}>
        {opciones.map(c => (
          <option key={c.idCuentaContable} value={opcionCuenta(c)} />
        ))}
      </datalist>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2 lg:col-span-4">
          <Campo id="cuenta-mayor" label="Cuenta" error={errores.cuenta} ayuda="Si es de grupo, el mayor incluye todas sus subcuentas.">
            <Input
              id="cuenta-mayor"
              list={listaId}
              value={cuenta}
              onChange={evento => setCuenta(evento.target.value)}
              placeholder="Código o nombre, por ejemplo 110105"
              autoComplete="off"
              aria-invalid={!!errores.cuenta}
              aria-describedby={errores.cuenta ? 'cuenta-mayor-error' : undefined}
              className={campoClassName}
            />
          </Campo>
        </div>

        <div className="flex min-w-0 flex-col gap-2.5">
          <FechaInput
            id="desde-mayor"
            label="Desde"
            value={rango.fechaDesde}
            onChange={valor => setRango(actual => ({ ...actual, fechaDesde: valor }))}
            onBlur={() => {}}
            inputClassName={campoClassName}
            invalid={!!errores.fechaDesde}
            errorId={errores.fechaDesde ? 'desde-mayor-error' : undefined}
          />
          {errores.fechaDesde && <p id="desde-mayor-error" className="text-sm text-destructive">{errores.fechaDesde}</p>}
        </div>

        <div className="flex min-w-0 flex-col gap-2.5">
          <FechaInput
            id="hasta-mayor"
            label="Hasta"
            value={rango.fechaHasta}
            onChange={valor => setRango(actual => ({ ...actual, fechaHasta: valor }))}
            onBlur={() => {}}
            inputClassName={campoClassName}
            invalid={!!errores.fechaHasta}
            errorId={errores.fechaHasta ? 'hasta-mayor-error' : undefined}
          />
          {errores.fechaHasta && <p id="hasta-mayor-error" className="text-sm text-destructive">{errores.fechaHasta}</p>}
        </div>

        <div className="sm:col-span-2">
          <Campo id="agencia-mayor" label="Agencia" error={agencias.isError ? 'No pudimos cargar las agencias.' : undefined}>
            <select
              id="agencia-mayor"
              className={selectClassName}
              disabled={bloquearAgencia}
              value={agenciaElegida}
              onChange={evento => setIdAgencia(evento.target.value)}
            >
              {!bloquearAgencia && permitirTodas && <option value="">Todas</option>}
              {bloquearAgencia && agenciaFija && !agencias.data.some(a => a.idAgencia === agenciaFija) && <option value={agenciaFija}>{agenciaFija}</option>}
              {agencias.data.filter(a => !bloquearAgencia || a.idAgencia === agenciaFija).map(a => (
                <option key={a.idAgencia} value={a.idAgencia}>
                  {etiquetaAgencia(a)}
                </option>
              ))}
            </select>
          </Campo>
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={consultando} className="h-[52px] rounded-xl px-6 text-base">
          {consultando ? 'Consultando…' : 'Consultar'}
        </Button>
      </div>
    </form>
  )
}
