import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { Link } from 'react-router'

import { toApiError } from '@/shared/api'
import { Aviso, Button, DialogoConfirmacion } from '@/shared/ui'
import { hasAnyRole, useAuthStore, usePuedeFuncion } from '@/features/auth'
import type { Asiento } from '@/features/contabilidad/api/asientos.contract'
import { CONTABILIDAD_ROLES } from '@/features/contabilidad/api/contabilidad.contract'
import { useAnularAsiento, useEnviarAsiento, useSolicitarReverso } from '@/features/contabilidad/hooks/useAsientoManual'
import {
  accionesDeAsiento,
  detalleErroresAsiento,
  esAsientoDeOperacion,
  MAXIMO_MOTIVO,
  MENSAJE_ASIENTO_DE_OPERACION,
  mensajeErrorAsientoManual,
} from '@/features/contabilidad/lib/asiento-manual'
import { useReversoSolicitado } from '@/features/contabilidad/store/reversos-solicitados.store'

type Dialogo = 'anular' | 'reversar' | null
type Exito = 'enviado' | 'contabilizado' | 'anulado' | 'reverso-pendiente' | 'reverso'
type Resultado = { tono: 'info'; exito: Exito } | { tono: 'error'; error: ReturnType<typeof toApiError>; accion: 'enviar' | 'anular' | 'reversar' }

/** E4-04 · Acciones del detalle: editar, enviar a aprobación y anular un borrador; solicitar el reverso de un manual contabilizado */
export function AccionesAsiento({ asiento }: { asiento: Asiento }) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const roles = useAuthStore((estado) => estado.user?.roles)
  const puedeCrear = usePuedeFuncion('contabilidad.asientos.registrar', hasAnyRole(roles ?? [], CONTABILIDAD_ROLES.asientosManuales))
  const puedeReversar = usePuedeFuncion('contabilidad.asientos.reversar', hasAnyRole(roles ?? [], CONTABILIDAD_ROLES.reversos))
  // El asiento sigue CONTABILIZADO hasta que aprueben el reverso: tras pedirlo no se ofrece otra vez, ni al reabrir el detalle
  const reversoSolicitado = useReversoSolicitado(asiento.idAsientoContable)
  const permitidas = accionesDeAsiento(asiento, { puedeCrear, puedeReversar })
  const acciones = { ...permitidas, reversar: permitidas.reversar && !reversoSolicitado }

  const enviar = useEnviarAsiento()
  const anular = useAnularAsiento()
  const reversar = useSolicitarReverso()
  const [dialogo, setDialogo] = useState<Dialogo>(null)
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const procesando = enviar.isPending || anular.isPending || reversar.isPending

  const fallo = (error: unknown, accion: 'enviar' | 'anular' | 'reversar') => {
    const apiError = toApiError(error)
    setResultado({ tono: 'error', error: apiError, accion })
  }
  const exito = (codigo: Exito) => setResultado({ tono: 'info', exito: codigo })

  const alEnviar = () => {
    setResultado(null)
    enviar.mutate(asiento.idAsientoContable, {
      onSuccess: ({ pendiente }) =>
        exito(pendiente ? 'enviado' : 'contabilizado'),
      onError: (error) => fallo(error, 'enviar'),
    })
  }

  const alAnular = (motivo?: string) => {
    setResultado(null)
    anular.mutate(
      { idAsiento: asiento.idAsientoContable, motivo: motivo ?? '' },
      {
        onSuccess: () => {
          setDialogo(null)
          exito('anulado')
        },
        onError: (error) => {
          setDialogo(null)
          fallo(error, 'anular')
        },
      },
    )
  }

  const alReversar = (motivo?: string) => {
    setResultado(null)
    reversar.mutate(
      { idAsiento: asiento.idAsientoContable, motivo: motivo ?? '' },
      {
        onSuccess: ({ pendiente }) => {
          setDialogo(null)
          exito(
            pendiente ? 'reverso-pendiente' : 'reverso',
          )
        },
        onError: (error) => {
          setDialogo(null)
          fallo(error, 'reversar')
        },
      },
    )
  }

  const detalle = resultado?.tono === 'error' ? detalleErroresAsiento(resultado.error, traducir) : []
  const hayAcciones = acciones.editar || acciones.enviar || acciones.anular || acciones.reversar
  const nota = puedeReversar && esAsientoDeOperacion(asiento)
  if (!hayAcciones && !nota && !resultado) return null

  return (
    <section aria-label={t("Acciones del asiento")} className="flex flex-col gap-3 border-t border-border pt-4">
      {nota && <Aviso>{t(MENSAJE_ASIENTO_DE_OPERACION)}</Aviso>}

      {resultado && (
        <Aviso tono={resultado.tono}>
          <p>{resultado.tono === 'error' ? mensajeErrorAsientoManual(resultado.error, resultado.accion, traducir) : resultado.exito === 'enviado' ? t('Asiento enviado a aprobación. Otra persona lo aprueba en Aprobaciones.')
            : resultado.exito === 'contabilizado' ? t('Asiento contabilizado.')
            : resultado.exito === 'anulado' ? t('Borrador anulado.')
            : resultado.exito === 'reverso-pendiente' ? t('Reverso solicitado. Queda pendiente hasta que otra persona lo apruebe en Aprobaciones.')
            : t('Reverso registrado.')}</p>
          {detalle.length > 0 && (
            <ul className="list-disc pl-5">
              {detalle.map((linea) => (
                <li key={linea}>{linea}</li>
              ))}
            </ul>
          )}
        </Aviso>
      )}

      {hayAcciones && (
        <div className="flex flex-wrap gap-2">
          {acciones.editar && (
            <Button asChild variant="outline" size="sm">
              <Link to={`/contabilidad/asientos/${asiento.idAsientoContable}/editar`}>{t("Editar borrador")}</Link>
            </Button>
          )}
          {acciones.enviar && (
            <Button size="sm" onClick={alEnviar} disabled={procesando}>
              {enviar.isPending ? t('Enviando…') : t('Enviar a aprobación')}
            </Button>
          )}
          {acciones.anular && (
            <Button variant="outline" size="sm" onClick={() => setDialogo('anular')} disabled={procesando}>{t("Anular borrador")}
            </Button>
          )}
          {acciones.reversar && (
            <Button variant="outline" size="sm" onClick={() => setDialogo('reversar')} disabled={procesando}>{t("Solicitar reverso")}
            </Button>
          )}
        </div>
      )}

      <DialogoConfirmacion
        abierto={dialogo === 'anular'}
        onAbiertoChange={(abierto) => !abierto && setDialogo(null)}
        titulo={t("Anular borrador")}
        descripcion={t('El borrador {numero} quedará anulado y ya no se podrá editar ni enviar.', { numero: asiento.numeroAsiento })}
        textoConfirmar={t("Anular borrador")}
        destructiva
        motivo={{ obligatorio: true, maximo: MAXIMO_MOTIVO, etiqueta: t('Motivo de la anulación') }}
        onConfirmar={alAnular}
        procesando={anular.isPending}
      />
      <DialogoConfirmacion
        abierto={dialogo === 'reversar'}
        onAbiertoChange={(abierto) => !abierto && setDialogo(null)}
        titulo={t("Solicitar reverso")}
        descripcion={t('Se pedirá un asiento que deje sin efecto el {numero}. Otra persona debe aprobarlo en Aprobaciones.', { numero: asiento.numeroAsiento })}
        textoConfirmar={t("Solicitar reverso")}
        motivo={{ obligatorio: true, maximo: MAXIMO_MOTIVO, etiqueta: t('Motivo del reverso') }}
        onConfirmar={alReversar}
        procesando={reversar.isPending}
      />
    </section>
  )
}
