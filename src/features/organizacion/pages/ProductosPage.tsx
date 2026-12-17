import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Eye, Layers, Plus, Search } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { cn } from '@/shared/lib'
import { Aviso, Button, Cargando, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input } from '@/shared/ui'
import { hasPermission, PERMISOS, usePermisos } from '@/features/auth'
import { CatalogoProducto } from '@/features/catalogos'
import { condicionesConsulta } from '@/features/organizacion/lib/productos-consulta'
import type { GrupoProducto } from '@/features/organizacion/api/productos.contract'
import { CatalogosGrupo } from '@/features/organizacion/components/CatalogosGrupo'
import { EstadoProductoBadge } from '@/features/organizacion/components/EstadoProductoBadge'
import { ProductoFormDialog, type ModoProducto } from '@/features/organizacion/components/ProductoFormDialog'
import { useGruposProducto, useProductosAdmin } from '@/features/organizacion/hooks/useProductosAdmin'
import {
  filtrarProductos,
  mensajeErrorProducto,
  rutaProducto,
  subproductosDelGrupo,
} from '@/features/organizacion/lib/producto-form'

/**
 * Productos en pestañas: una por producto de primer nivel (Cuentas, Tarjetas, Créditos,
 * Inversiones…). Cada pestaña lista sus subproductos; al abrir uno se ve su página con los
 * modelos comerciales. ADMIN y ASESOR consultan; solo ADMIN crea. La pestaña va en la URL.
 */
export function ProductosPage() {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const esAdmin = hasPermission(usePermisos(), PERMISOS.productosEditar)
  const grupos = useGruposProducto()
  const [parametros, setParametros] = useSearchParams()
  const [tiposAbierto, setTiposAbierto] = useState(false)
  const queryClient = useQueryClient()

  const cerrarTipos = () => {
    setTiposAbierto(false)
    void queryClient.invalidateQueries({ queryKey: ['organizacion', 'productos'] })
  }

  const contenido = (() => {
    if (grupos.isError) return <Aviso tono="error">{tKnown(mensajeErrorProducto(toApiError(grupos.error)))}</Aviso>
    if (grupos.isPending) return <Cargando texto={t('Cargando productos…')} />
    if (grupos.data.length === 0) return <Aviso>{t('Todavía no hay tipos de productos. Crea el primero en «Tipos de productos».')}</Aviso>
    const codigo = parametros.get('grupo')
    const activo = grupos.data.find((g) => g.codigo === codigo) ?? grupos.data[0]
    return (
      <>
        <div role="tablist" aria-label={t('Productos')} className="flex gap-2 overflow-x-auto border-b border-border">
          {grupos.data.map((g) => (
            <button
              key={g.idGrupoProducto}
              type="button"
              role="tab"
              id={`pestana-${g.codigo}`}
              aria-selected={g.idGrupoProducto === activo.idGrupoProducto}
              aria-controls={`panel-${g.codigo}`}
              onClick={() => setParametros({ grupo: g.codigo }, { replace: true })}
              className={cn(
                '-mb-px shrink-0 border-b-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-ring',
                g.idGrupoProducto === activo.idGrupoProducto
                  ? 'border-primary text-heading'
                  : 'border-transparent text-muted-foreground hover:text-heading',
              )}
            >
              {g.nombre}
            </button>
          ))}
        </div>
        <PestanaGrupo key={activo.idGrupoProducto} grupo={activo} esAdmin={esAdmin} />
      </>
    )
  })()

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t('Productos')}</h1>
          <p className="mt-2 text-base text-muted-foreground">
            {t('Elige un producto, abre uno de sus subproductos y configura sus modelos comerciales.')}
          </p>
        </div>
        {esAdmin ? (
          <Button size="lg" variant="outline" onClick={() => setTiposAbierto(true)} className="rounded-lg px-4 font-semibold">
            <Layers />
            {t('Tipos de productos')}
          </Button>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Eye className="size-4" aria-hidden />
            {t('Solo consulta')}
          </p>
        )}
      </header>

      {contenido}

      <TranslationScope.Provider value="es">
        <Dialog open={tiposAbierto} onOpenChange={(a) => !a && cerrarTipos()}>
          <DialogContent className="max-h-[90vh] gap-5 overflow-y-auto p-6 sm:max-w-4xl">
            <DialogHeader>
              <DialogTitle className="text-lg font-semibold text-heading">Tipos de productos</DialogTitle>
              <DialogDescription>
                Cada tipo es una pestaña de Productos. La naturaleza (cuenta, tarjeta, crédito o inversión) fija qué datos
                pide y qué catálogos usa; no cambia después de crearlo.
              </DialogDescription>
            </DialogHeader>
            {tiposAbierto && <CatalogoProducto clave="grupos-producto" />}
          </DialogContent>
        </Dialog>
      </TranslationScope.Provider>
    </div>
  )
}

function PestanaGrupo({ grupo, esAdmin }: { grupo: GrupoProducto; esAdmin: boolean }) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const language = useLanguage()
  const productos = useProductosAdmin()
  const [busqueda, setBusqueda] = useState('')
  const [estadoFiltro, setEstadoFiltro] = useState('todos')
  const [formulario, setFormulario] = useState<ModoProducto | null>(null)
  const [confirmacion, setConfirmacion] = useState<string | null>(null)

  const lista = (() => {
    if (productos.isError) return <Aviso tono="error">{tKnown(mensajeErrorProducto(toApiError(productos.error)))}</Aviso>
    if (productos.isPending) return <Cargando texto={t('Cargando subproductos…')} />
    const delGrupo = subproductosDelGrupo(productos.data, grupo)
    if (delGrupo.length === 0) {
      return <Aviso>{t('{nombre} todavía no tiene subproductos.', { nombre: grupo.nombre })}{esAdmin ? ` ${t('Crea el primero con «Nuevo subproducto».')}` : ''}</Aviso>
    }
    const visibles = subproductosDelGrupo(filtrarProductos(delGrupo, busqueda), grupo, estadoFiltro)
    if (visibles.length === 0) return <Aviso>{t('Ningún subproducto coincide con los filtros.')}</Aviso>
    return (
      <ul className="grid gap-4 md:grid-cols-2">
        {visibles.map((p) => (
          <li key={p.idProducto}>
            <Link
              to={rutaProducto(p.idProducto)}
              aria-label={t('Abrir {nombre}', { nombre: p.nombreProducto })}
              className="flex h-full flex-col gap-3 rounded-2xl border border-border bg-card p-5 hover:border-primary/60 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-lg font-semibold text-heading">{p.nombreProducto}</p>
                  <p className="text-xs text-muted-foreground">{p.codigoProducto} · {condicionesConsulta(p, language)}</p>
                </div>
                <EstadoProductoBadge estado={p.estado} estadoCatalogo={tKnown(p.estadoCatalogo ?? (p.estado === 'A' ? 'Activo' : 'Suspendido'))} />
              </div>
              {p.subproductos.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('Sin modelos comerciales todavía.')}</p>
              ) : (
                <ul className="flex flex-wrap gap-1.5" aria-label={t('Modelos de {nombre}', { nombre: p.nombreProducto })}>
                  {p.subproductos.map((s) => (
                    <li key={s.idSubProducto} className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-heading">
                      {s.codigoSubProducto} · {s.nombreSubProducto}
                    </li>
                  ))}
                </ul>
              )}
              <span className="mt-auto flex items-center gap-1 text-sm font-medium text-primary">
                {t(p.subproductos.length === 1 ? '{cantidad} modelo comercial' : '{cantidad} modelos comerciales', { cantidad: p.subproductos.length })}
                <ChevronRight className="size-4" aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    )
  })()

  return (
    <section
      role="tabpanel"
      id={`panel-${grupo.codigo}`}
      aria-labelledby={`pestana-${grupo.codigo}`}
      className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold text-heading">{grupo.nombre}</h2>
          <p className="text-sm text-muted-foreground">{grupo.descripcion ?? t('Código {codigo}', { codigo: grupo.codigo })}</p>
        </div>
        {esAdmin && (
          <Button onClick={() => setFormulario({ tipo: 'crear', grupo })} className="rounded-lg px-4 font-semibold">
            <Plus />
            {t('Nuevo subproducto')}
          </Button>
        )}
      </div>
      <CatalogosGrupo grupo={grupo} traducirConsulta />
      {confirmacion && <Aviso>{confirmacion}</Aviso>}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder={t('Buscar por código, nombre o modelo comercial')}
            aria-label={t('Buscar en {nombre}', { nombre: grupo.nombre })}
            maxLength={100}
            className="h-11 rounded-xl pl-9"
          />
        </div>
        <label className="flex items-center gap-3 text-sm">
          {t('Estado')}
          <select className="rounded-lg border border-border bg-card p-2" value={estadoFiltro} onChange={(e) => setEstadoFiltro(e.target.value)}>
            {['todos', 'Borrador', 'Activo', 'Suspendido', 'Retirado'].map((e) => (
              <option key={e} value={e}>
                {tKnown(e === 'todos' ? 'Todos' : e)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {lista}
      {esAdmin && (
        <TranslationScope.Provider value="es">
          <ProductoFormDialog
            modo={formulario}
            onCerrar={() => setFormulario(null)}
            onGuardado={(mensaje) => {
              setFormulario(null)
              setConfirmacion(mensaje)
            }}
          />
        </TranslationScope.Provider>
      )}
    </section>
  )
}
