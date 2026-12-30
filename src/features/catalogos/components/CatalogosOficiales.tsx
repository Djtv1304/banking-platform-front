import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type SubmitEvent } from 'react'
import { Link } from 'react-router'

import { useAuthStore } from '@/features/auth'
import {
  listarEdiciones, listarOficiales, listarValoresOficiales, publicarOficial, revisarOficial,
} from '@/features/catalogos/api/catalogos-oficiales.api'
import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, Input, Paginacion } from '@/shared/ui'

const claveCatalogos = ['catalogos', 'oficiales'] as const
const mensajes: Record<string, string> = {
  CODIGO_DUPLICADO: 'El código se repite.',
  CODIGO_INVALIDO: 'El código contiene caracteres no admitidos.',
  CODIGO_CIIU_INVALIDO: 'La estructura del código no corresponde a CIIU.',
  PADRE_CIIU_INVALIDO: 'Incluye el código padre correcto en la misma edición.',
  NOMBRE_INVALIDO: 'Revisa la longitud y los caracteres del nombre.',
  CATALOGO_SIN_JERARQUIA: 'Deja vacía la columna Padre para este catálogo.',
}

function nombreCatalogo(catalogo: string) {
  if (catalogo === 'ciiu') return 'CIIU detallado'
  if (catalogo === 'profesiones') return 'Profesiones'
  return `SEPS · ${catalogo.slice(5)}`
}

export function CatalogosOficiales({ puedePublicar }: { puedePublicar: boolean }) {
  const usuario = useAuthStore(s => s.user)
  if (!usuario?.idOrganizacion) return null
  const ambito = [usuario.idOrganizacion, usuario.idUsuario] as const
  return <Panel key={JSON.stringify(ambito)} ambito={ambito} puedePublicar={puedePublicar} />
}

function Panel({ ambito, puedePublicar }: { ambito: readonly [string, string]; puedePublicar: boolean }) {
  const [seleccion, seleccionar] = useState({ catalogo: 'ciiu', version: '' })
  const { catalogo, version } = seleccion
  const lista = useQuery({
    queryKey: [...claveCatalogos, ...ambito, 'lista'],
    queryFn: ({ signal }) => listarOficiales(signal),
    gcTime: 0, retry: false,
  })
  const catalogos = new Set(['ciiu', 'profesiones', ...(lista.data ?? []), catalogo])
  return <div className="grid gap-4">
    <section className="grid gap-4 rounded-xl border bg-card p-4">
      <label className="grid gap-1 text-sm font-medium">Catálogo oficial
        <select className="rounded-lg border bg-field p-2" value={catalogo} onChange={evento => seleccionar({ catalogo: evento.currentTarget.value, version: '' })}>
          {[...catalogos].map(opcion => <option key={opcion} value={opcion}>{nombreCatalogo(opcion)}</option>)}
        </select>
      </label>
      {lista.isError && <Aviso tono="error">{toApiError(lista.error).message}</Aviso>}
      <Consulta key={JSON.stringify(seleccion)} catalogo={catalogo} versionInicial={version} ambito={ambito} />
    </section>
    {puedePublicar && <CargarEdicion verPublicacion={({ catalogo, version }) => seleccionar({ catalogo, version })} />}
  </div>
}

function Consulta({ catalogo, versionInicial, ambito }: {
  catalogo: string
  versionInicial: string
  ambito: readonly [string, string]
}) {
  const [version, setVersion] = useState(versionInicial)
  const [buscar, setBuscar] = useState('')
  const clave = [...claveCatalogos, ...ambito, catalogo] as const
  const historial = useQuery({
    queryKey: [...clave, 'ediciones'], queryFn: ({ signal }) => listarEdiciones(catalogo, signal),
    gcTime: 0, retry: false,
  })
  const valores = useInfiniteQuery({
    queryKey: [...clave, 'valores', version, buscar],
    queryFn: ({ pageParam, signal }) => listarValoresOficiales(catalogo, {
      version: version || undefined, buscar: buscar || undefined, despues: pageParam || undefined,
    }, signal),
    initialPageParam: '',
    getNextPageParam: ultima => ultima.siguiente ?? undefined,
    gcTime: 0, retry: false,
  })
  const registros = valores.data?.pages.flatMap(pagina => pagina.valores) ?? []
  return <>
    <label className="grid gap-1 text-sm">Edición
      <select className="rounded-lg border bg-field p-2" value={version} onChange={evento => setVersion(evento.currentTarget.value)}>
        <option value="">Vigente hoy</option>
        {version && !historial.data?.some(e => e.version === version) && <option value={version}>{version}</option>}
        {historial.data?.map(e => <option value={e.version} key={e.version}>
          {e.version} · {e.vigenciaDesde}{e.vigenciaHasta ? ` a ${e.vigenciaHasta}` : ''}
        </option>)}
      </select>
    </label>
    {historial.isError && <Aviso tono="error">{toApiError(historial.error).message}</Aviso>}
    <form className="flex flex-wrap items-end gap-2" onSubmit={evento => {
      evento.preventDefault()
      setBuscar(String(new FormData(evento.currentTarget).get('buscar') ?? '').trim())
    }}>
      <label className="grid flex-1 gap-1 text-sm">Buscar por código o nombre
        <Input name="buscar" maxLength={120} />
      </label>
      <Button type="submit" variant="outline">Buscar</Button>
    </form>
    {valores.isPending ? <Cargando texto="Cargando valores…" /> : valores.isError
      ? <Aviso tono="error">{toApiError(valores.error).message}</Aviso>
      : registros.length === 0 ? <Aviso>No hay valores para esta consulta.</Aviso>
      : <div className="overflow-auto" tabIndex={0} aria-label="Valores oficiales">
        <table className="w-full text-left text-sm">
          <thead><tr><th>Código</th><th>Nombre</th><th>Padre</th>{catalogo === 'ciiu' && <th>Equivalencias</th>}</tr></thead>
          <tbody>{registros.map(valor => {
            // CIIU oficial antepone la sección. La división operativa usa los dos dígitos.
            const division = /^(?:[A-U])?(\d{2})$/.exec(valor.codigo)?.[1]
            return <tr key={valor.codigo} className="border-t">
              <td className="py-2 pr-4">{valor.codigo}</td><td>{valor.nombre}</td><td>{valor.padre ?? '—'}</td>
              {catalogo === 'ciiu' && <td>{division ? (
                <Link
                  className="font-medium text-primary underline"
                  to={{ search: `?${new URLSearchParams({ catalogo: 'actividades-economicas', division })}` }}
                  aria-label={`Consultar equivalencias vigentes de la división ${division}`}
                >Consultar</Link>
              ) : '—'}</td>}
            </tr>
          })}</tbody>
        </table>
      </div>}
    {valores.hasNextPage && <Button type="button" variant="outline" className="w-fit"
      disabled={valores.isFetchingNextPage} onClick={() => void valores.fetchNextPage()}>Cargar más</Button>}
  </>
}

function CargarEdicion({ verPublicacion }: { verPublicacion: (edicion: Revision['edicion']) => void }) {
  const [familia, setFamilia] = useState('ciiu')
  const cliente = useQueryClient()
  const revisar = useMutation({ mutationFn: revisarOficial, retry: false })
  const publicar = useMutation({
    mutationFn: publicarOficial, retry: false,
    onSuccess: () => cliente.invalidateQueries({ queryKey: claveCatalogos }),
  })
  const enCurso = revisar.isPending || publicar.isPending
  const error = revisar.error ?? publicar.error
  const revision = revisar.data
  const rechazadas = revision?.filas.filter(fila => fila.error) ?? []
  function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const datos = new FormData(evento.currentTarget)
    const archivo = datos.get('archivo')
    if (!(archivo instanceof File) || !archivo.size) return
    publicar.reset()
    revisar.mutate({
      catalogo: familia === 'seps' ? `seps-${String(datos.get('tabla') ?? '').trim()}` : familia,
      version: String(datos.get('version') ?? '').trim(),
      fuente: String(datos.get('fuente') ?? '').trim(),
      desde: String(datos.get('desde') ?? ''),
      archivo,
    })
  }
  return <section className="grid gap-3 rounded-xl border bg-card p-4">
    <h2 className="font-semibold">Importar edición oficial</h2>
    <p className="text-sm text-muted-foreground">
      Carga una edición completa en CSV UTF-8 con Codigo, Nombre y Padre. Solo CIIU usa la columna Padre.
    </p>
    <form className="grid gap-3" onSubmit={enviar} onChange={() => { revisar.reset(); publicar.reset() }}>
      <fieldset disabled={enCurso} className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">Familia
          <select className="rounded-lg border bg-field p-2" value={familia} onChange={e => setFamilia(e.currentTarget.value)}>
            <option value="ciiu">CIIU detallado</option><option value="profesiones">Profesiones</option><option value="seps">SEPS</option>
          </select>
        </label>
        {familia === 'seps' && <label className="grid gap-1 text-sm">Identificador de tabla SEPS
          <Input name="tabla" required maxLength={59} pattern="[a-z0-9]+(?:\-[a-z0-9]+)*" />
        </label>}
        <label className="grid gap-1 text-sm">Versión <Input name="version" maxLength={32} required /></label>
        <label className="grid gap-1 text-sm">Vigente desde <Input name="desde" type="date" required /></label>
        <label className="grid gap-1 text-sm">Enlace a la fuente oficial <Input name="fuente" type="url" maxLength={400} required /></label>
        <label className="grid gap-1 text-sm">Archivo CSV <Input type="file" name="archivo" accept=".csv,text/csv" required /></label>
        <Button type="submit" className="w-fit">{revisar.isPending ? 'Revisando…' : 'Revisar archivo'}</Button>
      </fieldset>
    </form>
    {error && <Aviso tono="error">{toApiError(error).message}</Aviso>}
    {revision && !publicar.data && <>
      <RevisionEdicion key={revision.idImportacion} revision={revision} ocupado={enCurso} />
      <Button type="button" className="w-fit" disabled={enCurso || rechazadas.length > 0}
        onClick={() => publicar.mutate(revision.idImportacion)}>
        {publicar.isPending ? 'Publicando…' : 'Publicar edición'}
      </Button>
    </>}
    {publicar.data && revision && <>
      <Aviso>{publicar.data.filasAplicadas} valores en la edición publicada.</Aviso>
      <Button type="button" variant="outline" className="w-fit" onClick={() => verPublicacion(revision.edicion)}>
        Ver edición publicada
      </Button>
    </>}
  </section>
}

const FILAS_POR_PAGINA = 15
type Revision = Awaited<ReturnType<typeof revisarOficial>>

function RevisionEdicion({ revision, ocupado }: { revision: Revision; ocupado: boolean }) {
  const [pagina, setPagina] = useState(1)
  const [soloErrores, filtrarErrores] = useState(false)
  const { edicion, filas } = revision
  const errores = filas.filter(fila => fila.error !== null)
  const disponibles = soloErrores ? errores : filas
  const inicio = (pagina - 1) * FILAS_POR_PAGINA
  const visibles = disponibles.slice(inicio, inicio + FILAS_POR_PAGINA)
  return (
    <section aria-label="Revisión de edición oficial" className="grid gap-3">
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="font-medium">Catálogo y versión</dt><dd>{nombreCatalogo(edicion.catalogo)} · {edicion.version}</dd></div>
        <div><dt className="font-medium">Vigente desde</dt><dd>{edicion.vigenciaDesde}</dd></div>
        <div className="min-w-0 sm:col-span-2"><dt className="font-medium">Fuente oficial</dt><dd className="break-all">{edicion.fuente}</dd></div>
      </dl>
      <Aviso>{filas.length} filas revisadas · {errores.length} con errores.</Aviso>
      {errores.length > 0 && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={soloErrores} disabled={ocupado} onChange={evento => {
            filtrarErrores(evento.currentTarget.checked)
            setPagina(1)
          }} />
          Mostrar solo filas con errores
        </label>
      )}
      <div className="overflow-auto" tabIndex={0} aria-label="Filas del archivo revisado">
        <table className="w-full text-left text-sm">
          <thead><tr><th>Fila</th><th>Código</th><th>Nombre</th><th>Padre</th><th>Resultado</th></tr></thead>
          <tbody>
            {visibles.map(fila => (
              <tr key={fila.fila} className="border-t align-top">
                <td className="py-2 pr-3">{fila.fila}</td>
                <td className="pr-3">{fila.codigo || '—'}</td>
                <td className="break-words pr-3">{fila.nombre || '—'}</td>
                <td className="pr-3">{fila.padre ?? '—'}</td>
                <td>{fila.error ? mensajes[fila.error] ?? 'Fila rechazada' : 'Válida'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {disponibles.length > FILAS_POR_PAGINA && (
        <Paginacion
          resumen={`${inicio + 1}–${inicio + visibles.length} de ${disponibles.length} filas`}
          page={pagina}
          totalPaginas={Math.ceil(disponibles.length / FILAS_POR_PAGINA)}
          ocupado={ocupado}
          onCambiar={setPagina}
        />
      )}
    </section>
  )
}
