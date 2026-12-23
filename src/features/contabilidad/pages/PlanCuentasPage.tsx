import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useDeferredValue, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Link } from 'react-router'

import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, Checkbox, Input, Label } from '@/shared/ui'
import { usePuedeFuncion, hasPermission, PERMISOS, usePermisos } from '@/features/auth'
import { AccionesCuenta, type TipoAccion } from '@/features/contabilidad/components/AccionesCuenta'
import { ArbolCuentas } from '@/features/contabilidad/components/ArbolCuentas'
import { ConfirmarCuentaDialog, type Confirmacion } from '@/features/contabilidad/components/ConfirmarCuentaDialog'
import { DetalleCuenta } from '@/features/contabilidad/components/DetalleCuenta'
import { EditarNombreCuentaDialog } from '@/features/contabilidad/components/EditarNombreCuentaDialog'
import { usePermisosImportacion } from '@/features/contabilidad/hooks/usePermisosImportacion'
import { NuevaSubcuentaDialog } from '@/features/contabilidad/components/NuevaSubcuentaDialog'
import { usePlanCuentas } from '@/features/contabilidad/hooks/usePlanCuentas'
import { construirArbol, filtrarArbol, idsPrimerNivel, normalizar, type NodoCuenta } from '@/features/contabilidad/lib/arbol'
import { mensajeErrorPlanCuentas, presentarResultadoCuenta, type ResultadoCuenta } from '@/features/contabilidad/lib/mensajes'

/** Ramas abiertas a mano para un filtro concreto; al cambiar el filtro se vuelve a lo de partida */
interface Abiertos {
  clave: string
  ids: ReadonlySet<number>
}

/** E2-02 · Plan de cuentas (CON-03): CONTADOR, AUDITOR y ADMIN consultan; mantener exige contabilidad:editar */
export function PlanCuentasPage() {
  const t = useTranslate()
  const language = useLanguage()
  const puedeMantener = hasPermission(usePermisos(), PERMISOS.contabilidadEditar)
  const puedeEliminar = usePuedeFuncion('contabilidad.cuentas.eliminar', puedeMantener)
  // Los roles del plan de cuentas son los mismos que los del libro mayor
  const puedeVerMayor = usePuedeFuncion('contabilidad.libros.consultar', true)
  const permisosImportacion = usePermisosImportacion()
  const puedeImportar = permisosImportacion.preparar || permisosImportacion.consultar

  const plan = usePlanCuentas()
  const arbol = useMemo(() => construirArbol(plan.data ?? []), [plan.data])

  const [texto, setTexto] = useState('')
  const [soloImputables, setSoloImputables] = useState(false)
  const textoDiferido = useDeferredValue(texto)
  const filtro = useMemo(
    () => filtrarArbol(arbol.raices, { texto: textoDiferido, soloImputables }),
    [arbol.raices, textoDiferido, soloImputables],
  )

  const clave = `${normalizar(textoDiferido)}|${soloImputables}`
  const [abiertosManual, setAbiertosManual] = useState<Abiertos | null>(null)
  const abiertosBase = useMemo(() => filtro?.abiertos ?? idsPrimerNivel(arbol.raices), [filtro, arbol.raices])
  const abiertos = abiertosManual?.clave === clave ? abiertosManual.ids : abiertosBase

  const alternar = (id: number, abrir: boolean) => {
    const ids = new Set(abiertos)
    if (abrir) ids.add(id)
    else ids.delete(id)
    setAbiertosManual({ clave, ids })
  }

  const [seleccionada, setSeleccionada] = useState<number | null>(null)
  const nodo = seleccionada === null ? undefined : arbol.porId.get(seleccionada)
  const padre = nodo?.idPadre == null ? undefined : arbol.porId.get(nodo.idPadre)

  // Los diálogos guardan la cuenta tal como estaba al abrirlos
  const [subcuentaDe, setSubcuentaDe] = useState<NodoCuenta | null>(null)
  const [renombrando, setRenombrando] = useState<NodoCuenta | null>(null)
  const [confirmacion, setConfirmacion] = useState<Confirmacion | null>(null)
  const [resultado, setResultado] = useState<ResultadoCuenta | null>(null)

  const abrirAccion = (tipo: TipoAccion) => {
    if (!nodo) return
    setResultado(null)
    if (tipo === 'subcuenta') setSubcuentaDe(nodo)
    else if (tipo === 'nombre') setRenombrando(nodo)
    else setConfirmacion({ tipo, nodo })
  }

  const alTerminar = (mensaje: ResultadoCuenta, eliminada = false) => {
    setSubcuentaDe(null)
    setRenombrando(null)
    setConfirmacion(null)
    if (eliminada) setSeleccionada(null)
    setResultado(mensaje)
  }

  const contenido = (() => {
    if (plan.isError) {
      return (
        <Aviso tono="error">
          {mensajeErrorPlanCuentas(toApiError(plan.error), 'consulta', language)}
          <Button variant="outline" size="sm" onClick={() => plan.refetch()} className="w-fit">
            {t("Reintentar")}</Button>
        </Aviso>
      )
    }
    if (plan.isPending) return <Cargando texto={t("Cargando el plan de cuentas…")} />
    if (arbol.raices.length === 0) return <Aviso>{t("Todavía no hay cuentas en el plan.")}</Aviso>
    if (filtro && filtro.coincidencias.size === 0) {
      return <Aviso>{t("Ninguna cuenta coincide con la búsqueda. Prueba con otro código o nombre.")}</Aviso>
    }
    return (
      <ArbolCuentas
        raices={arbol.raices}
        abiertos={abiertos}
        visibles={filtro?.visibles ?? null}
        coincidencias={filtro?.coincidencias ?? null}
        seleccionada={seleccionada}
        onAlternar={alternar}
        onSeleccionar={setSeleccionada}
      />
    )
  })()

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t("Plan de cuentas")}</h1>
          <p className="mt-2 text-base text-muted-foreground"> {puedeMantener
              ? t('Catálogo de cuentas contables de la cooperativa. Busca una cuenta por código o nombre y revisa su saldo, o crea y mantén las subcuentas propias.')
              : t('Catálogo de cuentas contables de la cooperativa. Busca una cuenta por código o nombre y revisa su saldo.')}
            {!puedeMantener && !puedeEliminar && !puedeImportar && <> {t('Tienes acceso de solo consulta.')}</>}
          </p>
        </div>
        {puedeImportar && (
          <Button asChild variant="outline"><Link to="/contabilidad/importar-catalogo">{t("Importar catálogo")}</Link></Button>
        )}
      </header>

      {resultado && <Aviso>{presentarResultadoCuenta(resultado, language)}</Aviso>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-label={t("Cuentas")} className="flex min-w-0 flex-col gap-5 rounded-3xl border border-border bg-card p-4 sm:p-6">
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative min-w-60 flex-1">
              <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                aria-label={t("Buscar por código o nombre")}
                placeholder={t("Buscar por código o nombre")}
                value={texto}
                onChange={(evento) => setTexto(evento.target.value)}
                maxLength={100}
                className="h-11 rounded-xl border-border bg-field pl-9 text-base md:text-base dark:bg-field"
              />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox id="solo-imputables" checked={soloImputables} onCheckedChange={(valor) => setSoloImputables(valor === true)} />
              <Label htmlFor="solo-imputables" className="text-sm text-heading">{t("Solo imputables")}
              </Label>
            </div>
          </div>
          <p aria-live="polite" className="text-xs text-muted-foreground">
            {filtro && filtro.coincidencias.size > 0 &&
              t(filtro.coincidencias.size === 1 ? '{cantidad} cuenta coincide' : '{cantidad} cuentas coinciden', { cantidad: filtro.coincidencias.size })}
          </p>
          {contenido}
        </section>

        <aside aria-label={t("Detalle de la cuenta")} className="h-fit rounded-3xl border border-border bg-card p-6 lg:sticky lg:top-6">
          {nodo ? (
            <DetalleCuenta
              nodo={nodo}
              padre={padre}
              verMayor={puedeVerMayor}
              acciones={(puedeMantener || puedeEliminar) && <AccionesCuenta nodo={nodo} onAccion={abrirAccion} />}
            />
          ) : (
            <p className="text-sm text-muted-foreground">{t("Elige una cuenta del árbol para ver su detalle.")}</p>
          )}
        </aside>
      </div>

      {(puedeMantener || puedeEliminar) && (
        <>
          <NuevaSubcuentaDialog padre={subcuentaDe} onCerrar={() => setSubcuentaDe(null)} onHecho={alTerminar} />
          <EditarNombreCuentaDialog nodo={renombrando} onCerrar={() => setRenombrando(null)} onHecho={alTerminar} />
          <ConfirmarCuentaDialog confirmacion={confirmacion} onCerrar={() => setConfirmacion(null)} onHecho={alTerminar} />
        </>
      )}
    </div>
  )
}
