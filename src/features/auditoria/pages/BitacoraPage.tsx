import { useExportacion } from '@/features/aprobaciones/useExportacion'
import type { Message } from '@/shared/i18n/catalog'
import { useTranslate, useLanguage, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Download } from 'lucide-react'

import { Button, ErrorApi, Input, Label, Paginacion } from '@/shared/ui'
import { obtenerContextoAgencias, hasAnyRole, hasPermission, PERMISOS, useAuthStore, usePermisos } from '@/features/auth'
import { buscarEventos, exportarEventos, obtenerOpcionesFiltros } from '@/features/auditoria/api/auditoria.api'
import { SelectorUsuario } from '@/features/auditoria/components/SelectorUsuario'
import { TablaEventos } from '@/features/auditoria/components/TablaEventos'
import type { OpcionCatalogo } from '@/features/auditoria/api/auditoria.contract'
import { aFiltros, consultaOpciones, DEPENDIENTES, esquemaFiltros, type CampoFiltro, type Filtros, type FormularioFiltros } from '@/features/auditoria/lib/filtros'
import { fechaEcuador, nombreEvento, nombreModulo } from '@/features/auditoria/lib/presentacion'

const PAGE_SIZE = 25
const ROLES_EXPORTACION: readonly string[] = ['ADMIN', 'AUDITOR']
const MAX_FILAS_EXPORTACION = 1000

type CampoLista = 'agencia' | 'tipoObjetivo' | 'idObjetivo' | 'canal'
// `lista`: se elige entre lo que existe en el rango; `sugerencias`: además admite escribir; el resto se escribe
const CAMPOS: ({ nombre: CampoFiltro; etiqueta: Message; tipo?: string; sugerencias?: boolean; lista?: never; selector?: boolean } | { nombre: CampoLista; etiqueta: Message; lista: true; selector?: never })[] = [
  { nombre: 'usuario', etiqueta: 'Usuario', selector: true },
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
  const t = useTranslate()
  const validar = useTranslateKnown()
  const idioma = useLanguage()
  const roles = useAuthStore((state) => state.user?.roles) ?? []
  const permisos = usePermisos()
  const contexto = useQuery({ queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal), retry: false })
  const puedeExportar = contexto.data?.agenciaEsMatriz && hasAnyRole(roles, ROLES_EXPORTACION) && hasPermission(permisos, PERMISOS.organizacionExportar)
  const [filtros, setFiltros] = useState<Filtros | null>(null)
  const [page, setPage] = useState(1)

  const { register, handleSubmit, control, setValue, formState: { errors } } = useForm<FormularioFiltros>({
    resolver: zodResolver(esquemaFiltros),
    defaultValues: {
      desde: fechaEcuador(-6), hasta: fechaEcuador(), usuario: '', agencia: '', modulo: '', codigoEvento: '', resultado: '',
      tipoObjetivo: '', idObjetivo: '', origen: '', canal: '', correlacion: '', idSolicitud: '',
    },
  })
  const busqueda = useQuery({
    queryKey: ['auditoria', 'busqueda', filtros, page],
    queryFn: () => buscarEventos({ ...filtros!, page, pageSize: PAGE_SIZE }),
    enabled: filtros !== null,
    gcTime: 0,
    retry: false,
  })
  const exportacion = useExportacion<'csv' | 'pdf'>({
    recurso: puedeExportar ? 'bitacora-auditoria' : undefined, formato: f => f,
    mutationFn: (formato, signal) => exportarEventos({ ...filtros!, formato }, signal),
  })

  const [desde, hasta, modulo, codigoEvento, tipoObjetivo, idObjetivo] = useWatch({ control, name: ['desde', 'hasta', 'modulo', 'codigoEvento', 'tipoObjetivo', 'idObjetivo'] })
  const consulta = consultaOpciones(desde, hasta, modulo, codigoEvento, tipoObjetivo, idObjetivo)
  const opciones = useQuery({
    queryKey: ['auditoria', 'opciones', consulta],
    queryFn: () => obtenerOpcionesFiltros(consulta!),
    enabled: consulta !== null,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    retry: false,
  })
  const simples = (valores: string[] | undefined) => (valores ?? []).map((v) => ({ codigo: v, nombre: v }))
  const listas: Record<CampoLista, OpcionCatalogo[]> = {
    // Las agencias vienen del catálogo según el alcance: el administrador ve todas, el supervisor las suyas
    agencia: (opciones.data?.agencias ?? []).map((a) => ({ codigo: a.codigo, nombre: a.nombre === a.codigo ? a.codigo : `${a.codigo} · ${a.nombre}` })),
    tipoObjetivo: opciones.data?.tiposObjetivo ?? [],
    idObjetivo: tipoObjetivo ? simples(opciones.data?.idsObjetivo) : [],
    canal: simples(opciones.data?.canales),
  }
  const registrarCampo = (nombre: CampoFiltro) => register(nombre, {
    onChange: () => DEPENDIENTES[nombre]?.forEach((dependiente) => setValue(dependiente, '')),
  })

  const modulos = [...(opciones.data?.modulos ?? [])].sort((x, y) => nombreModulo(x, idioma).localeCompare(nombreModulo(y, idioma), idioma))
  const codigos = [...(opciones.data?.codigosEvento ?? [])].sort((x, y) => nombreEvento(x, idioma).localeCompare(nombreEvento(y, idioma), idioma))
  const totalPaginas = busqueda.data ? Math.max(1, Math.ceil(busqueda.data.total / PAGE_SIZE)) : 1

  const buscar = handleSubmit((form) => {
    setPage(1)
    setFiltros(aFiltros(form))
    exportacion.reset()
  })

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t('Bitácora de auditoría')}</h1>
        <p className="text-muted-foreground">{t('Las horas se muestran en hora de Ecuador; la bitácora las guarda en UTC. Cada consulta queda registrada.')}</p>
      </div>

      <form noValidate onSubmit={(e) => void buscar(e)} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(['desde', 'hasta'] as const).map((nombre) => (
            <div key={nombre} className="flex flex-col gap-1.5">
              <Label htmlFor={`aud-${nombre}`}>{nombre === 'desde' ? t('Desde') : t('Hasta')} {t('(obligatorio)')}</Label>
              <Input id={`aud-${nombre}`} type="date" aria-invalid={!!errors[nombre]} {...registrarCampo(nombre)} />
              {errors[nombre] && <p role="alert" className="text-xs text-destructive">{validar(errors[nombre].message ?? '')}</p>}
            </div>
          ))}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="aud-modulo">{t('Módulo')}</Label>
            <select id="aud-modulo" className={SELECT} {...register('modulo')}>
              <option value="">{t('Todos')}</option>
              {modulos.map((m) => <option key={m} value={m}>{nombreModulo(m, idioma)}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="aud-codigoEvento">{t('Tipo de evento')}</Label>
            <select id="aud-codigoEvento" className={SELECT} {...register('codigoEvento')}>
              <option value="">{t('Todos')}</option>
              {codigos.map((c) => <option key={c} value={c}>{nombreEvento(c, idioma)}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="aud-resultado">{t('Resultado')}</Label>
            <select id="aud-resultado" className={SELECT} {...register('resultado')}>
              <option value="">{t('Todos')}</option>
              <option value="Exitoso">{t('Exitoso')}</option>
              <option value="Fallido">{t('Fallido')}</option>
            </select>
          </div>
          <label>Cédula del cliente<input className={SELECT} autoComplete="off" inputMode="numeric" pattern="[0-9]{6,20}" {...register('cedula')} /></label>
          <label>{t('Número de cuenta')}<input className={SELECT} autoComplete="off" pattern="[0-9-]{4,32}" {...register('numeroCuenta')} /></label>
          {CAMPOS.map((campo) => (
            <div key={campo.nombre} className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor={`aud-${campo.nombre}`}>{t(campo.etiqueta)}</Label>
              {campo.selector ? (
                <SelectorUsuario id={`aud-${campo.nombre}`} onChange={(id) => setValue('usuario', id)} />
              ) : campo.lista ? (
                <select id={`aud-${campo.nombre}`} className={SELECT} disabled={campo.nombre === 'idObjetivo' && !tipoObjetivo} {...registrarCampo(campo.nombre)}>
                  <option value="">
                    {campo.nombre === 'idObjetivo' && !tipoObjetivo ? t('Elige primero el tipo') : opciones.isFetching && !opciones.data ? t('Cargando…') : t('Todos')}
                  </option>
                  {listas[campo.nombre].map((o) => <option key={o.codigo} value={o.codigo}>{o.nombre}</option>)}
                </select>
              ) : (
                <Input
                  id={`aud-${campo.nombre}`}
                  type={campo.tipo}
                  autoComplete="off"
                  aria-invalid={!!errors[campo.nombre]}
                  {...(campo.sugerencias ? { list: 'aud-trazas', placeholder: t('Elige o pega el código') } : {})}
                  {...register(campo.nombre)}
                />
              )}
              {errors[campo.nombre] && <p role="alert" className="text-xs text-destructive">{validar(errors[campo.nombre]?.message ?? '')}</p>}
            </div>
          ))}
        </div>
        <datalist id="aud-trazas">
          {(opciones.data?.correlaciones ?? []).map((valor) => <option key={valor} value={valor} />)}
        </datalist>
        <p className="text-xs text-muted-foreground">
          {t('Módulo, tipo de evento, tipo de objetivo y los demás se encadenan: cada lista muestra lo registrado entre las fechas elegidas según lo que ya elegiste arriba. Las agencias son las que tu rol puede consultar')}
          {opciones.data && t('; ID del objetivo y de traza, hasta los {limite} más recientes', { limite: opciones.data.limite })}
          {t('. En ID de traza también puedes pegar el código de soporte de un error.')}
        </p>
        {opciones.isError && <ErrorApi error={opciones.error} reintentar={() => void opciones.refetch()} />}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busqueda.isFetching}>{t('Buscar')}</Button>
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
                  {t('Exportar {formato}', { formato: formato.toUpperCase() })}
                </Button>
              ))}
              <span className="text-xs text-muted-foreground">{t('Exporta la última búsqueda, hasta {max} eventos.', { max: MAX_FILAS_EXPORTACION.toLocaleString(idioma === 'en' ? 'en-US' : 'es-EC') })}</span>
            </>
          )}
        </div>
      </form>

      {busqueda.isError && <ErrorApi error={busqueda.error} />}
      {exportacion.aviso}
      {busqueda.isFetching && !busqueda.data && <p role="status">{t('Buscando eventos…')}</p>}
      {busqueda.data && (
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
          {busqueda.data.items.length
            ? <TablaEventos eventos={busqueda.data.items} titulo={t('Resultados de la bitácora de auditoría')} conAgencia />
            : <p role="status">{t('No se encontraron eventos con los filtros indicados.')}</p>}
          <Paginacion
            resumen={t('{total} eventos · página {page} de {totalPaginas}', { total: busqueda.data.total, page, totalPaginas })}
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
