import { useState, type FormEvent } from 'react'

import { Button, Input, Label } from '@/shared/ui'
import type {
  FiltroCatalogo,
  FormatoExportacion,
  ReporteCatalogo,
  ValoresFiltros,
} from '@/features/reportes/api/reportes.contract'
import { BotonExportar } from '@/features/reportes/components/BotonExportar'
import {
  construirFiltros,
  MAX_TEXTO_FILTRO,
  validarFiltros,
  valoresInicialesFiltros,
} from '@/features/reportes/lib/filtros'

interface FiltrosReporteProps {
  reporte: ReporteCatalogo
  valoresIniciales?: Readonly<Record<string, string>>
  consultando: boolean
  exportando: boolean
  onConsultar: (filtros: ValoresFiltros) => void
  onExportar: (formato: FormatoExportacion, filtros: ValoresFiltros) => void
}

const SELECT_CLASE =
  'h-8 w-full rounded-lg border border-input bg-field px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive'

function CampoFiltro({
  filtro,
  valor,
  error,
  onCambiar,
}: {
  filtro: FiltroCatalogo
  valor: string
  error?: string
  onCambiar: (nombre: string, valor: string) => void
}) {
  const id = `rep-filtro-${filtro.nombre}`
  const etiqueta = filtro.obligatorio ? `${filtro.etiqueta} (obligatorio)` : filtro.etiqueta

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{etiqueta}</Label>
      {filtro.tipo === 'opcion' ? (
        <select
          id={id}
          value={valor}
          className={SELECT_CLASE}
          aria-required={filtro.obligatorio}
          aria-invalid={Boolean(error)}
          onChange={(e) => onCambiar(filtro.nombre, e.target.value)}
        >
          <option value="">{filtro.obligatorio ? 'Selecciona…' : 'Todos'}</option>
          {filtro.opciones.map((opcion) => (
            <option key={opcion} value={opcion}>
              {opcion}
            </option>
          ))}
        </select>
      ) : (
        <Input
          id={id}
          type={filtro.tipo === 'fecha' ? 'date' : filtro.tipo === 'entero' ? 'number' : 'text'}
          step={filtro.tipo === 'entero' ? 1 : undefined}
          inputMode={filtro.tipo === 'entero' ? 'numeric' : undefined}
          maxLength={filtro.tipo === 'texto' ? MAX_TEXTO_FILTRO : undefined}
          autoComplete="off"
          value={valor}
          aria-required={filtro.obligatorio}
          aria-invalid={Boolean(error)}
          onChange={(e) => onCambiar(filtro.nombre, e.target.value)}
        />
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

/** Formulario dinámico de filtros construido desde la definición del reporte. */
export function FiltrosReporte({
  reporte,
  valoresIniciales,
  consultando,
  exportando,
  onConsultar,
  onExportar,
}: FiltrosReporteProps) {
  const [valores, setValores] = useState<Record<string, string>>(() =>
    valoresInicialesFiltros(reporte.filtros, valoresIniciales),
  )
  const [errores, setErrores] = useState<Record<string, string>>({})

  function actualizarValor(nombre: string, valor: string) {
    setValores((prev) => ({ ...prev, [nombre]: valor }))
    if (errores[nombre]) {
      setErrores((prev) => {
        const copia = { ...prev }
        delete copia[nombre]
        return copia
      })
    }
  }

  function validarYConstruir(): ValoresFiltros | null {
    const nuevosErrores = validarFiltros(reporte.filtros, valores, reporte.rangoMaximoDias)
    setErrores(nuevosErrores)
    if (Object.keys(nuevosErrores).length > 0) return null
    return construirFiltros(reporte.filtros, valores)
  }

  function manejarSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const filtros = validarYConstruir()
    if (filtros) onConsultar(filtros)
  }

  function manejarExportar(formato: FormatoExportacion) {
    const filtros = validarYConstruir()
    if (filtros) onExportar(formato, filtros)
  }

  return (
    <form
      noValidate
      onSubmit={manejarSubmit}
      className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5"
    >
      {reporte.filtros.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {reporte.filtros.map((filtro) => (
            <CampoFiltro
              key={filtro.nombre}
              filtro={filtro}
              valor={valores[filtro.nombre] ?? ''}
              error={errores[filtro.nombre]}
              onCambiar={actualizarValor}
            />
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={consultando}>
          Generar vista previa
        </Button>
        <BotonExportar
          formatos={reporte.formatos}
          deshabilitado={consultando}
          exportando={exportando}
          onExportar={manejarExportar}
        />
        {reporte.rangoMaximoDias > 0 && (
          <span className="text-xs text-muted-foreground">
            Rango máximo: {reporte.rangoMaximoDias} días.
          </span>
        )}
      </div>
    </form>
  )
}
