import { useEffect, useRef, useState } from 'react'

import type { DetalleAlertaGestion } from '@/features/alertas-gestion/api/alertas-gestion.contract'
import { FormularioAccion } from '@/features/alertas-gestion/components/FormularioAccion'
import { useCambiarAlerta, useDetalleAlerta } from '@/features/alertas-gestion/hooks/useAlertasGestion'
import {
  fechaHora,
  mensajeError,
  mensajeErrorCambio,
  NOMBRE_ESTADO,
  NOMBRE_TIPO,
  nombreRegla,
  textoCambio,
  TONO_ESTADO,
  valorConUnidad,
} from '@/features/alertas-gestion/lib/presentacion'
import { toApiError } from '@/shared/api'
import type { Message } from '@/shared/i18n/catalog'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, Cargando, ErrorApi, InsigniaEstado, LineaDeTiempo } from '@/shared/ui'

type Formulario = 'atender' | 'reasignar'

const HECHO = {
  tomar: 'La alerta quedó en atención a tu cargo.',
  atender: 'La alerta quedó atendida.',
  reasignar: 'La alerta quedó reasignada.',
} as const satisfies Record<DetalleAlertaGestion['acciones'][number], Message>

/** Datos, historial y lo que el servidor permite hacer a quien consulta. */
export function DetalleAlerta({ idAlerta }: { idAlerta: number }) {
  const t = useTranslate()
  const idioma = useLanguage()
  const detalle = useDetalleAlerta(idAlerta)
  const cambio = useCambiarAlerta(idAlerta)
  const [formulario, setFormulario] = useState<Formulario | null>(null)
  const [hecho, setHecho] = useState<Message | null>(null)
  const zonaFormulario = useRef<HTMLDivElement>(null)
  const resultado = useRef<HTMLDivElement>(null)

  // El botón pulsado desaparece: el foco pasa al formulario que abrió o al resultado, no al fondo de la página
  useEffect(() => {
    if (formulario) zonaFormulario.current?.querySelector<HTMLElement>('input, textarea')?.focus()
  }, [formulario])
  useEffect(() => {
    if (hecho) resultado.current?.focus()
  }, [hecho])

  if (detalle.isPending) return <Cargando texto={t('Cargando detalle de la alerta…')} />
  if (!detalle.data) {
    return <ErrorApi error={detalle.error} mensaje={mensajeError(detalle.error, t)} reintentar={() => void detalle.refetch()} />
  }

  const alerta = detalle.data
  const acciones = detalle.isError ? [] : alerta.acciones
  // Si la alerta dejó de ser suya, el envío y la recarga fallan igual: se dice una vez
  const repetido = detalle.isError && cambio.error && toApiError(detalle.error).code === toApiError(cambio.error).code
  const sinNombre = t('Sin nombre disponible')
  const abrir = (cual: Formulario | null) => {
    cambio.limpiar()
    setHecho(null)
    setFormulario(cual)
  }
  const terminar = (mensaje: Message) => () => {
    setFormulario(null)
    setHecho(mensaje)
  }

  return (
    <div className="flex flex-col gap-4 text-sm wrap-anywhere">
      <div className="flex flex-wrap items-center gap-2">
        <InsigniaEstado tono={TONO_ESTADO[alerta.estado]}>{t(NOMBRE_ESTADO[alerta.estado])}</InsigniaEstado>
        {!alerta.vigente && <InsigniaEstado tono="exito">{t('Ya se corrigió')}</InsigniaEstado>}
        <span className="font-medium text-heading">{nombreRegla(alerta.codigoRegla, alerta.nombreRegla, t)}</span>
      </div>
      {!alerta.vigente && alerta.estado !== 'Atendida' && (
        <p className="text-muted-foreground">{t('Lo que originó la alerta ya no ocurre. Sigue abierta hasta que alguien la atienda.')}</p>
      )}

      <dl className="grid gap-3 rounded-xl border border-border bg-muted/30 p-4 sm:grid-cols-2">
        {([
          ['Dónde', alerta.descripcion],
          ['Detectada', fechaHora(alerta.creadaUtc, idioma)],
          ['Valor observado', valorConUnidad(alerta.valorObservado, alerta.unidad, idioma, t)],
          ['Límite aplicado', valorConUnidad(alerta.umbralAplicado, alerta.unidad, idioma, t)],
          ['Responsable', `${alerta.nombreResponsable ?? sinNombre} · ${t(NOMBRE_TIPO[alerta.idCargoResponsable === null ? 'usuario' : 'cargo'])}`],
        ] satisfies [Message, string][]).map(([titulo, valor]) => (
          <div key={titulo}>
            <dt className="text-xs text-muted-foreground">{t(titulo)}</dt>
            <dd className="wrap-break-word">{valor}</dd>
          </div>
        ))}
      </dl>

      {hecho && <div ref={resultado} tabIndex={-1} className="rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"><Aviso>{t(hecho)}</Aviso></div>}
      {cambio.error && !repetido && <ErrorApi error={cambio.error} mensaje={detalle.isError ? mensajeError(cambio.error, t) : mensajeErrorCambio(cambio.error, cambio.accion, acciones, t)} />}
      {detalle.isError && <ErrorApi error={detalle.error} mensaje={mensajeError(detalle.error, t)} reintentar={() => void detalle.refetch()} />}

      {formulario ? (
        <div ref={zonaFormulario}>
          <FormularioAccion
            key={formulario}
            accion={formulario}
            procesando={cambio.procesando}
            disponible={acciones.includes(formulario)}
            onCancelar={() => abrir(null)}
            onEnviar={(comentario, responsable) => {
              const { version } = alerta
              if (formulario === 'atender') cambio.enviar({ accion: 'atender', version, comentario }, terminar(HECHO.atender))
              else if (responsable) cambio.enviar({ accion: 'reasignar', version, comentario, responsable }, terminar(HECHO.reasignar))
            }}
          />
        </div>
      ) : acciones.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {acciones.includes('tomar') && (
            <Button
              type="button"
              variant="outline"
              disabled={cambio.procesando}
              aria-busy={cambio.procesando}
              onClick={() => {
                setHecho(null)
                cambio.enviar({ accion: 'tomar', version: alerta.version }, terminar(HECHO.tomar))
              }}
            >
              {t('Tomar')}
            </Button>
          )}
          {acciones.includes('atender') && <Button type="button" disabled={cambio.procesando} onClick={() => abrir('atender')}>{t('Atender')}</Button>}
          {acciones.includes('reasignar') && <Button type="button" variant="outline" disabled={cambio.procesando} onClick={() => abrir('reasignar')}>{t('Reasignar')}</Button>}
        </div>
      )}

      <h3 className="text-base font-semibold text-heading">{t('Historial de la alerta')}</h3>
      {alerta.historial.length === 0 ? (
        <p className="text-muted-foreground">{t('Todavía nadie ha hecho cambios en esta alerta.')}</p>
      ) : (
        <LineaDeTiempo
          etiqueta={t('Historial de la alerta')}
          eventos={alerta.historial.map((item, indice) => ({
            clave: String(indice),
            etiqueta: textoCambio(item, t),
            fecha: item.fechaUtc,
            responsable: item.nombreUsuario ?? sinNombre,
            comentario: item.comentario,
          }))}
        />
      )}
    </div>
  )
}
