import { useTranslate } from '@/shared/i18n/use-translate'
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'

import { cn } from '@/shared/lib'
import { Button, Input, Label, MontoInput } from '@/shared/ui'
import { useAgencias } from '@/features/catalogos'
import { ESTADOS_ASIENTO, NUMERO_ASIENTO_MAXIMO, ORIGENES_ASIENTO } from '@/features/contabilidad/api/asientos.contract'
import type { CuentaContable } from '@/features/contabilidad/api/contabilidad.contract'
import { CuentaLibro, RangoFechasLibro } from '@/features/contabilidad/components/CamposLibros'
import { usePlanCuentas } from '@/features/contabilidad/hooks/usePlanCuentas'
import {
  etiquetaAgencia,
  etiquetaEstadoAsiento,
  etiquetaOrigenAsiento,
  filtrosAsientosIniciales,
  type FiltrosAsientos as Filtros,
} from '@/features/contabilidad/lib/asientos'
import {
  borradorAsientosInicial,
  leerFiltrosAsientos,
  type BorradorAsientos,
  type ErroresFiltrosAsientos,
} from '@/features/contabilidad/lib/filtros-asientos'
import { cuentaDeTexto, indiceDeCuentas, opcionCuenta } from '@/features/contabilidad/lib/grilla-asiento'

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

const PLAN_VACIO: readonly CuentaContable[] = []

/**
 * Filtros combinables de CON-04. Fechas y listas se aplican al cambiar; lo que se escribe
 * (cuenta, número y montos), con «Consultar», Enter o al elegir la cuenta de la lista.
 */
export function FiltrosAsientos({ consultando, onConsultar, bloquearAgencia = false, agenciaFija, permitirTodas = true, agenciaInicial }: FiltrosAsientosProps) {
  const t = useTranslate()
  const [borrador, setBorrador] = useState(() => borradorAsientosInicial())
  const [aplicados, setAplicados] = useState<Filtros>(() => filtrosAsientosIniciales())
  // Los errores de lo escrito salen al consultar, no a media palabra
  const [revisado, setRevisado] = useState(false)
  const agencias = useAgencias()
  const planCuentas = usePlanCuentas()
  const plan = planCuentas.data ?? PLAN_VACIO
  const indice = useMemo(() => indiceDeCuentas(plan), [plan])

  const { filtros, errores, cuenta } = leerFiltrosAsientos(borrador, indice)
  const visibles: ErroresFiltrosAsientos = revisado ? errores : { fechaDesde: errores.fechaDesde, fechaHasta: errores.fechaHasta }
  const hayErrorVisible = Object.values(visibles).some(Boolean)
  const porAplicar = !hayErrorVisible && JSON.stringify(filtros) !== JSON.stringify(aplicados)

  const consultar = (siguiente: BorradorAsientos) => {
    const lectura = leerFiltrosAsientos(siguiente, indice)
    const valido = Object.keys(lectura.errores).length === 0
    setRevisado(!valido)
    if (!valido) return
    setAplicados(lectura.filtros)
    onConsultar(bloquearAgencia ? { ...lectura.filtros, idAgencia: agenciaFija ?? '' } : lectura.filtros)
  }

  const aplicar = (cambios: Partial<BorradorAsientos>) => {
    const siguiente = { ...borrador, ...cambios }
    setBorrador(siguiente)
    consultar(siguiente)
  }

  const cambiar = (campo: keyof BorradorAsientos) => (valor: string) => aplicar({ [campo]: valor })
  const escribir = (campo: keyof BorradorAsientos) => (valor: string) => setBorrador(actual => ({ ...actual, [campo]: valor }))

  const escribirCuenta = (texto: string) => {
    const elegida = cuentaDeTexto(texto, indice)
    if (elegida && texto === opcionCuenta(elegida)) aplicar({ cuenta: texto })
    else escribir('cuenta')(texto)
  }

  const enviar = (evento: FormEvent) => {
    evento.preventDefault()
    consultar(borrador)
  }

  const limpiar = () => aplicar(borradorAsientosInicial())

  const monto = (campo: 'montoMin' | 'montoMax', id: string, label: string) => (
    <Campo id={id} label={label} error={visibles[campo]}>
      <MontoInput validacionEstricta
        id={id}
        value={borrador[campo]}
        onChange={escribir(campo)}
        aria-invalid={!!visibles[campo]}
        aria-describedby={visibles[campo] ? `${id}-error` : undefined}
        className={cn(campoClassName, 'pl-7')}
      />
    </Campo>
  )

  return (
    <form onSubmit={enviar} noValidate aria-label={t("Filtros de asientos")} className="flex flex-col gap-5">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <div className="grid gap-5 sm:col-span-2 lg:col-span-3 lg:grid-cols-2">
          <RangoFechasLibro prefijo="asientos" rango={borrador} errores={visibles} onCambiar={({ fechaDesde, fechaHasta }) => aplicar({ fechaDesde, fechaHasta })} />
        </div>

        <Campo id="agencia-asiento" label={t("Agencia")} error={agencias.isError ? t('No pudimos cargar las agencias.') : undefined}>
          <select
            id="agencia-asiento"
            className={selectClassName}
            disabled={bloquearAgencia}
            value={bloquearAgencia ? agenciaFija ?? "" : borrador.idAgencia || (!permitirTodas ? agenciaInicial ?? "" : "")}
            onChange={(evento) => cambiar('idAgencia')(evento.target.value)}
          >
            {!bloquearAgencia && permitirTodas && <option value="">{t("Todas")}</option>}
            {bloquearAgencia && !agenciaFija && <option value="">{t("Verificando agencia...")}</option>}
            {bloquearAgencia && agenciaFija && !agencias.data.some((a) => a.idAgencia === agenciaFija) && <option value={agenciaFija}>{agenciaFija}</option>}
            {agencias.data.filter((agencia) => !bloquearAgencia || agencia.idAgencia === agenciaFija).map((agencia) => (
              <option key={agencia.idAgencia} value={agencia.idAgencia}>
                {etiquetaAgencia(agencia)}
              </option>
            ))}
          </select>
          {bloquearAgencia && <p className="text-sm text-muted-foreground">{t("Agencia definida por su contexto operativo.")}</p>}
        </Campo>

        <Campo id="origen-asiento" label={t("Origen")}>
          <select
            id="origen-asiento"
            className={selectClassName}
            value={borrador.origen}
            onChange={(evento) => cambiar('origen')(evento.target.value)}
          >
            <option value="">{t("Todos")}</option>
            {ORIGENES_ASIENTO.map((origen) => (
              <option key={origen} value={origen}>
                {etiquetaOrigenAsiento(origen)}
              </option>
            ))}
          </select>
        </Campo>

        <Campo id="estado-asiento" label={t("Estado")}>
          <select
            id="estado-asiento"
            className={selectClassName}
            value={borrador.estado}
            onChange={(evento) => cambiar('estado')(evento.target.value)}
          >
            <option value="">{t("Todos")}</option>
            {ESTADOS_ASIENTO.map((estado) => (
              <option key={estado} value={estado}>
                {etiquetaEstadoAsiento(estado)}
              </option>
            ))}
          </select>
        </Campo>

        <div className="sm:col-span-2 lg:col-span-3">
          <CuentaLibro
            id="cuenta-asiento"
            label={t("Cuenta contable")}
            plan={plan}
            valor={borrador.cuenta}
            onCambiar={escribirCuenta}
            disabled={!planCuentas.data}
            error={planCuentas.isError ? t('No pudimos cargar el plan de cuentas.') : visibles.cuenta}
            ayuda={cuenta && !cuenta.esImputable ? t('Es una cuenta de grupo: no incluye los asientos de sus subcuentas.') : undefined}
          />
        </div>

        <Campo id="numero-asiento" label={t("Número de asiento")}>
          <Input
            id="numero-asiento"
            value={borrador.numeroAsiento}
            onChange={(evento) => escribir('numeroAsiento')(evento.target.value)}
            maxLength={NUMERO_ASIENTO_MAXIMO}
            placeholder={t("Completo: 20261201-001-000001")}
            autoComplete="off"
            className={campoClassName}
          />
        </Campo>
        {monto('montoMin', 'monto-min-asiento', 'Monto mínimo')}
        {monto('montoMax', 'monto-max-asiento', 'Monto máximo')}
      </div>

      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="outline" onClick={limpiar} className="h-[52px] rounded-xl px-6 text-base">
          {t("Limpiar filtros")}</Button>
        <Button type="submit" disabled={consultando} className="h-[52px] rounded-xl px-6 text-base">
          {t("Consultar")}</Button>
      </div>
      <p role="status" className="min-h-5 text-sm text-muted-foreground">
        {consultando ? t('Actualizando resultados…') : porAplicar ? t('Pulsa «Consultar» para aplicar los cambios.') : ''}
      </p>
    </form>
  )
}
