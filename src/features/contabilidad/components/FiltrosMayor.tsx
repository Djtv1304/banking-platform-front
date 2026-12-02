import { useId, useMemo, useState, type FormEvent } from 'react'

import { Button, Input } from '@/shared/ui'
import type { CuentaContable } from '@/features/contabilidad/api/contabilidad.contract'
import { MAYOR_RANGO_MAX_DIAS } from '@/features/contabilidad/api/libros.contract'
import { CampoLibro, campoLibroClassName, RangoFechasLibro, SelectAgenciaLibro, type Rango } from '@/features/contabilidad/components/CamposLibros'
import { cuentaDeTexto, indiceDeCuentas, opcionCuenta } from '@/features/contabilidad/lib/grilla-asiento'
import { agenciaDeLibro, rangoMesActual, validarRango, type AgenciaLibroProps, type ErroresRango } from '@/features/contabilidad/lib/libros'

export interface ConsultaMayor {
  cuenta: CuentaContable
  fechaDesde: string
  fechaHasta: string
  idAgencia: string
}

interface FiltrosMayorProps extends AgenciaLibroProps {
  plan: readonly CuentaContable[]
  consultando: boolean
  /** Código de la cuenta que llega desde el plan de cuentas o el balance (?cuenta=) */
  cuentaInicial?: string
  /** Rango que llega desde el balance (?desde=&hasta=) */
  rangoInicial?: Rango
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
  rangoInicial,
  onConsultar,
  ...agencia
}: FiltrosMayorProps) {
  const indice = useMemo(() => indiceDeCuentas(plan), [plan])
  const opciones = useMemo(() => [...plan].sort((a, b) => a.codigoCuenta.localeCompare(b.codigoCuenta)), [plan])
  const inicial = cuentaInicial ? indice.get(cuentaInicial) : undefined
  const [cuenta, setCuenta] = useState(inicial ? opcionCuenta(inicial) : cuentaInicial ?? '')
  const [rango, setRango] = useState(() => rangoInicial ?? rangoMesActual())
  const [idAgencia, setIdAgencia] = useState('')
  const [errores, setErrores] = useState<Errores>({})
  const listaId = useId()

  const agenciaElegida = agenciaDeLibro(idAgencia, agencia)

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
          <CampoLibro id="cuenta-mayor" label="Cuenta" error={errores.cuenta} ayuda="Si es de grupo, el mayor incluye todas sus subcuentas.">
            <Input
              id="cuenta-mayor"
              list={listaId}
              value={cuenta}
              onChange={evento => setCuenta(evento.target.value)}
              placeholder="Código o nombre, por ejemplo 110105"
              autoComplete="off"
              aria-invalid={!!errores.cuenta}
              aria-describedby={errores.cuenta ? 'cuenta-mayor-error' : undefined}
              className={campoLibroClassName}
            />
          </CampoLibro>
        </div>

        <RangoFechasLibro prefijo="mayor" rango={rango} errores={errores} onCambiar={setRango} />

        <div className="sm:col-span-2">
          <SelectAgenciaLibro id="agencia-mayor" valor={agenciaElegida} onCambiar={setIdAgencia} {...agencia} />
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
