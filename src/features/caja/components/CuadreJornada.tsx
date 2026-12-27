import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { ErrorApi } from '@/shared/ui/error-api'
import { useState } from 'react'
import { Check, ClipboardList, LoaderCircle, Lock, RefreshCw, Undo2 } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { cn } from '@/shared/lib'
import { Aviso, Button, Cargando, DialogoConfirmacion, InsigniaEstado } from '@/shared/ui'
import { mensajeErrorCaja } from '@/features/caja/api/caja.api'
import type { Cuadre, Jornada } from '@/features/caja/api/caja.contract'
import { Bloque, Dato, ErrorBloque } from '@/features/caja/components/Bloques'
import { DevolucionPendiente } from '@/features/caja/components/DevolucionPendiente'
import { FormularioConteo, FormularioDevolucion } from '@/features/caja/components/FormulariosCuadre'
import { useCerrarJornada, useCuadre, useDevolucion, useGenerarCuadre } from '@/features/caja/hooks/useCaja'
import { ESTADO_CUADRE, estadoCuadre, olvidarConteo, olvidarDevolucion, PASOS_CUADRE, pasoCuadre, renglonesHoja, textoDiferencia, TITULO_PASO, type PasoCuadre } from '@/features/caja/lib/cuadre'
import { formatearFechaHora, formatearMonto } from '@/features/caja/lib/formato'

const monto = (valor: number | null | undefined, language: 'es' | 'en') => (valor == null ? '—' : formatearMonto(valor, language))

function Pasos({ actual }: { actual: PasoCuadre }) {
  const traducir = useTranslateKnown()
  const t = useTranslate()
  const indice = PASOS_CUADRE.indexOf(actual)
  return (
    <ol className="flex flex-wrap gap-2 text-sm">
      {PASOS_CUADRE.map((paso, i) => (
        <li
          key={paso}
          aria-current={i === indice ? 'step' : undefined}
          className={cn(
            'flex items-center gap-1.5 rounded-full border px-3 py-1',
            i === indice ? 'border-ring bg-field font-semibold text-heading' : 'border-border text-muted-foreground',
          )}
        >
          {i < indice ? <Check aria-hidden className="size-3.5" /> : <span aria-hidden>{i + 1}.</span>}
          {traducir(TITULO_PASO[paso])}
          {i < indice && <span className="sr-only">{t("(hecho)")}</span>}
        </li>
      ))}
    </ol>
  )
}

function HojaCuadre({ cuadre }: { cuadre: Cuadre }) {
  const traducir = useTranslateKnown()
  const language = useLanguage()
  const t = useTranslate()
  const estado = estadoCuadre(cuadre.estadoCuadre)
  return (
    <div className="flex flex-col gap-4">
      <table className="w-full text-sm">
        <caption className="sr-only">{t("Hoja de cuadre")}</caption>
        <tbody className="divide-y divide-border">
          {renglonesHoja(cuadre).map(({ concepto, monto: valor, signo }) => (
            <tr key={concepto}>
              <th scope="row" className="py-2 text-left font-normal text-muted-foreground">
                {traducir(concepto)}
              </th>
              <td className="py-2 text-right tabular-nums">
                {signo && valor ? `${signo} ` : ''}
                {monto(valor, language)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="grid gap-4 sm:grid-cols-3">
        <Dato etiqueta={t("Debería haber")}>{monto(cuadre.saldoEsperado, language)}</Dato>
        <Dato etiqueta={t("Contado")}>{monto(cuadre.saldoFinalFisico, language)}</Dato>
        <Dato etiqueta={t("Resultado")}>
          <span className="flex flex-wrap items-center gap-2">
            <InsigniaEstado tono={estado.tono}>{Object.hasOwn(ESTADO_CUADRE, cuadre.estadoCuadre.trim().toUpperCase()) ? traducir(estado.texto) : estado.texto}</InsigniaEstado>
            <span className="text-sm font-normal text-muted-foreground">{textoDiferencia(cuadre.diferenciaDinero, language)}</span>
          </span>
        </Dato>
      </dl>
      {cuadre.fechaHoraCuadre && <p className="text-xs text-muted-foreground">{t("Cuadre iniciado el")} {formatearFechaHora(cuadre.fechaHoraCuadre, language)}</p>}
    </div>
  )
}

/**
 * E7-09 · Fin del día de la ventanilla, paso a paso: hoja de cuadre, conteo, autorización de la diferencia,
 * devolución a la bóveda y cierre. El paso sale del cuadre que guarda el back, así que se retoma
 * donde quedó.
 */
export function CuadreJornada({ jornada }: { jornada: Jornada }) {
  const language = useLanguage()
  const t = useTranslate()
  const idJornada = jornada.idJornadaCaja
  const cuadre = useCuadre(idJornada)
  const generar = useGenerarCuadre(idJornada)
  const idCuadre = cuadre.data?.idCuadreCaja ?? null
  const devolucion = useDevolucion(idJornada, idCuadre)
  const cierre = useCerrarJornada(idJornada, idCuadre)
  const [recontar, setRecontar] = useState(false)
  const [confirmarCierre, setConfirmarCierre] = useState(false)

  if (cuadre.isPending) {
    return (
      <Bloque id="cuadre-titulo" titulo={t("Cuadre y cierre")}>
        <Cargando texto={t("Consultando el cuadre…")} />
      </Bloque>
    )
  }
  if (cuadre.isError) {
    return (
      <Bloque id="cuadre-titulo" titulo={t("Cuadre y cierre")}>
        <ErrorBloque error={cuadre.error} que="consultar el cuadre" cargando={cuadre.isFetching} reintentar={() => void cuadre.refetch()} />
      </Bloque>
    )
  }

  const hoja = cuadre.data
  const pendiente = devolucion.data?.pendientes[0]
  // Con la diferencia autorizada o el efectivo en la bóveda, el back ya no admite otro conteo
  const admiteConteo = hoja?.idAutorizadoPor == null && !devolucion.data?.entregada && !pendiente
  // Hubo operaciones después del conteo: hay que volver a contar antes de cerrar
  const desactualizado = cierre.isError && toApiError(cierre.error).code === 'CUADRE_DESACTUALIZADO'
  const paso = hoja && admiteConteo && (recontar || desactualizado) ? 'contar' : pasoCuadre(hoja, devolucion.data)

  const cerrar = async () => {
    try {
      await cierre.mutateAsync()
      olvidarConteo(idJornada)
      if (idCuadre !== null) olvidarDevolucion(idCuadre)
    } finally {
      setConfirmarCierre(false)
    }
  }

  return (
    <Bloque id="cuadre-titulo" titulo={t("Cuadre y cierre")}>
      <Pasos actual={paso} />

      {hoja === null ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {t("Al terminar de atender, empieza el cuadre: verás cuánto efectivo debería haber en tu ventanilla según tus operaciones del día.")}
          </p>
          {generar.isError && <ErrorApi error={generar.error} mensaje={mensajeErrorCaja(generar.error, 'cuadrar la caja', true, language)} />}
          <Button onClick={() => generar.mutate()} disabled={generar.isPending} className="min-h-11 w-fit rounded-xl px-6 font-semibold">
            {generar.isPending ? <LoaderCircle className="animate-spin" /> : <ClipboardList />}
            {t("Empezar el cuadre")}
          </Button>
        </div>
      ) : (
        <>
          <HojaCuadre cuadre={hoja} />

          {paso === 'contar' && (
            <FormularioConteo
              jornada={jornada}
              cuadre={hoja}
              onCancelar={
                recontar || desactualizado
                  ? () => {
                      setRecontar(false)
                      cierre.reset()
                    }
                  : undefined
              }
            />
          )}

          {paso === 'autorizar' && (
            <div className="flex flex-col gap-4">
              <Aviso>
                {t("Tu cuadre tiene diferencia (")}{textoDiferencia(hoja.diferenciaDinero, language).toLowerCase()}{t("). Un supervisor de tu agencia debe autorizarla antes de que devuelvas el efectivo.")}
              </Aviso>
              <div className="flex flex-wrap gap-3">
                <Button disabled={cuadre.isFetching} onClick={() => void cuadre.refetch()} className="min-h-11 rounded-xl px-6 font-semibold">
                  <RefreshCw className={cn(cuadre.isFetching && 'animate-spin')} />
                  {t("Ver si ya la autorizó")}
                </Button>
                {admiteConteo && (
                  <Button variant="outline" onClick={() => setRecontar(true)} className="min-h-11 rounded-xl px-6">
                    <Undo2 />
                    {t("Corregir el conteo")}
                  </Button>
                )}
              </div>
            </div>
          )}

          {paso === 'devolver' &&
            (devolucion.isPending ? (
              <Cargando texto={t("Consultando la devolución…")} />
            ) : devolucion.isError ? (
              <ErrorBloque error={devolucion.error} que="consultar la devolución" cargando={devolucion.isFetching} reintentar={() => void devolucion.refetch()} />
            ) : pendiente ? (
              <DevolucionPendiente
                idJornada={idJornada}
                idCuadre={hoja.idCuadreCaja}
                solicitud={pendiente}
                consultando={devolucion.isFetching}
                onConsultar={() => void devolucion.refetch()}
              />
            ) : (
              <FormularioDevolucion
                jornada={jornada}
                cuadre={hoja}
                onEnviar={() => cierre.reset()}
                onCorregirConteo={admiteConteo ? () => setRecontar(true) : undefined}
                onYaEntregado={() => setConfirmarCierre(true)}
              />
            ))}

          {paso === 'cerrar' && (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-muted-foreground">
                {t("Tu ventanilla quedó en cero. Al cerrar la jornada ya no podrás registrar operaciones en ella hoy.")}
              </p>
              <Button onClick={() => setConfirmarCierre(true)} disabled={cierre.isPending} className="min-h-11 w-fit rounded-xl px-6 font-semibold">
                <Lock />
                {t("Cerrar la jornada")}
              </Button>
            </div>
          )}
          {cierre.isError && (
            <Aviso tono="error">
              {desactualizado && !admiteConteo
                ? 'Hubo operaciones después de tu conteo y el cuadre ya no admite otro. Avisa a tu supervisor.'
                : mensajeErrorCaja(cierre.error, 'cerrar la jornada', true, language)}
            </Aviso>
          )}
        </>
      )}

      <DialogoConfirmacion
        abierto={confirmarCierre}
        onAbiertoChange={(abierto) => !cierre.isPending && setConfirmarCierre(abierto)}
        titulo={t("¿Cerrar la jornada?")}
        descripcion={t("La ventanilla queda cerrada por hoy y el cuadre no admite más cambios.")}
        textoConfirmar={t("Cerrar la jornada")}
        destructiva
        procesando={cierre.isPending}
        onConfirmar={() => cerrar().catch(() => undefined)}
      />
    </Bloque>
  )
}
