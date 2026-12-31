import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type SubmitEvent } from 'react'
import { z } from 'zod'

import { useAuthStore } from '@/features/auth'
import { ApiError, apiClient, toApiError } from '@/shared/api'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, Cargando, Input } from '@/shared/ui'

const BASE = '/api/v1/catalogos/propios'
const catalogosSchema = z.array(z.object({
  idCatalogo: z.number().int().positive(),
  codigo: z.string(),
  nombre: z.string(),
}))
const valoresSchema = z.array(z.object({
  codigo: z.string(),
  nombre: z.string(),
  vigenciaDesde: z.iso.date(),
  vigenciaHasta: z.iso.date().nullable(),
}))

async function cargar<T extends z.ZodType>(ruta: string, esquema: T, signal: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(ruta, { signal })
  const respuesta = esquema.safeParse(data)
  if (!respuesta.success) throw new ApiError('No se pudo leer el catálogo.', status, 'respuesta_invalida')
  return respuesta.data
}

export function CatalogosPropios({ puedeEditar }: { puedeEditar: boolean }) {
  const usuario = useAuthStore(s => s.user)
  if (!usuario?.idOrganizacion) return null
  const ambito = [usuario.idOrganizacion, usuario.idUsuario] as const
  return <Panel key={JSON.stringify(ambito)} ambito={ambito} puedeEditar={puedeEditar} />
}

function Panel({ ambito, puedeEditar }: { ambito: readonly [string, string]; puedeEditar: boolean }) {
  const t = useTranslate()
  const [seleccion, setSeleccion] = useState('')
  const id = useId()
  const clave = ['catalogos', 'propios', ...ambito] as const
  const cache = useQueryClient()
  const consulta = useQuery({
    queryKey: clave, queryFn: ({ signal }) => cargar(BASE, catalogosSchema, signal),
    gcTime: 0, retry: false,
  })
  const alta = useMutation({
    mutationFn: (campos: { codigo: string; nombre: string }) => apiClient.post(BASE, campos),
    onSuccess: () => cache.invalidateQueries({ queryKey: clave, exact: true }),
  })
  function crear(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!puedeEditar || alta.isPending) return
    const formulario = evento.currentTarget
    const datos = new FormData(formulario)
    alta.mutate(
      { codigo: String(datos.get('codigo') ?? '').trim(), nombre: String(datos.get('nombre') ?? '').trim() },
      { onSuccess: () => formulario.reset() },
    )
  }
  if (consulta.isPending) return <Cargando texto="Cargando catálogos propios…" />
  if (consulta.isError) return <Aviso tono="error">{toApiError(consulta.error).message}</Aviso>
  const seleccionado = consulta.data.find(c => String(c.idCatalogo) === seleccion)
  const catalogos = consulta.data
  function abrirMotivos(codigo: string, nombre: string) {
    const existente = catalogos.find(c => c.codigo === codigo)
    if (existente) setSeleccion(String(existente.idCatalogo))
    else alta.mutate({ codigo, nombre }, {
      onSuccess: respuesta => {
        const catalogo = catalogosSchema.element.safeParse(respuesta.data)
        if (catalogo.success) setSeleccion(String(catalogo.data.idCatalogo))
      },
    })
  }
  return (
    <section className="grid gap-4 rounded-xl border bg-card p-4">
      {puedeEditar && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={alta.isPending}
            onClick={() => abrirMotivos('motivos-reverso', 'Motivos de reverso')}>Configurar motivos de reverso</Button>
          <Button type="button" variant="outline" disabled={alta.isPending}
            onClick={() => abrirMotivos('motivos-cierre', 'Motivos de cierre')}>{t('Configurar motivos de cierre')}</Button>
        </div>
      )}
      {puedeEditar && <form className="grid gap-2" onSubmit={crear} aria-label="Crear catálogo propio">
        <Input name="codigo" aria-label="Código de catálogo" placeholder="Código de catálogo" required maxLength={48}
          pattern="[a-z0-9][a-z0-9_\-]{0,47}" />
        <Input name="nombre" aria-label="Nombre del catálogo" placeholder="Nombre del catálogo" required maxLength={120} />
        {alta.error && <Aviso tono="error">{toApiError(alta.error).message}</Aviso>}
        <Button type="submit" className="w-fit" disabled={alta.isPending}>Crear catálogo</Button>
      </form>}
      <label htmlFor={id} className="font-medium">Catálogo de tu entidad</label>
      <select id={id} className="rounded-lg border bg-field p-2" value={seleccion} onChange={e => setSeleccion(e.target.value)}>
        <option value="">Selecciona un catálogo</option>
        {consulta.data.map(c => <option key={c.idCatalogo} value={c.idCatalogo}>{c.nombre}</option>)}
      </select>
      {seleccionado && <Valores key={seleccionado.idCatalogo} idCatalogo={seleccionado.idCatalogo} ambito={ambito} puedeEditar={puedeEditar} />}
    </section>
  )
}

function Valores({ idCatalogo, ambito, puedeEditar }: {
  idCatalogo: number
  ambito: readonly [string, string]
  puedeEditar: boolean
}) {
  const [historial, setHistorial] = useState(false)
  const cache = useQueryClient()
  const clave = ['catalogos', 'propios', ...ambito, idCatalogo] as const
  const modo = puedeEditar && historial ? 'versiones' : 'vigentes'
  const consulta = useQuery({
    queryKey: [...clave, modo], queryFn: ({ signal }) => cargar(`${BASE}/${idCatalogo}/${modo}`, valoresSchema, signal),
    gcTime: 0, retry: false,
  })
  const alta = useMutation({
    mutationFn: (datos: Record<string, string | null>) => apiClient.post(`${BASE}/${idCatalogo}/versiones`, datos),
    onSuccess: () => cache.invalidateQueries({ queryKey: clave }),
  })
  function crear(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!puedeEditar || alta.isPending) return
    const formulario = evento.currentTarget
    const datos = new FormData(formulario)
    alta.mutate({
      codigo: String(datos.get('codigo') ?? '').trim(), nombre: String(datos.get('nombre') ?? '').trim(),
      vigenciaDesde: String(datos.get('vigenciaDesde') ?? ''), vigenciaHasta: String(datos.get('vigenciaHasta') ?? '') || null,
    }, { onSuccess: () => formulario.reset() })
  }
  return (
    <div className="grid gap-3">
      {puedeEditar && (
        <>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={historial} onChange={e => setHistorial(e.target.checked)} />
            Mostrar historial y valores programados
          </label>
          <form className="grid gap-2 sm:grid-cols-2" onSubmit={crear} aria-label="Agregar vigencia">
            <Input name="codigo" aria-label="Código del valor" placeholder="Código" required maxLength={48}
              pattern="[A-Za-z0-9][A-Za-z0-9_\-]{0,47}" />
            <Input name="nombre" aria-label="Nombre del valor" placeholder="Nombre" required maxLength={160} />
            <label className="grid gap-1 text-sm">Desde <Input name="vigenciaDesde" type="date" required /></label>
            <label className="grid gap-1 text-sm">Hasta <Input name="vigenciaHasta" type="date" /></label>
            <Button type="submit" className="w-fit" disabled={alta.isPending}>Guardar vigencia</Button>
          </form>
          {alta.error && <Aviso tono="error">{toApiError(alta.error).message}</Aviso>}
        </>
      )}
      {consulta.isPending && <Cargando texto="Cargando valores…" />}
      {consulta.isError && <Aviso tono="error">{toApiError(consulta.error).message}</Aviso>}
      {consulta.data?.length === 0 && <Aviso>Este catálogo no tiene valores en la vista seleccionada.</Aviso>}
      {!!consulta.data?.length && <ul className="divide-y text-sm">{consulta.data.map(v => (
        <li className="py-2" key={`${v.codigo}:${v.vigenciaDesde}`}>
          {v.codigo} · {v.nombre} <span className="text-muted-foreground">({v.vigenciaDesde} a {v.vigenciaHasta ?? 'sin fecha final'})</span>
        </li>
      ))}</ul>}
    </div>
  )
}
