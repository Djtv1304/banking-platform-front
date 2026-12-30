import { useState } from 'react'
import { Link, useParams } from 'react-router'

import { useAuthStore, usePuedeFuncion } from '@/features/auth'
import type { OpcionesRegla, ReglaCalendario } from '@/features/organizacion/api/regla-calendario.contract'
import { PestanasSubProducto } from '@/features/organizacion/components/PestanasSubProducto'
import { ReglaCalendarioDialog } from '@/features/organizacion/components/ReglaCalendarioDialog'
import { useFichaSubProducto } from '@/features/organizacion/hooks/useProductosAdmin'
import { useReglaCalendario } from '@/features/organizacion/hooks/useReglaCalendario'
import {
  camposVisibles,
  ETIQUETA_CAMPO,
  etiquetaValor,
  mensajeErrorRegla,
  reglasSinHabilitar,
  TONO_REGLA,
} from '@/features/organizacion/lib/regla-calendario'
import { toApiError } from '@/shared/api'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, AvisoRequiereAprobacion, Button, Cargando, InsigniaEstado } from '@/shared/ui'
import { mostrarValor } from '@/shared/ui/comparador-cambios'

const seccionClassName = 'min-w-0 rounded-3xl border border-border bg-card p-4 sm:p-6'

/** Pestaña «Calendario»: cómo cuenta los días el subproducto y qué pasa si un vencimiento cae en día no hábil (PAR-I03) */
export function CalendarioSubProducto() {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const id = Number(useParams().idSubProducto)
  const ficha = useFichaSubProducto(id)
  const regla = useReglaCalendario(id)

  if (!Number.isSafeInteger(id) || id < 1) return <Aviso tono="error">{t('El identificador del subproducto no es válido.')}</Aviso>
  if (ficha.isPending) return <Cargando texto={t('Cargando configuración del subproducto...')} />
  if (ficha.isError) return <Aviso tono="error" error={ficha.error}>{toApiError(ficha.error).message}</Aviso>

  const { producto, subproducto } = ficha.data
  const error = regla.isError ? toApiError(regla.error) : null
  return (
    <div className="mx-auto flex min-w-0 w-full max-w-6xl flex-col gap-6">
      <Link className="text-link underline" to={`/productos/${producto.idProducto}`}>
        {t('Volver al producto')}
      </Link>
      <header>
        <p className="text-sm text-muted-foreground">{producto.nombreProducto}</p>
        <h1 className="text-3xl font-bold text-heading">{subproducto.nombreSubProducto}</h1>
      </header>
      <PestanasSubProducto id={id} tipo={producto.tipoProducto} activa="calendario" />
      {regla.isPending && <Cargando texto={t('Cargando la regla de calendario…')} />}
      {error && (
        <div className="flex flex-col items-start gap-3">
          <Aviso tono={reglasSinHabilitar(error) ? undefined : 'error'} error={error}>{mensajeErrorRegla(error, traducir)}</Aviso>
          {!reglasSinHabilitar(error) && (
            <Button variant="outline" onClick={() => void regla.refetch()}>
              {t('Reintentar')}
            </Button>
          )}
        </div>
      )}
      {regla.data &&
        (regla.data.opciones ? (
          <ReglaDelSubProducto id={id} regla={regla.data} opciones={regla.data.opciones} retirado={subproducto.estadoCatalogo === 'Retirado'} />
        ) : (
          <Aviso>{t('Este tipo de producto no usa reglas de calendario.')}</Aviso>
        ))}
    </div>
  )
}

function ReglaDelSubProducto({ id, regla, opciones, retirado }: { id: number; regla: ReglaCalendario; opciones: OpcionesRegla; retirado: boolean }) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const idioma = useLanguage()
  const usuario = useAuthStore((s) => s.user)
  const permiso = Boolean(usuario?.roles.includes('ADMIN') && usuario.permisos.includes('prd-condicion'))
  const puede = usePuedeFuncion('productos.programar', permiso) && permiso && !retirado
  const [abierto, setAbierto] = useState(false)
  const [enviada, setEnviada] = useState<number | null>(null)

  const fecha = (valor: string) => mostrarValor(valor.slice(0, 10), undefined, traducir, idioma === 'en' ? 'en-US' : 'es-EC')
  const campos = camposVisibles(opciones)
  const pendiente = regla.solicitudPendiente

  return (
    <>
      {enviada !== null && <AvisoRequiereAprobacion idSolicitud={enviada} />}
      {pendiente !== null && pendiente !== enviada && (
        <Aviso>
          {t('Hay un cambio de calendario por aprobar.')}{' '}
          <Link className="underline" to={`/aprobaciones/${pendiente}`}>
            {t('Ver solicitud #{id}', { id: pendiente })}
          </Link>
        </Aviso>
      )}
      {!puede && <Aviso>{t('Solo tiene permisos de lectura.')}</Aviso>}

      <section role="tabpanel" aria-label={t('Calendario')} className={seccionClassName}>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold text-heading">{t('Regla vigente')}</h2>
          {puede && (
            <Button className="h-auto min-h-9 whitespace-normal py-2" disabled={pendiente !== null} onClick={() => setAbierto(true)}>
              {t('Programar cambio')}
            </Button>
          )}
        </div>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {campos.map((campo) => (
            <div key={campo}>
              <dt className="text-sm text-muted-foreground">{t(ETIQUETA_CAMPO[campo])}</dt>
              <dd className="mt-1 font-medium text-heading">{etiquetaValor(regla.vigente[campo], t)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="historial-calendario" className={seccionClassName}>
        <h2 id="historial-calendario" className="mb-4 text-xl font-semibold text-heading">
          {t('Historial de cambios')}
        </h2>
        {regla.historial.length === 0 ? (
          <p className="text-muted-foreground">{t('Este subproducto no tiene cambios de calendario.')}</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{t('Reglas de calendario del subproducto, de la más reciente a la más antigua')}</caption>
              <thead className="bg-muted/50">
                <tr>
                  <th scope="col" className="p-3">{t('Vigente desde')}</th>
                  <th scope="col" className="p-3">{t('Estado')}</th>
                  {campos.map((campo) => (
                    <th key={campo} scope="col" className="p-3">{t(ETIQUETA_CAMPO[campo])}</th>
                  ))}
                  <th scope="col" className="p-3">{t('Responsable')}</th>
                </tr>
              </thead>
              <tbody>
                {regla.historial.map((fila) => (
                  <tr key={fila.idRegla} className="border-t border-border">
                    <th scope="row" className="p-3 font-medium whitespace-nowrap">{fecha(fila.vigenciaDesde)}</th>
                    <td className="p-3">
                      <InsigniaEstado tono={TONO_REGLA[fila.estado]}>{t(fila.estado)}</InsigniaEstado>
                    </td>
                    {campos.map((campo) => (
                      <td key={campo} className="p-3">{etiquetaValor(fila[campo], t)}</td>
                    ))}
                    <td className="p-3">{fila.responsable}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ReglaCalendarioDialog
        abierto={abierto}
        idSubProducto={id}
        regla={regla}
        opciones={opciones}
        onCerrar={() => setAbierto(false)}
        onEnviada={(idSolicitud) => {
          setAbierto(false)
          setEnviada(idSolicitud)
        }}
      />
    </>
  )
}
