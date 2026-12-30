import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { useTranslate } from '@/shared/i18n/use-translate'
import { Button, ErrorApi, Input, Label, Textarea } from '@/shared/ui'
import { crearDefinicion, programarExportacion } from '@/features/lotes/api/lotes.api'
import type { Definicion, DefinicionNueva } from '@/features/lotes/api/lotes.contract'
import { leerColumnas } from '@/features/lotes/lib/lotes'

const SELECTOR = 'h-10 rounded-lg border border-border bg-field px-3 text-sm'
const CUENTAS_IMPORTAR = 'idCliente:ENTERO\nidSubProducto:ENTERO'
const CUENTAS_EXPORTAR = 'numeroCuenta\nidCliente:ENTERO\nestado\nsaldo:DECIMAL'

/** Solo ADMIN: definir archivos de cuentas y programar las exportaciones */
export function Definiciones({ definiciones }: { definiciones: Definicion[] }) {
  const t = useTranslate()
  const cliente = useQueryClient()
  const [codigo, setCodigo] = useState('')
  const [nombre, setNombre] = useState('')
  const [sentido, setSentido] = useState<DefinicionNueva['sentido']>('IMPORTAR')
  const [formato, setFormato] = useState<DefinicionNueva['formato']>('EXCEL')
  const [columnas, setColumnas] = useState(CUENTAS_IMPORTAR)
  const [totales, setTotales] = useState('')
  const [minutos, setMinutos] = useState('60')
  const [invalida, setInvalida] = useState(false)

  const crear = useMutation({
    mutationFn: crearDefinicion,
    onSuccess: () => {
      setCodigo('')
      setNombre('')
      void cliente.invalidateQueries({ queryKey: ['lotes', 'definiciones'] })
    },
  })
  const programar = useMutation({ mutationFn: (id: number) => programarExportacion(id, Number(minutos)) })

  function guardar(evento: FormEvent) {
    evento.preventDefault()
    const leidas = leerColumnas(columnas)
    setInvalida(!leidas)
    if (!leidas) return
    crear.mutate({
      codigo: codigo.trim().toUpperCase(),
      nombre: nombre.trim(),
      proceso: 'CUENTAS',
      sentido,
      formato,
      columnas: leidas,
      totalesControl: totales.split(',').map((c) => c.trim()).filter(Boolean),
    })
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
      <h2 className="text-xl font-semibold text-heading">{t('Definiciones de archivo')}</h2>
      <ul className="flex flex-col gap-2 text-sm">
        {definiciones.map((d) => (
          <li key={d.idDefinicion} className="flex flex-wrap items-center gap-2 border-b border-border pb-2">
            <strong>{d.codigo}</strong> {d.nombre} · {d.sentido} · {d.formato} · {d.columnas.map((c) => c.nombre).join(', ')}
            {d.sentido === 'EXPORTAR' && (
              <Button variant="outline" disabled={programar.isPending} onClick={() => programar.mutate(d.idDefinicion)}>
                {t('Programar cada {minutos} min', { minutos })}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {definiciones.some((d) => d.sentido === 'EXPORTAR') && (
        <label className="flex w-48 flex-col gap-1 text-sm">
          {t('Cada cuántos minutos')}
          <Input type="number" min={1} value={minutos} onChange={(e) => setMinutos(e.target.value)} />
        </label>
      )}
      {programar.isSuccess && <p role="status" className="text-sm">{t('Exportación programada. Usted es su responsable.')}</p>}
      {programar.isError && <ErrorApi error={programar.error} />}

      <form onSubmit={guardar} className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <Label htmlFor="lote-codigo">{t('Código')}</Label>
          <Input id="lote-codigo" required maxLength={48} pattern="[A-Za-z0-9_]+" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="lote-nombre">{t('Nombre')}</Label>
          <Input id="lote-nombre" required maxLength={100} value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="lote-sentido">{t('Uso')}</Label>
          <select
            id="lote-sentido"
            className={SELECTOR}
            value={sentido}
            onChange={(e) => {
              const nuevo = e.target.value as DefinicionNueva['sentido']
              setSentido(nuevo)
              setColumnas(nuevo === 'IMPORTAR' ? CUENTAS_IMPORTAR : CUENTAS_EXPORTAR)
            }}
          >
            <option value="IMPORTAR">{t('Cargar para abrir cuentas')}</option>
            <option value="EXPORTAR">{t('Exportar cuentas')}</option>
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="lote-formato">{t('Formato')}</Label>
          <select id="lote-formato" className={SELECTOR} value={formato} onChange={(e) => setFormato(e.target.value as DefinicionNueva['formato'])}>
            <option value="EXCEL">Excel (.xlsx)</option>
            <option value="XML">XML</option>
            <option value="JSON">JSON</option>
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="lote-columnas">{t('Columnas (una por línea, nombre:TIPO)')}</Label>
          <Textarea id="lote-columnas" required rows={4} value={columnas} aria-invalid={invalida} onChange={(e) => setColumnas(e.target.value)} />
          {invalida && <p role="alert" className="text-sm text-destructive">{t('Revise las columnas.')}</p>}
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="lote-totales">{t('Columnas que suman como control (separadas por coma)')}</Label>
          <Input id="lote-totales" value={totales} onChange={(e) => setTotales(e.target.value)} />
        </div>
        <Button type="submit" className="w-fit" disabled={crear.isPending}>{t('Guardar definición')}</Button>
      </form>
      {crear.isError && <ErrorApi error={crear.error} />}
    </section>
  )
}
