import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft, History, Pencil } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { Button } from '@/shared/ui'
import { useAuthStore } from '@/features/auth'
import { useCanales } from '@/features/catalogos'
import type { CupoEfectivo } from '@/features/cuenta/api/cupos.contract'
import { Aviso, Cargando } from '@/features/cuenta/components/Aviso'
import { EditarCupoDialog } from '@/features/cuenta/components/EditarCupoDialog'
import { HistorialCupoDialog } from '@/features/cuenta/components/HistorialCupoDialog'
import { TarjetaCupo } from '@/features/cuenta/components/TarjetaCupo'
import { useCuenta } from '@/features/cuenta/hooks/useCuentas'
import { useCupos, usePermisosCupos } from '@/features/cuenta/hooks/useCupos'
import { mensajeErrorCupos } from '@/features/cuenta/lib/cupos'
import { leerIdCuenta } from '@/features/cuenta/lib/filtros'

/** CTA-07 · Cupo que rige en cada canal de una cuenta, con lo consumido y lo disponible */
export function CuposCuentaPage() {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const { idCuenta: param } = useParams()
  // Un id no numérico o ≤ 0 no llega a la API: se trata igual que una cuenta inexistente
  const idCuenta = leerIdCuenta(param)
  const permisos = usePermisosCupos()
  const usuario = useAuthStore(state => state.user)
  const cupos = useCupos(permisos.ver ? idCuenta : null)
  // Solo para mostrar el número de la cuenta; si falla, la página sigue sin él
  const cuenta = useCuenta(permisos.ver ? idCuenta : null)
  const alcanceDirecto = usuario?.roles.some(rol => rol === 'ADMIN' || rol === 'SUPERVISOR')
  const puedeEditar = permisos.editar && (
    alcanceDirecto || (!!usuario?.idAgencia && usuario.idAgencia === cuenta.data?.idAgencia)
  )
  const { data: canales } = useCanales()
  // CAT-08 lista solo los canales activos; uno inactivo con cupo se muestra por su id
  const nombreCanal = (idCanal: number) =>
    canales.find((canal) => canal.idCanal === idCanal)?.nombreCanal ?? t("Canal {id}", { id: idCanal })
  // Editar (CTA-08) e historial (CTA-09) solo se muestran a los roles que el backend permite
  const [editando, setEditando] = useState<CupoEfectivo | null>(null)
  const [historialDe, setHistorialDe] = useState<number | null>(null)
  const [guardado, setGuardado] = useState<CupoEfectivo | null>(null)

  const editar = (cupo: CupoEfectivo) => {
    setGuardado(null)
    setEditando(cupo)
  }

  const alGuardar = (cupo: CupoEfectivo) => {
    setEditando(null)
    // Una vigencia ya vencida se guarda, pero sigue rigiendo el cupo del producto
    setGuardado(cupo)
  }

  const contenido = (() => {
    if (idCuenta === null || (cupos.isError && toApiError(cupos.error).status === 404)) {
      return <Aviso>{t("No existe una cuenta con ese ID.")}</Aviso>
    }
    if (!permisos.ver && permisos.historial && idCuenta !== null) return (
      <section className="rounded-2xl border border-border bg-card p-6">
        <h2 className="font-semibold text-heading">{t("Historial de cupos por canal")}</h2>
        <div className="mt-4 flex flex-wrap gap-3">{canales.map((canal) => (
          <Button key={canal.idCanal} variant="outline" onClick={() => setHistorialDe(canal.idCanal)}><History />{canal.nombreCanal}</Button>
        ))}</div>
      </section>
    )
    if (cupos.isError) return <Aviso tono="error">{mensajeErrorCupos(toApiError(cupos.error), 'ver', localize)}</Aviso>
    if (cupos.isPending) return <Cargando texto={t("Consultando los cupos…")} />
    if (cupos.data.length === 0) return <Aviso>{t("Esta cuenta no tiene cupos configurados en ningún canal.")}</Aviso>

    return (
      <div className="grid gap-6 lg:grid-cols-2">
        {cupos.data.map((cupo) => (
          <TarjetaCupo key={cupo.idCanal} cupo={cupo} nombreCanal={nombreCanal(cupo.idCanal)}>
            {(puedeEditar || permisos.historial) && (
              <>
                {puedeEditar && (
                  <Button variant="outline" size="lg" onClick={() => editar(cupo)} className="rounded-lg px-3">
                    <Pencil />
                    {t("Editar cupo")}
                  </Button>
                )}
                {permisos.historial && (
                  <Button
                    variant="outline"
                    size="lg"
                    onClick={() => setHistorialDe(cupo.idCanal)}
                    className="rounded-lg px-3"
                  >
                    <History />
                    {t("Ver historial")}
                  </Button>
                )}
              </>
            )}
          </TarjetaCupo>
        ))}
      </div>
    )
  })()

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <Button asChild variant="ghost" size="lg" className="-ml-2.5 w-fit rounded-lg text-muted-foreground">
        <Link to={idCuenta === null ? '/cuentas' : `/cuentas/${idCuenta}`}>
          <ArrowLeft />
          {idCuenta === null ? t("Volver a la búsqueda") : t("Volver a la cuenta")}
        </Link>
      </Button>

      <header>
        <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t("Cupos por canal")}</h1>
        <p className="mt-2 text-base text-muted-foreground">
          {cuenta.data && <span className="font-medium text-heading">{t("Cuenta")} {cuenta.data.numeroCuenta} · </span>}
          {t("Lo que el cliente puede mover en cada canal. El disponible descuenta lo consumido hoy y en el mes.")}
        </p>
      </header>

      {guardado && <Aviso>{guardado.origen === "Personalizado" ? t("Guardamos el cupo personalizado de {canal}.", { canal: nombreCanal(guardado.idCanal) }) : t("Guardamos el cupo de {canal}, pero su vigencia ya terminó: rige el cupo del producto.", { canal: nombreCanal(guardado.idCanal) })}</Aviso>}
      {contenido}

      {idCuenta !== null && (
        <>
          <EditarCupoDialog
            idCuenta={idCuenta}
            cupo={puedeEditar ? editando : null}
            nombreCanal={editando ? nombreCanal(editando.idCanal) : ''}
            onCerrar={() => setEditando(null)}
            onGuardado={alGuardar}
          />
          <HistorialCupoDialog
            idCuenta={idCuenta}
            idCanal={historialDe}
            nombreCanal={historialDe === null ? '' : nombreCanal(historialDe)}
            onCerrar={() => setHistorialDe(null)}
          />
        </>
      )}
    </div>
  )
}
