import { translateBaseProductGroupValue } from '@/shared/i18n/base-values'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, Eye, FileText, Link2, Pencil, Plus, SlidersHorizontal, Trash2 } from 'lucide-react'

import { toApiError, type ApiError } from '@/shared/api'
import { PestanaHistorial } from '@/features/auditoria'
import { Aviso, Button, Cargando } from '@/shared/ui'
import { usePuedeFuncion, hasPermission, PERMISOS, usePermisos } from '@/features/auth'
import {
  type ProductoAdmin,
  type SubProductoAdmin,
} from '@/features/organizacion/api/productos.contract'
import { EstadoProductoAcciones } from '@/features/organizacion/components/EstadoProductoAcciones'
import { PRODUCTOS_ENDPOINTS } from '@/features/organizacion/api/productos.contract'
import { EstadoProductoBadge } from '@/features/organizacion/components/EstadoProductoBadge'
import {
  ParametrosSubProductoDialog,
  VinculosProductoDialog,
} from '@/features/organizacion/components/ParametrosSubProductoDialog'
import { ProductoFormDialog, type ModoProducto } from '@/features/organizacion/components/ProductoFormDialog'
import { SubProductoFormDialog } from '@/features/organizacion/components/SubProductoFormDialog'
import { CatalogosGrupo } from '@/features/organizacion/components/CatalogosGrupo'
import { CamposAdicionales } from '@/features/parametros/components/CamposAdicionales'
import {
  useEliminarProducto,
  useGruposProducto,
  useProductoAdmin,
} from '@/features/organizacion/hooks/useProductosAdmin'
import { condicionesConsulta } from '@/features/organizacion/lib/productos-consulta'
import { ETIQUETA_TIPO, mensajeErrorProducto, esErrorProductoPropio, rutaGrupo, type AvisoProducto } from '@/features/organizacion/lib/producto-form'

const AYUDA_PARAMETROS = {
  Credito: 'Cada modelo comercial personaliza sus tasas, recargos, seguros y tablas de amortización.',
  Cuenta: 'Cada modelo comercial define sus cupos por canal, restricciones, tasas de ahorro y comisiones.',
  Tarjeta: 'Cada modelo comercial define su BIN, cupos por canal, tasas de tarjeta y comisiones.',
  Inversion: 'Cada modelo comercial define sus montos, tasas por plazo, restricciones y numeración.',
} as const

/**
 * Un producto con sus subproductos. En productos de crédito cada subproducto se parametriza
 * (montos, plazos, tasas y tablas de amortización). ASESOR consulta; solo ADMIN cambia.
 */
export function DetalleProductoPage() {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const language = useLanguage()
  const { idProducto } = useParams()
  const producto = useProductoAdmin(Number(idProducto))

  const volver = (
    <Link
      to={rutaGrupo(producto.data?.codigoGrupo)}
      className="flex w-fit items-center gap-2 text-sm text-muted-foreground hover:text-heading"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {producto.data?.nombreGrupo ? t('Productos · {nombre}', { nombre: producto.data.codigoGrupo ? translateBaseProductGroupValue(language, producto.data.codigoGrupo, 'nombre', producto.data.nombreGrupo) : producto.data.nombreGrupo }) : t('Productos')}
    </Link>
  )

  if (producto.isError) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        {volver}
        <Aviso tono="error" error={producto.error}>{esErrorProductoPropio(toApiError(producto.error)) ? tKnown(mensajeErrorProducto(toApiError(producto.error))) : toApiError(producto.error).message}</Aviso>
      </div>
    )
  }
  if (producto.isPending) return <Cargando texto={t('Cargando producto…')} />
  return <Detalle producto={producto.data} volver={volver} />
}

function Detalle({ producto, volver }: { producto: ProductoAdmin; volver: ReactNode }) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const language = useLanguage()
  const permisos = usePermisos()
  const esAdmin = hasPermission(permisos, PERMISOS.productosEditar)
  const puedeSolicitarEstado = hasPermission(permisos, PERMISOS.productosEstado)
  const puedeEliminar = usePuedeFuncion('productos.eliminar', esAdmin)
  const puedeConfigurar = usePuedeFuncion('productos.configurar', esAdmin)
  const [formulario, setFormulario] = useState<ModoProducto | null>(null)
  const [nuevoSub, setNuevoSub] = useState(false)
  const [parametrizar, setParametrizar] = useState<SubProductoAdmin | null>(null)
  const [vinculos, setVinculos] = useState(false)
  const [porEliminar, setPorEliminar] = useState(false)
  const eliminar = useEliminarProducto()
  const navegar = useNavigate()
  const grupos = useGruposProducto()
  const grupo = grupos.data?.find((g) => g.idGrupoProducto === producto.idGrupoProducto) ?? null

  const confirmarEliminar = () =>
    eliminar.mutate(producto.idProducto, {
      onSuccess: () => navegar(rutaGrupo(producto.codigoGrupo)),
      onError: (e) => {
        setPorEliminar(false)
        setError(toApiError(e))
      },
    })
  const [confirmacion, setConfirmacion] = useState<AvisoProducto | null>(null)
  const [error, setError] = useState<ApiError | null>(null)

  const alGuardar = (mensaje: AvisoProducto) => {
    setFormulario(null)
    setNuevoSub(false)
    setParametrizar(null)
    setError(null)
    setConfirmacion(mensaje)
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      {volver}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[36px] leading-tight font-bold tracking-tight text-heading">{producto.nombreProducto}</h1>
            <EstadoProductoBadge estado={producto.estado} estadoCatalogo={producto.estadoCatalogo} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {producto.codigoProducto} · {tKnown(ETIQUETA_TIPO[producto.tipoProducto])} · {condicionesConsulta(producto, language)}
            {producto.permiteOperacionesPresenciales ? t(' · en ventanilla') : ''}
          </p>
          <p className="mt-3 text-base text-heading">
            {producto.descripcion ?? <span className="text-muted-foreground">{t('Sin descripción.')}</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setVinculos(true)}>
            <Link2 />
            {t("Tasas y cargos")}
          </Button>
        <EstadoProductoAcciones ruta={PRODUCTOS_ENDPOINTS.producto(producto.idProducto)}
          estado={producto.estadoCatalogo ?? (producto.estado === 'A' ? 'Activo' : 'Suspendido')}
          puedeSolicitar={puedeSolicitarEstado} />
        {(esAdmin || puedeEliminar) ? (
          <>
            {esAdmin && <>
            <Button variant="ghost" disabled={producto.estadoCatalogo !== 'Borrador'} onClick={() => setFormulario({ tipo: 'editar', producto })}>
              <Pencil />
              {t('Editar')}
            </Button>
            </>}
            {puedeEliminar && producto.estadoCatalogo === 'Borrador' &&
              (porEliminar ? (
                <>
                  <Button variant="destructive" disabled={eliminar.isPending} onClick={confirmarEliminar}>
                    {t("Sí, eliminar")}
                  </Button>
                  <Button variant="ghost" onClick={() => setPorEliminar(false)}>
                    {t("No")}
                  </Button>
                </>
              ) : (
                <Button variant="ghost" onClick={() => setPorEliminar(true)} title={t('Solo si nunca se usó')}>
                  <Trash2 />
                  {t('Eliminar')}
                </Button>
              ))}
          </>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Eye className="size-4" aria-hidden />
            {t("Solo consulta")}
          </p>
        )}
        </div>
      </header>

      {grupo && (
        <section aria-label={t('Catálogos de {nombre}', { nombre: translateBaseProductGroupValue(language, grupo.codigo, 'nombre', grupo.nombre) })} className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">{t('Catálogos de {nombre}: lo que crees aquí se puede vincular a los modelos comerciales.', { nombre: translateBaseProductGroupValue(language, grupo.codigo, 'nombre', grupo.nombre) })}</p>
          <CatalogosGrupo grupo={grupo} />
        </section>
      )}

      {confirmacion && <Aviso>{t(confirmacion.mensaje, confirmacion.valores)}</Aviso>}
      {error && <Aviso tono="error" error={error}>{esErrorProductoPropio(error) ? tKnown(mensajeErrorProducto(error)) : error.message}</Aviso>}
      <CamposAdicionales recurso="productos" idRecurso={producto.idProducto} />

      <section aria-labelledby="titulo-subproductos" className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="titulo-subproductos" className="text-lg font-semibold text-heading">{t('Modelos comerciales')}</h2>
            <p className="text-sm text-muted-foreground">{tKnown(AYUDA_PARAMETROS[producto.tipoProducto])}</p>
          </div>
          {esAdmin && (
            <Button variant="outline" onClick={() => setNuevoSub(true)}>
              <Plus />
              {t('Modelo comercial')}
            </Button>
          )}
        </div>

        {producto.subproductos.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('Sin modelos comerciales. Agrega un modelo en Borrador para definir su elegibilidad.')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <caption className="sr-only">{t('Modelos de {nombre}', { nombre: producto.nombreProducto })}</caption>
              <thead className="border-b border-border text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">{t('Código')}</th>
                  <th scope="col" className="px-3 py-2 font-medium">{t('Nombre')}</th>
                  <th scope="col" className="px-3 py-2 font-medium">{t('Estado')}</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">{t('Acciones')}</th>
                </tr>
              </thead>
              <tbody>
                {producto.subproductos.map((sub) => (
                  <tr key={sub.idSubProducto} className="border-b border-border last:border-0">
                    <td className="px-3 py-2 font-medium text-heading">{sub.codigoSubProducto}</td>
                    <td className="px-3 py-2 text-heading">
                      {sub.nombreSubProducto}
                      {sub.tipoTarjeta && (
                        <span className="ml-2 text-xs text-muted-foreground">({sub.tipoTarjeta === 'Debito' ? t('débito') : t('crédito')})</span>
                      )}
                    </td>
                    <td className="px-3 py-2"><EstadoProductoBadge estado={sub.estado} estadoCatalogo={sub.estadoCatalogo} /></td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <Button asChild variant="ghost" size="sm">
                          <Link to={`/productos/subproductos/${sub.idSubProducto}/ficha`} aria-label={t('Ficha de {codigo}', { codigo: sub.codigoSubProducto })}>
                            <FileText />
                            {t('Ficha')}
                          </Link>
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => sub.estadoCatalogo === 'Borrador' ? setParametrizar(sub) : navegar(`/productos/subproductos/${sub.idSubProducto}/condiciones`)} aria-label={t('Parámetros de {codigo}', { codigo: sub.codigoSubProducto })}>
                          <SlidersHorizontal />
                          {t('Parámetros')}
                        </Button>
                        {(producto.tipoProducto === 'Cuenta' || producto.tipoProducto === 'Inversion') && <Button asChild variant="ghost" size="sm"><Link to={`/productos/subproductos/${sub.idSubProducto}/numeracion`} aria-label={t('Numeración de {codigo}', { codigo: sub.codigoSubProducto })}>{t('Numeración')}</Link></Button>}
                        <EstadoProductoAcciones ruta={PRODUCTOS_ENDPOINTS.subproducto(sub.idSubProducto)}
                          estado={sub.estadoCatalogo ?? (sub.estado === 'A' ? 'Activo' : 'Suspendido')}
                          puedeSolicitar={puedeSolicitarEstado} />
                      </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <PestanaHistorial tipo="ProductosFinancieros.Producto" id={producto.idProducto} />

      <VinculosProductoDialog
        producto={producto}
        abierto={vinculos}
        soloLectura={!puedeConfigurar}
        onCerrar={() => setVinculos(false)}
        onGuardado={(mensaje) => {
          setVinculos(false)
          alGuardar(mensaje)
        }}
      />
      <ParametrosSubProductoDialog
        producto={producto}
        subproducto={parametrizar}
        soloLectura={!puedeConfigurar}
        onCerrar={() => setParametrizar(null)}
        onGuardado={alGuardar}
      />
      {esAdmin && (
        <>
          <ProductoFormDialog modo={formulario} onCerrar={() => setFormulario(null)} onGuardado={alGuardar} />
          <SubProductoFormDialog producto={nuevoSub ? producto : null} onCerrar={() => setNuevoSub(false)} onGuardado={alGuardar} />
        </>
      )}
    </div>
  )
}
