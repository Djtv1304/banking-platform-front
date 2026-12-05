import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Download } from 'lucide-react'

import { Button, ErrorApi, Input, Label, Paginacion } from '@/shared/ui'
import { hasAnyRole, hasPermission, PERMISOS, useAuthStore, usePermisos } from '@/features/auth'
import { useAgencias } from '@/features/catalogos'
import { buscarEventos, exportarEventos, obtenerOpcionesFiltros, obtenerTiposEvento } from '@/features/auditoria/api/auditoria.api'
import { TablaEventos } from '@/features/auditoria/components/TablaEventos'
import { aFiltros, consultaOpciones, DEPENDIENTES, esquemaFiltros, type CampoFiltro, type Filtros, type FormularioFiltros } from '@/features/auditoria/lib/filtros'
import { fechaEcuador } from '@/features/auditoria/lib/presentacion'

const PAGE_SIZE = 25
const ROLES_EXPORTACION: readonly string[] = ['ADMIN', 'AUDITOR']
const MAX_FILAS_EXPORTACION = 1000

type CampoLista = 'agencia' | 'tipoObjetivo' | 'idObjetivo' | 'canal'
// `lista`: se elige entre lo que existe en el rango; `sugerencias`: además admite escribir; el resto se escribe
const CAMPOS: ({ nombre: CampoFiltro; etiqueta: string; tipo?: string; sugerencias?: boolean; lista?: never } | { nombre: CampoLista; etiqueta: string; lista: true })[] = [
  { nombre: 'usuario', etiqueta: 'Usuario (ID interno)', tipo: 'number' },
  { nombre: 'agencia', etiqueta: 'Agencia', lista: true },
  { nombre: 'tipoObjetivo', etiqueta: 'Tipo de objetivo', lista: true },
  { nombre: 'idObjetivo', etiqueta: 'ID del objetivo', lista: true },
  { nombre: 'origen', etiqueta: 'Origen (IP)' },
  { nombre: 'canal', etiqueta: 'Canal', lista: true },
  { nombre: 'correlacion', etiqueta: 'ID de traza', sugerencias: true },
  { nombre: 'idSolicitud', etiqueta: 'Solicitud de aprobación', tipo: 'number' },
]
const SELECT = 'h-9 rounded-xl border border-border bg-field px-3 text-sm text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50'

/** E8-01 · Bitácora de auditoría: búsqueda con rango obligatorio, detalle y exportación limitada. */
export function BitacoraPage() {
  const roles = useAuthStore((state) => state.user?.roles) ?? []
  const permisos = usePermisos()
  const puedeExportar = hasAnyRole(roles, ROLES_EXPORTACION) && hasPermission(permisos, PERMISOS.organizacionExportar)
  const [filtros, setFiltros] = useState<Filtros | null>(null)
  const [page, setPage] = useState(1)

  const { register, handleSubmit, control, setValue, formState: { errors } } = useForm<FormularioFiltros>({
    resolver: zodResolver(esquemaFiltros),
    defaultValues: {
      desde: fechaEcuador(-6), hasta: fechaEcuador(), usuario: '', agencia: '', modulo: '', codigoEvento: '', resultado: '',
      tipoObjetivo: '', idObjetivo: '', origen: '', canal: '', correlacion: '', idSolicitud: '',
    },
  })
  const tipos = useQuery({ queryKey: ['auditoria', 'tipos-evento'], queryFn: obtenerTiposEvento, staleTime: 5 * 60_000 })
  const busqueda = useQuery({
    queryKey: ['auditoria', 'busqueda', filtros, page],
    queryFn: () => buscarEventos({ ...filtros!, page, pageSize: PAGE_SIZE }),
    enabled: filtros !== null,
    gcTime: 0,
    retry: false,
  })
  const exportacion = useMutation({ mutationFn: (formato: 'csv' | 'pdf') => exportarEventos({ ...filtros!, formato }) })

  const [desde, hasta, tipoObjetivo, idObjetivo] = useWatch({ control, name: ['desde', 'hasta', 'tipoObjetivo', 'idObjetivo'] })
  const consulta = consultaOpciones(desde, hasta, tipoObjetivo, idObjetivo)
  const opciones = useQuery({
    queryKey: ['auditoria', 'opciones', consulta],
    queryFn: () => obtenerOpcionesFiltros(consulta!),
    enabled: consulta !== null,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    retry: false,
  })
  const agencias = useAgencias()
  const listas: Record<CampoLista, string[]> = {
    agencia: opciones.data?.agencias ?? [],
    tipoObjetivo: opciones.data?.tiposObjetivo ?? [],
    idObjetivo: tipoObjetivo ? opciones.data?.idsObjetivo ?? [] : [],
    canal: opciones.data?.canales ?? [],
  }
  const textoAgencia = (codigo: string) => {
    const nombre = agencias.data.find((a) => a.idAgencia === codigo)?.nombre
    return nombre ? `${codigo} · ${nombre}` : codigo
  }
  const registrarCampo = (nombre: CampoFiltro) => register(nombre, {
    onChange: () => DEPENDIENTES[nombre]?.forEach((dependiente) => setValue(dependiente, '')),
  })

  const modulo = useWatch({ control, name: 'modulo' })
  const modulos = [...new Set((tipos.data ?? []).map((t) => t.modulo))].sort((x, y) => x.localeCompare(y, 'es'))
  const codigos = (tipos.data ?? []).filter((t) => !modulo || t.modulo === modulo).map((t) => t.codigo).sort((x, y) => x.localeCompare(y, 'es'))
  const totalPaginas = busqueda.data ? Math.max(1, Math.ceil(busqueda.data.total / PAGE_SIZE)) : 1

  const buscar = handleSubmit((form) => {
    setPage(1)
    setFiltros(aFiltros(form))
    exportacion.reset()
  })

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">Bitácora de auditoría</h1>
        <p className="text-muted-foreground">Las horas se muestran en hora de Ecuador; la bitácora las guarda en UTC. Cada consulta queda registrada.</p>
      </div>

      <form noValidate onSubmit={(e) => void buscar(e)} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(['desde', 'hasta'] as const).map((nombre) => (
            <div key={nombre} className="flex flex-col gap-1.5">
              <Label htmlFor={`aud-${nombre}`}>{nombre === 'desde' ? 'Desde' : 'Hasta'} (obligatorio)</Label>
              <Input id={`aud-${nombre}`} type="date" aria-invalid={!!errors[nombre]} {...registrarCampo(nombre)} />
              {errors[nombre] && <p role="alert" className="text-xs text-destructive">{errors[nombre].message}</p>}
            </div>
          ))}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="aud-modulo">Módulo</Label>
            <select id="aud-modulo" className={SELECT} {...register('modulo')}>
              <option value="">Todos</option>
              {modulos.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="aud-codigoEvento">Tipo de evento</Label>
            <select id="aud-codigoEvento" className={SELECT} {...register('codigoEvento')}>
              <option value="">Todos</option>
              {codigos.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="aud-resultado">Resultado</Label>
            <select id="aud-resultado" className={SELECT} {...register('resultado')}>
              <option value="">Todos</option>
              <option value="Exitoso">Exitoso</option>
              <option value="Fallido">Fallido</option>
            </select>
          </div>
          {CAMPOS.map((campo) => (
            <div key={campo.nombre} className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor={`aud-${campo.nombre}`}>{campo.etiqueta}</Label>
              {campo.lista ? (
                <select id={`aud-${campo.nombre}`} className={SELECT} disabled={campo.nombre === 'idObjetivo' && !tipoObjetivo} {...registrarCampo(campo.nombre)}>
                  <option value="">
                    {campo.nombre === 'idObjetivo' && !tipoObjetivo ? 'Elige primero el tipo' : opciones.isFetching && !opciones.data ? 'Cargando…' : 'Todos'}
                  </option>
                  {listas[campo.nombre].map((valor) => <option key={valor} value={valor}>{campo.nombre === 'agencia' ? textoAgencia(valor) : valor}</option>)}
                </select>
              ) : (
                <Input
                  id={`aud-${campo.nombre}`}
                  type={campo.tipo}
                  autoComplete="off"
                  aria-invalid={!!errors[campo.nombre]}
                  {...(campo.sugerencias ? { list: 'aud-trazas', placeholder: 'Elige o pega el código' } : {})}
                  {...register(campo.nombre)}
                />
              )}
              {errors[campo.nombre] && <p role="alert" className="text-xs text-destructive">{errors[campo.nombre]?.message}</p>}
            </div>
          ))}
        </div>
        <datalist id="aud-trazas">
          {(opciones.data?.correlaciones ?? []).map((valor) => <option key={valor} value={valor} />)}
        </datalist>
        <p className="text-xs text-muted-foreground">
          Las listas muestran lo registrado entre las fechas elegidas{opciones.data ? `; ID del objetivo y de traza, hasta los ${opciones.data.limite} más recientes` : ''}. En ID de traza también puedes pegar el código de soporte de un error.
        </p>
        {opciones.isError && <ErrorApi error={opciones.error} reintentar={() => void opciones.refetch()} />}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busqueda.isFetching}>Buscar</Button>
          {puedeExportar && (
            <>
              {(['csv', 'pdf'] as const).map((formato) => (
                <Button
                  key={formato}
                  type="button"
                  variant="outline"
                  disabled={!busqueda.data || exportacion.isPending}
                  onClick={() => exportacion.mutate(formato)}
                >
                  <Download className="size-4" />
                  Exportar {formato.toUpperCase()}
                </Button>
              ))}
              <span className="text-xs text-muted-foreground">Exporta la última búsqueda, hasta {MAX_FILAS_EXPORTACION.toLocaleString('es-EC')} eventos.</span>
            </>
          )}
        </div>
      </form>

      {busqueda.isError && <ErrorApi error={busqueda.error} />}
      {exportacion.isError && <ErrorApi error={exportacion.error} />}
      {busqueda.isFetching && !busqueda.data && <p role="status">Buscando eventos…</p>}
      {busqueda.data && (
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
          {busqueda.data.items.length
            ? <TablaEventos eventos={busqueda.data.items} titulo="Resultados de la bitácora de auditoría" conAgencia />
            : <p role="status">No se encontraron eventos con los filtros indicados.</p>}
          <Paginacion
            resumen={`${busqueda.data.total} eventos · página ${page} de ${totalPaginas}`}
            page={page}
            totalPaginas={totalPaginas}
            ocupado={busqueda.isFetching}
            onCambiar={setPage}
          />
        </section>
      )}
    </div>
  )
}
