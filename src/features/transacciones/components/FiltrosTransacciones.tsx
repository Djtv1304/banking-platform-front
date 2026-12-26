import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useState } from 'react'

import { cn } from '@/shared/lib'
import { Button, FechaInput, Label } from '@/shared/ui'
import { ESTADOS_TRANSACCION, TIPOS_TRANSACCION } from '@/features/transacciones/api/transacciones.contract'
import { erroresFiltros, etiquetaCodigo, etiquetaTipo, filtrosIniciales, type FiltrosTransacciones as Filtros } from '@/features/transacciones/lib/transacciones'

export interface Opcion {
  valor: string
  texto: string
}

const CAMPO = 'h-[52px] rounded-xl border border-border bg-field px-4 text-base text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:scheme-dark'

interface SeleccionProps {
  id: string
  etiqueta: string
  valor: string
  opciones: readonly Opcion[]
  /** Texto de la opción vacía; sin él, hay que elegir una */
  todas?: string
  onCambiar: (valor: string) => void
}

function Seleccion({ id, etiqueta, valor, opciones, todas, onCambiar }: SeleccionProps) {
  return (
    <div className="flex flex-col gap-2.5">
      <Label htmlFor={id} className="text-[15px] font-semibold text-heading">
        {etiqueta}
      </Label>
      <select id={id} className={cn(CAMPO, 'w-full')} value={valor} onChange={(evento) => onCambiar(evento.target.value)}>
        {todas && <option value="">{todas}</option>}
        {opciones.map((opcion) => (
          <option key={opcion.valor} value={opcion.valor}>
            {opcion.texto}
          </option>
        ))}
      </select>
    </div>
  )
}

interface FiltrosTransaccionesProps {
  /** Las agencias que se pueden elegir; `null` cuando la agencia es la de la sesión */
  agencias: readonly Opcion[] | null
  canales: readonly Opcion[]
  consultando: boolean
  onAplicar: (filtros: Filtros) => void
}

/** Se aplican al cambiar un filtro, siempre que las dos fechas sean válidas */
export function FiltrosTransacciones({ agencias, canales, consultando, onAplicar }: FiltrosTransaccionesProps) {
  const t = useTranslate()
  const idioma = useLanguage()
  const tipos: Opcion[] = TIPOS_TRANSACCION.map((tipo) => ({ valor: tipo, texto: etiquetaTipo(tipo, idioma) }))
  const estados: Opcion[] = ESTADOS_TRANSACCION.map((estado) => ({ valor: estado, texto: etiquetaCodigo(estado, idioma) }))
  const [borrador, setBorrador] = useState<Filtros>(filtrosIniciales)
  const [tocadas, setTocadas] = useState<{ desde?: boolean; hasta?: boolean }>({})
  const errores = erroresFiltros(borrador, idioma)

  const cambiar = (campo: keyof Filtros) => (valor: string) => {
    const siguientes = { ...borrador, [campo]: valor }
    setBorrador(siguientes)
    if (Object.keys(erroresFiltros(siguientes)).length === 0) onAplicar(siguientes)
  }

  const limpiar = () => {
    const iniciales = filtrosIniciales()
    setBorrador(iniciales)
    setTocadas({})
    onAplicar(iniciales)
  }

  const fecha = (campo: 'desde' | 'hasta', etiqueta: string) => {
    const error = tocadas[campo] ? errores[campo] : undefined
    return (
      <div className="flex min-w-0 flex-col gap-2.5">
        <FechaInput soloDigitos
          id={`trx-${campo}`}
          label={etiqueta}
          value={borrador[campo]}
          onChange={cambiar(campo)}
          onBlur={() => setTocadas((actual) => ({ ...actual, [campo]: true }))}
          inputClassName={CAMPO}
          invalid={!!error}
          errorId={error ? `trx-${campo}-error` : undefined}
          required
        />
        {error && (
          <p id={`trx-${campo}-error`} className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    )
  }

  return (
    <form onSubmit={(evento) => evento.preventDefault()} noValidate aria-label={t('Filtros de transacciones')} className="flex flex-col gap-5">
      <div className="grid gap-5 lg:grid-cols-2">
        {fecha('desde', t('Desde'))}
        {fecha('hasta', t('Hasta'))}
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {agencias && <Seleccion id="trx-agencia" etiqueta={t('Agencia')} valor={borrador.idAgencia} opciones={agencias} todas={t('Todas')} onCambiar={cambiar('idAgencia')} />}
        <Seleccion id="trx-tipo" etiqueta={t('Tipo')} valor={borrador.tipoTransaccion} opciones={tipos} todas={t('Todos')} onCambiar={cambiar('tipoTransaccion')} />
        <Seleccion id="trx-estado" etiqueta={t('Estado')} valor={borrador.estado} opciones={estados} todas={t('Todos')} onCambiar={cambiar('estado')} />
        <Seleccion id="trx-canal" etiqueta={t('Canal')} valor={borrador.idCanal} opciones={canales} todas={t('Todos')} onCambiar={cambiar('idCanal')} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm text-muted-foreground">
          {consultando ? t('Actualizando resultados…') : ''}
        </p>
        <Button type="button" variant="outline" onClick={limpiar} className="h-[52px] rounded-xl px-6 text-base">
          {t('Limpiar filtros')}
        </Button>
      </div>
    </form>
  )
}
