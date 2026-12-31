import { useState, type FormEvent, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'

import { proponerConfiguracion, type Fila } from '@/features/credito/configuracion.api'
import { ENTRADA, filasParaEnviar, SECCION, type Clase } from '@/features/credito/configuracion.campos'
import { diaSiguiente, fechaAdmitida } from '@/features/credito/fechas'
import { FechaVigencia } from '@/features/credito/FechaVigencia'
import { errorCredito } from '@/features/credito/presentacion'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, Input } from '@/shared/ui'

/** Vigencia, motivo y envío de una versión nueva; las filas las edita quien lo usa. */
export function SolicitudConfiguracion({ titulo, clase, alcance, fecha, ultima, filas, invalida = false, alIntentar, enviada, descartar, acciones, children }: {
  titulo: string
  clase: Clase
  alcance: number
  /** Fecha contable de la consulta: la primera admitida */
  fecha: string
  /** Inicio de la última versión: la nueva debe empezar después */
  ultima?: string
  filas: Fila[]
  invalida?: boolean
  alIntentar?: () => boolean
  enviada: (idSolicitud: number) => void
  descartar: () => void
  acciones?: ReactNode
  children?: ReactNode
}) {
  const t = useTranslate()
  const [vigencia, setVigencia] = useState(() => ultima && ultima >= fecha ? diaSiguiente(ultima) : fecha)
  const [motivo, setMotivo] = useState('')
  const propuesta = useMutation({
    mutationFn: () => proponerConfiguracion(clase, alcance, vigencia, motivo.trim(), filasParaEnviar(clase, filas)),
    onSuccess: ({ idSolicitud }) => enviada(idSolicitud),
  })
  const fechaCorrecta = fechaAdmitida(vigencia, fecha)

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (alIntentar?.() !== false && fechaCorrecta && !propuesta.isPending) propuesta.mutate()
  }

  return <form onSubmit={enviar} className={SECCION}>
    <h3 className="text-lg font-semibold text-heading">{titulo}</h3>
    <div className="grid gap-4 lg:grid-cols-2">
      <FechaVigencia etiqueta={t('Inicio de vigencia')} valor={vigencia} cambiar={setVigencia} minima={fecha} />
      <label className="grid content-start gap-2 text-sm font-semibold text-heading">{t('Motivo')}
        <Input required minLength={3} maxLength={250} className={ENTRADA} value={motivo} onChange={e => setMotivo(e.target.value)} />
      </label>
    </div>
    {children}
    {propuesta.isError && <Aviso tono="error">{errorCredito(t, propuesta.error)}</Aviso>}
    <div className="flex flex-wrap gap-3">
      {acciones}
      <Button type="button" variant="outline" size="lg" className="px-4" disabled={propuesta.isPending} onClick={descartar}>{t('Descartar cambios')}</Button>
      <Button type="submit" size="lg" className="px-4" disabled={propuesta.isPending || invalida || !fechaCorrecta}>{propuesta.isPending ? t('Enviando…') : t('Solicitar aprobación')}</Button>
    </div>
  </form>
}
