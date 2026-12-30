import { useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'

import { abrirCampana } from '@/features/seguridad/api/certificacion.api'
import { useUsuarios } from '@/features/usuarios'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, ErrorApi, Input, Label } from '@/shared/ui'

interface Persona {
  usuarioId: number
  nombre: string
  responsable?: { id: number; nombre: string }
}

export function CrearCampanaCertificacion({ alCrear }: { alCrear: () => void }) {
  const t = useTranslate()
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [vence, setVence] = useState('')
  const [plazoInvalido, setPlazoInvalido] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [personas, setPersonas] = useState<Persona[]>([])
  const [elegirResponsable, setElegirResponsable] = useState<number | null>(null)
  const buscar = busqueda.trim()
  const usuarios = useUsuarios({ q: buscar, estado: 'Activo', vinculado: 'true', page: '1', pageSize: '15' }, buscar.length >= 2)
  const alta = useMutation({ mutationFn: abrirCampana, onSuccess: () => { setPersonas([]); alCrear() } })

  function seleccionar(id: number, nombre: string) {
    if (elegirResponsable === null) {
      if (personas.length < 100 && !personas.some((persona) => persona.usuarioId === id)) {
        setPersonas([...personas, { usuarioId: id, nombre }])
      }
    } else if (elegirResponsable !== id) {
      setPersonas(personas.map((persona) => persona.usuarioId === elegirResponsable
        ? { ...persona, responsable: { id, nombre } }
        : persona))
      setElegirResponsable(null)
    }
    setBusqueda('')
  }

  function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!desde || !hasta || !vence || desde > hasta || personas.length === 0) return
    const limite = new Date(vence)
    if (!Number.isFinite(limite.getTime()) || limite.getTime() <= Date.now()) {
      setPlazoInvalido(true)
      return
    }
    alta.mutate({
      periodoDesde: desde,
      periodoHasta: hasta,
      venceUtc: limite.toISOString(),
      personas: personas.map(({ usuarioId, responsable }) => ({ usuarioId, responsableId: responsable?.id })),
    })
  }

  return (
    <form onSubmit={guardar} className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <h2 className="text-lg font-semibold text-heading">{t('Nueva campaña')}</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <div><Label htmlFor="cert-desde">{t('Desde')}</Label><Input id="cert-desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} required /></div>
        <div><Label htmlFor="cert-hasta">{t('Hasta')}</Label><Input id="cert-hasta" type="date" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} required /></div>
        <div><Label htmlFor="cert-vence">{t('Plazo de revisión')}</Label><Input id="cert-vence" type="datetime-local" value={vence} onChange={(e) => { setVence(e.target.value); setPlazoInvalido(false) }} required /></div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="cert-buscar">{elegirResponsable === null ? t('Buscar personal') : t('Buscar responsable')}</Label>
        <div className="flex flex-wrap gap-2">
          <Input id="cert-buscar" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          {elegirResponsable !== null && <Button type="button" variant="outline" onClick={() => { setElegirResponsable(null); setBusqueda('') }}>{t('Cancelar')}</Button>}
        </div>
        {buscar.length >= 2 && usuarios.isError && <ErrorApi error={usuarios.error} />}
        {buscar.length >= 2 && usuarios.isFetching && <p role="status">{t('Buscando…')}</p>}
        {buscar.length >= 2 && usuarios.isSuccess && !usuarios.isFetching && (
          usuarios.data.items.length ? (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {usuarios.data.items.map((opcion) => {
                const nombre = `${opcion.nombres} ${opcion.apellidos}`.trim()
                return <li key={opcion.idUsuario}><Button type="button" variant="ghost" className="w-full justify-start" disabled={opcion.idUsuario === elegirResponsable || (elegirResponsable === null && (personas.length >= 100 || personas.some((persona) => persona.usuarioId === opcion.idUsuario)))} onClick={() => seleccionar(opcion.idUsuario, nombre)}>{nombre} {opcion.idAgencia && <span className="text-muted-foreground">· {opcion.idAgencia}</span>}</Button></li>
              })}
            </ul>
          ) : <p className="text-muted-foreground">{t('Sin resultados')}</p>
        )}
      </div>
      {personas.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {personas.map((persona) => (
            <li key={persona.usuarioId} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <div><p className="font-medium">{persona.nombre}</p><p className="text-sm text-muted-foreground">{persona.responsable?.nombre ?? t('Jefatura automática')}</p></div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" aria-pressed={elegirResponsable === persona.usuarioId} onClick={() => { setElegirResponsable(persona.usuarioId); setBusqueda('') }}>{t('Elegir responsable')}</Button>
                <Button type="button" variant="ghost" onClick={() => { setPersonas(personas.filter((p) => p.usuarioId !== persona.usuarioId)); if (elegirResponsable === persona.usuarioId) setElegirResponsable(null) }}>{t('Quitar')}</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {alta.isError && <ErrorApi error={alta.error} />}
      {plazoInvalido && <Aviso tono="error">{t('Indica un plazo futuro.')}</Aviso>}
      {alta.isSuccess && <Aviso>{t('Campaña creada con {total} accesos.', { total: alta.data.totalAccesos })}</Aviso>}
      <Button type="submit" disabled={personas.length === 0 || alta.isPending}>
        {t('Abrir campaña')}
      </Button>
    </form>
  )
}
