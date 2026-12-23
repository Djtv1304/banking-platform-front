import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useMemo, useState } from 'react'
import { X } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { Aviso, AvisoRequiereAprobacion, Button, Cargando } from '@/shared/ui'
import { hasPermission, PERMISOS, usePermisos } from '@/features/auth'
import type { AsignacionCuenta, CambioAsignacion, ClaseCuenta } from '@/features/contabilidad/api/cuentas-producto.contract'
import { AsignarCuentaDialog } from '@/features/contabilidad/components/AsignarCuentaDialog'
import { useAsignacionesTipo, useAsignacionesTipos, useClasesCuenta, useSolicitarAsignaciones } from '@/features/contabilidad/hooks/useCuentasProducto'
import { usePlanCuentas } from '@/features/contabilidad/hooks/usePlanCuentas'
import { fechaLibro } from '@/features/contabilidad/lib/localizacion-libros'
import { construirArbol } from '@/features/contabilidad/lib/arbol'
import {
  asignacionVigente,
  descripcionClase,
  etiquetaAlcance,
  etiquetaPestana,
  excepciones,
  GRUPOS_CONTABLES,
  grupoClase,
  hoyEcuador,
  mensajeCuentasProducto,
  opcionesDelGrupo,
  pestanas,
  type Asignando,
  type OpcionAlcance,
  type ResumenAsignacion,
  type GrupoContable,
  type ProductoContable,
} from '@/features/contabilidad/lib/cuentas-producto'

interface Pendiente {
  cambio: CambioAsignacion
  resumen: ResumenAsignacion
}

function Cuenta({ a }: { a?: AsignacionCuenta }) {
  const t = useTranslate()
  return a ? (
    <span>
      <span className="font-mono">{a.codigoCuenta}</span> · {a.nombreCuenta}
    </span>
  ) : (
    <span className="font-semibold text-destructive">{t("Sin cuenta")}</span>
  )
}

/**
 * E3-05 · Cuentas contables por producto. Se elige el grupo (Cuentas, Tarjetas, Créditos,
 * Inversiones) y el producto: se ven su capital y los roles comunes de su tipo o segmento.
 */
export function CuentasProductoPage() {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const language = useLanguage()
  const puedeEditar = hasPermission(usePermisos(), PERMISOS.cuentasProductoEditar)
  const puedeCrearCuenta = hasPermission(usePermisos(), PERMISOS.contabilidadEditar)
  const clases = useClasesCuenta()
  const plan = usePlanCuentas()
  const arbol = useMemo(() => construirArbol(plan.data ?? []), [plan.data])
  const lista = useMemo(() => pestanas(clases.data ?? []), [clases.data])

  const [grupo, setGrupo] = useState<GrupoContable>(GRUPOS_CONTABLES[0])
  const [seleccion, setSeleccion] = useState<string | null>(null)
  const vistas = lista.filter((v) => (grupo.tipos as readonly string[]).includes(v.codigoTipoProducto))
  const idsTipo = [...new Set(vistas.map((v) => v.idTipoProducto))]
  const consultas = useAsignacionesTipos(idsTipo)
  const productosPorTipo = new Map<number, ProductoContable[]>(idsTipo.map((id, i) => [id, consultas[i]?.data?.productos ?? []]))
  const gruposOpciones = opcionesDelGrupo(grupo, lista, productosPorTipo)
  const todas = gruposOpciones.flatMap((g) => g.opciones)
  const elegida = todas.find((o) => o.valor === seleccion) ?? todas[0]
  const activa = elegida?.pestana
  const datos = useAsignacionesTipo(activa?.idTipoProducto ?? null)
  const solicitar = useSolicitarAsignaciones(activa?.idTipoProducto ?? 0)

  const [pendientes, setPendientes] = useState<Pendiente[]>([])
  const [asignando, setAsignando] = useState<Asignando | null>(null)
  const [resultado, setResultado] = useState<{ idSolicitud: number } | { tono: 'error'; error: ReturnType<typeof toApiError> } | null>(null)

  if (clases.isError) return <Aviso tono="error">{toApiError(clases.error).message}</Aviso>
  if (clases.isPending) return <Cargando texto={t("Cargando las cuentas de los productos…")} />

  const hoy = hoyEcuador()
  const delTipo = activa ? (clases.data ?? []).filter((k) => k.idTipoProducto === activa.idTipoProducto && k.codigoTipoCredito === activa.segmento) : []
  const porTipo = delTipo.filter((k) => k.nivel === 'TIPO')
  const porProducto = delTipo.filter((k) => k.nivel === 'PRODUCTO')
  const asignaciones = datos.data?.asignaciones ?? []
  // Solo el producto elegido; con «roles comunes» no hay capital por producto que mostrar
  const productos = elegida?.producto ? [elegida.producto] : []
  const grupos = [...new Set(porTipo.map(k => grupoClase(k)))]

  const opciones = (clase: ClaseCuenta): OpcionAlcance[] => [
    ...(clase.nivel === 'TIPO' && activa ? [{ clave: 'tipo', etiqueta: activa.etiqueta, tipo: activa, alcance: { nivel: 'TIPO' as const } }] : []),
    // Hasta el subproducto (Ahorros, Hipotecarios…): el modelo comercial no lleva cuentas propias
    ...productos.map((p) => ({ clave: `p${p.idProducto}`, etiqueta: `${p.codigoProducto} · ${p.nombreProducto}`, alcance: { nivel: 'PRODUCTO' as const, id: p.idProducto } })),
  ]
  const abrir = (clase: ClaseCuenta, inicial: string) => {
    setResultado(null)
    setAsignando({ clase, opciones: opciones(clase), inicial })
  }
  const limpiar = () => {
    setPendientes([])
    setResultado(null)
  }
  const cambiarGrupo = (nuevo: GrupoContable) => {
    setGrupo(nuevo)
    setSeleccion(null)
    limpiar()
  }
  const cambiarProducto = (valor: string) => {
    // Los cambios por enviar son de una vista: al pasar a otra vista se descartan
    if (todas.find((o) => o.valor === valor)?.pestana.clave !== activa?.clave) limpiar()
    setSeleccion(valor)
  }
  const enviar = () =>
    solicitar.mutate(
      pendientes.map((p) => p.cambio),
      {
        onSuccess: ({ idSolicitud }) => {
          setPendientes([])
          setResultado({ idSolicitud })
        },
        onError: (error) => {
          const e = toApiError(error)
          setResultado({ tono: 'error', error: e })
        },
      },
    )

  const nombreClase = (idClase: number) => {
    const k = delTipo.find((c) => c.idClase === idClase)
    return k ? descripcionClase(k, traducir) : t('Rol {id}', { id: idClase })
  }
  const accion = (clase: ClaseCuenta, inicial: string) =>
    puedeEditar && (
      <Button size="sm" variant="outline" onClick={() => abrir(clase, inicial)}>
        {t("Cambiar")}</Button>
    )

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8">
      <header>
        <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t("Cuentas por producto")}</h1>
        <p className="mt-2 text-base text-muted-foreground">{t("Elige el grupo y el producto. El capital es propio de cada producto; los demás roles son comunes a su tipo (o a su segmento en créditos) y los comparten todos sus productos: cambiar uno los cambia para todos.")}
          {!puedeEditar && <> {t('Tienes acceso de solo consulta.')}</>}
        </p>
      </header>

      <div className="flex flex-wrap items-end gap-4">
        <nav aria-label={t("Grupos de productos")} className="flex flex-wrap gap-2">
          {GRUPOS_CONTABLES.map((g) => (
            <Button key={g.clave} variant={g.clave === grupo.clave ? 'default' : 'outline'} aria-pressed={g.clave === grupo.clave} onClick={() => cambiarGrupo(g)}>
              {t(g.nombre)}
            </Button>
          ))}
        </nav>
        <label className="flex min-w-72 flex-col gap-1 text-sm font-semibold text-heading">{t("Producto")}
          <select
            className="h-10 rounded-lg border border-border bg-card px-3 font-normal"
            value={elegida?.valor ?? ''}
            onChange={(e) => cambiarProducto(e.target.value)}
            disabled={todas.length === 0}
          >
            {gruposOpciones.map((g) => (
              <optgroup key={g.etiqueta} label={etiquetaPestana(g.opciones[0].pestana.codigoTipoProducto, g.opciones[0].pestana.segmento, traducir)}>
                {g.opciones.map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.producto ? o.etiqueta : t('Roles comunes de {tipo}', { tipo: etiquetaPestana(o.pestana.codigoTipoProducto, o.pestana.segmento, traducir, true) })}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>

      {!activa && <Aviso>{t("Este grupo todavía no tiene cuentas contables configuradas.")}</Aviso>}

      {datos.data?.solicitudPendiente && <AvisoRequiereAprobacion idSolicitud={datos.data.solicitudPendiente} />}
      {resultado && <Aviso tono={'error' in resultado ? resultado.tono : undefined}>{'error' in resultado ? mensajeCuentasProducto(resultado.error.code, resultado.error.message, traducir) : t('Solicitud #{id} enviada a aprobación: los cambios rigen cuando otra persona la apruebe.', { id: resultado.idSolicitud })}</Aviso>}
      {datos.isError && <Aviso tono="error">{toApiError(datos.error).message}</Aviso>}
      {datos.isPending && <Cargando texto={t("Cargando asignaciones…")} />}

      {pendientes.length > 0 && (
        <section aria-label={t("Cambios por enviar")} className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-6">
          <h2 className="text-base font-semibold text-heading">{t('Cambios por enviar')} ({pendientes.length})</h2>
          <ul className="flex flex-col gap-2 text-sm text-heading">
            {pendientes.map((p, i) => (
              <li key={i} className="flex items-center justify-between gap-3">
                <span>{t('{rol} · {alcance}: {cuenta} desde {fecha}', { rol: descripcionClase(p.resumen.clase, traducir), alcance: etiquetaAlcance(p.resumen.opcion, t, traducir), cuenta: p.resumen.cuenta ? `${p.resumen.cuenta.codigoCuenta} ${p.resumen.cuenta.nombreCuenta}` : t('quitar la excepción'), fecha: fechaLibro(language, p.resumen.desde) })}</span>
                <Button size="sm" variant="ghost" aria-label={t("Quitar de la solicitud")} onClick={() => setPendientes(pendientes.filter((_, j) => j !== i))}>
                  <X aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
          <Button className="w-fit" disabled={solicitar.isPending || Boolean(datos.data?.solicitudPendiente)} onClick={enviar}>
            {t("Enviar a aprobación")}</Button>
        </section>
      )}

      {datos.data && porProducto.length > 0 && (
        <section aria-label={t("Capital por producto")} className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-6">
          <h2 className="text-base font-semibold text-heading">{t("Capital por producto")}</h2>
          <table className="w-full text-left text-sm">
            <thead className="text-muted-foreground">
              <tr><th className="py-2">{t("Producto")}</th><th>{t("Cuenta")}</th><th>{t("Rige desde")}</th><th /></tr>
            </thead>
            <tbody>
              {porProducto.flatMap((k) =>
                productos.map((p) => {
                  const a = asignacionVigente(asignaciones, k.idClase, { nivel: 'PRODUCTO', id: p.idProducto }, hoy)
                  return (
                    <tr key={`${k.idClase}-${p.idProducto}`} className="border-t border-border">
                      <td className="py-2">{p.codigoProducto} · {p.nombreProducto}</td>
                      <td><Cuenta a={a} /></td>
                      <td>{a ? fechaLibro(language, a.vigenciaDesde) : '—'}</td>
                      <td className="text-right">{accion(k, `p${p.idProducto}`)}</td>
                    </tr>
                  )
                }),
              )}
            </tbody>
          </table>
        </section>
      )}

      {datos.data &&
        grupos.map((grupo) => (
          <section key={grupo} aria-label={grupoClase(porTipo.find(k => grupoClase(k) === grupo)!, traducir)} className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-6">
            <h2 className="text-base font-semibold text-heading">{grupoClase(porTipo.find(k => grupoClase(k) === grupo)!, traducir)}</h2>
            <table className="w-full text-left text-sm">
              <thead className="text-muted-foreground">
                <tr><th className="py-2">{t("Rol")}</th><th>{t("Cuenta del tipo")}</th><th>{t("Rige desde")}</th><th /></tr>
              </thead>
              <tbody>
                {porTipo
                  .filter((k) => grupoClase(k) === grupo)
                  .map((k) => {
                    const a = asignacionVigente(asignaciones, k.idClase, { nivel: 'TIPO' }, hoy)
                    return (
                      <tr key={k.idClase} className="border-t border-border">
                        <td className="py-2">
                          {k.codigoRol === 'CARTERA' && k.nombreCuentaBase ? k.nombreCuentaBase : descripcionClase(k, traducir)}
                          {k.soloConTasa && <span className="text-muted-foreground">{t("· si la tasa es mayor que 0")}</span>}
                        </td>
                        <td><Cuenta a={a} /></td>
                        <td>{a ? fechaLibro(language, a.vigenciaDesde) : '—'}</td>
                        <td className="text-right">{accion(k, 'tipo')}</td>
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          </section>
        ))}

      {datos.data && (
        <section aria-label={t("Excepciones")} className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-6">
          <h2 className="text-base font-semibold text-heading">{t("Excepciones y programadas")}</h2>
          {(() => {
            const filas = [
              ...excepciones(asignaciones, delTipo),
              ...asignaciones.filter((a) => a.vigenciaDesde > hoy && delTipo.some((k) => k.idClase === a.idClase)),
            ].filter((a, i, todas) => todas.findIndex((b) => b.idCuentaProducto === a.idCuentaProducto) === i)
            if (filas.length === 0) return <p className="text-sm text-muted-foreground">{t("Ningún producto o subproducto tiene una cuenta propia.")}</p>
            return (
              <ul className="flex flex-col gap-1 text-sm text-heading">
                {filas.map((a) => (
                  <li key={a.idCuentaProducto}>
                    {nombreClase(a.idClase)} · {a.codigoSubProducto ?? a.codigoProducto ?? t('todo el tipo')}: <Cuenta a={a} /> {t("Rige desde {fecha}", { fecha: fechaLibro(language, a.vigenciaDesde) })}
                    {a.vigenciaHasta ? <> {t('hasta {fecha}', { fecha: fechaLibro(language, a.vigenciaHasta) })}</> : ''}
                  </li>
                ))}
              </ul>
            )
          })()}
        </section>
      )}

      {puedeEditar && (
        <AsignarCuentaDialog
          asignando={asignando}
          plan={plan.data ?? []}
          arbol={arbol}
          puedeCrearCuenta={puedeCrearCuenta}
          onCerrar={() => setAsignando(null)}
          onAgregar={(cambio, resumen) => {
            const llave = (c: CambioAsignacion) => `${c.idClase}-${c.idProducto ?? ''}-${c.idSubProducto ?? ''}`
            setPendientes([...pendientes.filter((p) => llave(p.cambio) !== llave(cambio)), { cambio, resumen }])
            setAsignando(null)
          }}
        />
      )}
    </div>
  )
}
