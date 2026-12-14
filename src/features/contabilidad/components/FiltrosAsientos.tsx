import { useState, type FormEvent, type ReactNode } from 'react'

import { cn } from '@/shared/lib'
import { Button, Label } from '@/shared/ui'
import { useAgencias } from '@/features/catalogos'
import { ASIENTOS_RANGO_MAX_DIAS, ESTADOS_ASIENTO, ORIGENES_ASIENTO } from '@/features/contabilidad/api/asientos.contract'
import { RangoFechasLibro } from '@/features/contabilidad/components/CamposLibros'
import {
  etiquetaAgencia,
  etiquetaEstadoAsiento,
  etiquetaOrigenAsiento,
  filtrosAsientosIniciales,
  type FiltrosAsientos as Filtros,
} from '@/features/contabilidad/lib/asientos'
import { validarRango } from '@/features/contabilidad/lib/libros'

/* Mismo estilo de campo que los demás filtros; los selects son nativos */
const campoClassName =
  'h-[52px] rounded-xl border-border bg-field px-4 text-base md:text-base placeholder:text-muted-foreground/80 dark:bg-field'

const selectClassName = cn(
  campoClassName,
  'w-full border text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:scheme-dark',
)

function Campo({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5">
      <Label htmlFor={id} className="text-[15px] font-semibold text-heading">
        {label}
      </Label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

interface FiltrosAsientosProps {
  consultando: boolean
  bloquearAgencia?: boolean
  agenciaFija?: string
  permitirTodas?: boolean
  agenciaInicial?: string
  onConsultar: (filtros: Filtros) => void
}

/** Filtros combinables de CON-04: se aplican al cambiar, con un rango de fechas válido. */
export function FiltrosAsientos({ consultando, onConsultar, bloquearAgencia = false, agenciaFija, permitirTodas = true, agenciaInicial }: FiltrosAsientosProps) {
  const [borrador, setBorrador] = useState<Filtros>(() => filtrosAsientosIniciales())
  const errores = validarRango(borrador.fechaDesde, borrador.fechaHasta, ASIENTOS_RANGO_MAX_DIAS)
  const agencias = useAgencias()

  const consultar = (filtros: Filtros) => {
    if (Object.keys(validarRango(filtros.fechaDesde, filtros.fechaHasta, ASIENTOS_RANGO_MAX_DIAS)).length > 0) return
    onConsultar(bloquearAgencia ? { ...filtros, idAgencia: agenciaFija ?? "" } : filtros)
  }

  const aplicar = (cambios: Partial<Filtros>) => {
    const siguientes = { ...borrador, ...cambios }
    setBorrador(siguientes)
    consultar(siguientes)
  }

  const cambiar = (campo: keyof Filtros) => (valor: string) => aplicar({ [campo]: valor })

  const enviar = (evento: FormEvent) => {
    evento.preventDefault()
    consultar(borrador)
  }

  const limpiar = () => {
    const iniciales = filtrosAsientosIniciales()
    setBorrador(iniciales)
    consultar(iniciales)
  }

  return (
    <form onSubmit={enviar} noValidate aria-label="Filtros de asientos" className="flex flex-col gap-5">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <div className="grid gap-5 sm:col-span-2 lg:col-span-3 lg:grid-cols-2">
          <RangoFechasLibro prefijo="asientos" rango={borrador} errores={errores} onCambiar={({ fechaDesde, fechaHasta }) => aplicar({ fechaDesde, fechaHasta })} />
        </div>

        <Campo id="agencia-asiento" label="Agencia" error={agencias.isError ? 'No pudimos cargar las agencias.' : undefined}>
          <select
            id="agencia-asiento"
            className={selectClassName}
            disabled={bloquearAgencia}
            value={bloquearAgencia ? agenciaFija ?? "" : borrador.idAgencia || (!permitirTodas ? agenciaInicial ?? "" : "")}
            onChange={(evento) => cambiar('idAgencia')(evento.target.value)}
          >
            {!bloquearAgencia && permitirTodas && <option value="">Todas</option>}
            {bloquearAgencia && !agenciaFija && <option value="">Verificando agencia...</option>}
            {bloquearAgencia && agenciaFija && !agencias.data.some((a) => a.idAgencia === agenciaFija) && <option value={agenciaFija}>{agenciaFija}</option>}
            {agencias.data.filter((agencia) => !bloquearAgencia || agencia.idAgencia === agenciaFija).map((agencia) => (
              <option key={agencia.idAgencia} value={agencia.idAgencia}>
                {etiquetaAgencia(agencia)}
              </option>
            ))}
          </select>
          {bloquearAgencia && <p className="text-sm text-muted-foreground">Agencia definida por su contexto operativo.</p>}
        </Campo>

        <Campo id="origen-asiento" label="Origen">
          <select
            id="origen-asiento"
            className={selectClassName}
            value={borrador.origen}
            onChange={(evento) => cambiar('origen')(evento.target.value)}
          >
            <option value="">Todos</option>
            {ORIGENES_ASIENTO.map((origen) => (
              <option key={origen} value={origen}>
                {etiquetaOrigenAsiento(origen)}
              </option>
            ))}
          </select>
        </Campo>

        <Campo id="estado-asiento" label="Estado">
          <select
            id="estado-asiento"
            className={selectClassName}
            value={borrador.estado}
            onChange={(evento) => cambiar('estado')(evento.target.value)}
          >
            <option value="">Todos</option>
            {ESTADOS_ASIENTO.map((estado) => (
              <option key={estado} value={estado}>
                {etiquetaEstadoAsiento(estado)}
              </option>
            ))}
          </select>
        </Campo>
      </div>

      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="outline" onClick={limpiar} className="h-[52px] rounded-xl px-6 text-base">
          Limpiar filtros
        </Button>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {consultando ? 'Actualizando resultados…' : 'La lista se actualiza al cambiar un filtro.'}
      </p>
    </form>
  )
}
