import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useId, useMemo, type ReactNode } from 'react'

import { FechaInput, Input, Label } from '@/shared/ui'
import { useAgencias } from '@/features/catalogos'
import type { CuentaContable } from '@/features/contabilidad/api/contabilidad.contract'
import { etiquetaAgencia } from '@/features/contabilidad/lib/asientos'
import { importeLibro } from '@/features/contabilidad/lib/localizacion-libros'
import { opcionCuenta } from '@/features/contabilidad/lib/grilla-asiento'
import type { AgenciaLibroProps, ErroresRango } from '@/features/contabilidad/lib/libros'

/* E4-02 · Piezas comunes de las consultas del mayor y del balance */

export const campoLibroClassName =
  'h-[52px] rounded-xl border-border bg-field px-4 text-base md:text-base placeholder:text-muted-foreground/80 dark:bg-field'

export const selectLibroClassName =
  'h-[52px] w-full rounded-xl border border-border bg-field px-4 text-base text-foreground outline-none transition-colors md:text-base focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-field dark:scheme-dark'

export function CampoLibro({ id, label, error, ayuda, children }: { id: string; label: string; error?: string; ayuda?: string; children: ReactNode }) {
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

interface CuentaLibroProps {
  id: string
  label: string
  plan: readonly CuentaContable[]
  valor: string
  onCambiar: (texto: string) => void
  error?: string
  ayuda?: string
  disabled?: boolean
}

/** Cuenta del plan: se escribe el código o se elige de la lista */
export function CuentaLibro({ id, label, plan, valor, onCambiar, error, ayuda, disabled }: CuentaLibroProps) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const listaId = useId()
  const opciones = useMemo(() => [...plan].sort((a, b) => a.codigoCuenta.localeCompare(b.codigoCuenta)), [plan])
  return (
    <CampoLibro id={id} label={label} error={error && traducir(error)} ayuda={ayuda && traducir(ayuda)}>
      <datalist id={listaId}>
        {opciones.map(c => (
          <option key={c.idCuentaContable} value={opcionCuenta(c)} />
        ))}
      </datalist>
      <Input
        id={id}
        list={listaId}
        value={valor}
        onChange={evento => onCambiar(evento.target.value)}
        placeholder={t("Código o nombre, por ejemplo 110105")}
        autoComplete="off"
        disabled={disabled}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        className={campoLibroClassName}
      />
    </CampoLibro>
  )
}

export interface Rango {
  fechaDesde: string
  fechaHasta: string
}

/** Desde y Hasta, cada uno con su error debajo */
export function RangoFechasLibro({ prefijo, rango, errores, onCambiar }: { prefijo: string; rango: Rango; errores: ErroresRango; onCambiar: (rango: Rango) => void }) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const mensajeError = (mensaje: string) => {
    const rango = /^El rango no puede pasar de (\d+) días; este tiene (\d+)\.$/.exec(mensaje)
    return rango ? t('El rango no puede pasar de {maximo} días; este tiene {dias}.', { maximo: rango[1], dias: rango[2] }) : tKnown(mensaje)
  }
  const fecha = (campo: keyof Rango, label: string) => {
    const id = `${campo === 'fechaDesde' ? 'desde' : 'hasta'}-${prefijo}`
    return (
      <div className="flex min-w-0 flex-col gap-2.5">
        <FechaInput soloDigitos
          id={id}
          label={label}
          value={rango[campo]}
          onChange={valor => onCambiar({ ...rango, [campo]: valor })}
          onBlur={() => {}}
          inputClassName={campoLibroClassName}
          invalid={!!errores[campo]}
          errorId={errores[campo] ? `${id}-error` : undefined}
        />
        {errores[campo] && <p id={`${id}-error`} className="text-sm text-destructive">{mensajeError(errores[campo])}</p>}
      </div>
    )
  }
  return (
    <>
      {fecha('fechaDesde', t('Desde'))}
      {fecha('fechaHasta', t('Hasta'))}
    </>
  )
}

export function SelectAgenciaLibro({ id, valor, onCambiar, bloquearAgencia = false, agenciaFija, permitirTodas = true }: AgenciaLibroProps & { id: string; valor: string; onCambiar: (idAgencia: string) => void }) {
  const t = useTranslate()
  const agencias = useAgencias()
  return (
    <CampoLibro id={id} label={t('Agencia')} error={agencias.isError ? t('No pudimos cargar las agencias.') : undefined}>
      <select id={id} className={selectLibroClassName} disabled={bloquearAgencia} value={valor} onChange={evento => onCambiar(evento.target.value)}>
        {!bloquearAgencia && permitirTodas && <option value="">{t('Todas')}</option>}
        {bloquearAgencia && agenciaFija && !agencias.data.some(a => a.idAgencia === agenciaFija) && <option value={agenciaFija}>{agenciaFija}</option>}
        {agencias.data.filter(a => !bloquearAgencia || a.idAgencia === agenciaFija).map(a => (
          <option key={a.idAgencia} value={a.idAgencia}>
            {etiquetaAgencia(a)}
          </option>
        ))}
      </select>
    </CampoLibro>
  )
}

export function CifraLibro({ titulo, valor, destacada = false }: { titulo: string; valor: number; destacada?: boolean }) {
  const language = useLanguage()
  return (
    <div className="rounded-2xl border border-border bg-background/40 p-4">
      <dt className="text-sm text-muted-foreground">{titulo}</dt>
      <dd className={destacada ? 'mt-1 text-2xl font-bold text-heading tabular-nums' : 'mt-1 text-xl font-semibold text-heading tabular-nums'}>
        {importeLibro(language, valor)}
      </dd>
    </div>
  )
}
