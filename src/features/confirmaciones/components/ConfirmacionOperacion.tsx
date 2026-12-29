import { useEffect, useRef, useState } from 'react'
import { Check, LoaderCircle, X } from 'lucide-react'

import type { Message } from '@/shared/i18n/catalog'
import { formatCurrency, formatDateTime } from '@/shared/i18n/formats'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { Button, DialogoConfirmacion, InsigniaEstado, type TonoInsignia } from '@/shared/ui'

export interface OperacionPorConfirmar {
  /** La misma del aviso, p. ej. «OPI-00000012» */
  referencia: string
  monto: number
  /** Se debita además del monto; 0 si no hay */
  comision: number
  /** Ya enmascarado por el servidor */
  destino: string
  fechaHora: string
  vence: string
}

type EstadoCerrado = 'confirmada' | 'rechazada' | 'resuelta' | 'vencida' | 'no-completada'

export type ConfirmacionOperacionProps =
  | { estado: 'cargando' }
  /** También si es de otro cliente: no recibe datos, así no puede dar pistas */
  | { estado: 'no-encontrada' }
  | { estado: 'error'; alReintentar: () => void }
  | {
      estado: 'pendiente' | 'enviando'
      operacion: OperacionPorConfirmar
      /** Aquí se conecta el segundo factor. Quien la recibe pasa a `enviando` al instante y muestra el fallo como `error` */
      alConfirmar: () => void
      alRechazar: () => void
    }
  | { estado: EstadoCerrado; operacion: OperacionPorConfirmar }

const TEXTOS: Record<ConfirmacionOperacionProps['estado'], { titulo: Message; detalle?: Message }> = {
  cargando: { titulo: 'Buscando la operación…' },
  pendiente: {
    titulo: '¿Reconoces esta operación?',
    detalle: 'Confirma solo si tú la pediste. Si no la reconoces, recházala: el dinero no saldrá de tu cuenta.',
  },
  enviando: { titulo: 'Enviando tu respuesta…' },
  confirmada: { titulo: 'Operación confirmada', detalle: 'Recibimos tu confirmación y la operación se realizó.' },
  rechazada: { titulo: 'Operación detenida', detalle: 'Rechazaste la operación. El dinero no salió de tu cuenta y ya no está reservado.' },
  resuelta: { titulo: 'Esta operación ya fue resuelta', detalle: 'Ya tiene una respuesta registrada y no admite otra. No tienes que hacer nada más.' },
  vencida: { titulo: 'El plazo para responder terminó', detalle: 'La operación no se hizo. El dinero reservado volvió a estar disponible en tu cuenta.' },
  'no-completada': {
    titulo: 'La operación no se pudo completar',
    detalle: 'Recibimos tu confirmación, pero la operación no se hizo. El dinero reservado volvió a estar disponible en tu cuenta.',
  },
  'no-encontrada': {
    titulo: 'No encontramos esta operación',
    detalle: 'Revisa la referencia en tus avisos. Si necesitas ayuda, comunícate con tu entidad.',
  },
  error: { titulo: 'No pudimos comunicarnos con la entidad', detalle: 'Reintenta para ver el estado actual de la operación.' },
}

const INSIGNIAS: Record<EstadoCerrado | 'pendiente' | 'enviando', { texto: Message; tono: TonoInsignia }> = {
  pendiente: { texto: 'Pendiente', tono: 'info' },
  enviando: { texto: 'Pendiente', tono: 'info' },
  confirmada: { texto: 'Confirmada', tono: 'exito' },
  rechazada: { texto: 'Rechazada', tono: 'neutro' },
  resuelta: { texto: 'Resuelta', tono: 'neutro' },
  vencida: { texto: 'Vencida', tono: 'advertencia' },
  'no-completada': { texto: 'No completada', tono: 'peligro' },
}

/** El cliente confirma o rechaza una operación que se apartó de su perfil. Solo presenta: ni red ni sesión. */
export function ConfirmacionOperacion(props: ConfirmacionOperacionProps) {
  const t = useTranslate()
  const { estado } = props
  const { titulo, detalle } = TEXTOS[estado]
  const encabezado = useRef<HTMLHeadingElement>(null)
  const ocupado = estado === 'cargando' || estado === 'enviando'

  // Si el control con el foco desapareció al cambiar de estado, sigue en el título; en la primera carga no se mueve
  const anterior = useRef(estado)
  useEffect(() => {
    if (anterior.current !== estado && document.activeElement === document.body) encabezado.current?.focus()
    anterior.current = estado
  }, [estado])

  return (
    <section aria-busy={ocupado} className="mx-auto grid w-full max-w-lg gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div aria-live="polite" className="grid gap-2">
        <h1 ref={encabezado} tabIndex={-1} className="flex items-center gap-2 text-2xl font-semibold text-heading outline-none">
          {ocupado && <LoaderCircle aria-hidden className="size-5 shrink-0 animate-spin" />}
          {t(titulo)}
        </h1>
        {detalle && <p className="text-base text-foreground">{t(detalle)}</p>}
      </div>
      {'operacion' in props && <Datos operacion={props.operacion} estado={props.estado} />}
      {(props.estado === 'pendiente' || props.estado === 'enviando') && <Respuesta {...props} />}
      {props.estado === 'error' && <Button className="h-11 w-full text-base" onClick={props.alReintentar}>{t('Reintentar')}</Button>}
    </section>
  )
}

function Datos({ operacion, estado }: { operacion: OperacionPorConfirmar; estado: keyof typeof INSIGNIAS }) {
  const language = useLanguage()
  const t = useTranslate()
  const { texto, tono } = INSIGNIAS[estado]
  const abierta = estado === 'pendiente' || estado === 'enviando'
  const datos = [
    [t('Monto'), formatCurrency(language, operacion.monto, 'USD')],
    ...(abierta && operacion.comision > 0 ? [
      [t('Comisión'), formatCurrency(language, operacion.comision, 'USD')],
      [t('Total a debitar'), formatCurrency(language, operacion.monto + operacion.comision, 'USD')],
    ] : []),
    [t('Destino'), operacion.destino],
    [t('Fecha y hora'), formatDateTime(language, operacion.fechaHora)],
    ...(abierta ? [[t('Puedes responder hasta'), formatDateTime(language, operacion.vence)]] : []),
    [t('Referencia'), operacion.referencia],
  ]
  return (
    <div className="grid gap-4 rounded-xl border border-border bg-field p-4">
      <InsigniaEstado tono={tono} className="w-fit">{t(texto)}</InsigniaEstado>
      <dl className="grid gap-4 sm:grid-cols-2">
        {datos.map(([etiqueta, valor]) => (
          <div key={etiqueta} className="min-w-0">
            <dt className="text-sm text-muted-foreground">{etiqueta}</dt>
            <dd className="break-words font-semibold text-heading">{valor}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function Respuesta({ estado, operacion, alConfirmar, alRechazar }: Extract<ConfirmacionOperacionProps, { alConfirmar: () => void }>) {
  const language = useLanguage()
  const t = useTranslate()
  const [decision, setDecision] = useState<'confirmar' | 'rechazar'>()
  const enviada = useRef(false)
  const enviando = estado === 'enviando'

  function preguntar(siguiente: 'confirmar' | 'rechazar') {
    enviada.current = false
    setDecision(siguiente)
  }

  /** Una sola respuesta por pregunta: la doble pulsación no envía dos veces */
  function responder(accion: () => void) {
    if (enviada.current) return
    enviada.current = true
    setDecision(undefined)
    accion()
  }

  const alCambiar = (abierto: boolean) => { if (!abierto) setDecision(undefined) }
  // Los dos botones pesan lo mismo y piden los mismos pasos: rechazar no es más difícil que confirmar
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Button variant="outline" className="h-11 w-full text-base" disabled={enviando} onClick={() => preguntar('rechazar')}><X aria-hidden />{t('Rechazar')}</Button>
        <Button variant="outline" className="h-11 w-full text-base" disabled={enviando} onClick={() => preguntar('confirmar')}><Check aria-hidden />{t('Confirmar')}</Button>
      </div>
      <p className="text-sm text-muted-foreground">{t('La entidad nunca te pide tu clave por teléfono, mensaje o correo.')}</p>
      <DialogoConfirmacion
        abierto={decision === 'rechazar'}
        onAbiertoChange={alCambiar}
        titulo={t('¿Rechazar esta operación?')}
        descripcion={t('El dinero no saldrá de tu cuenta y dejará de estar reservado.')}
        textoConfirmar={t('Sí, rechazar')}
        onConfirmar={() => responder(alRechazar)}
      />
      <DialogoConfirmacion
        abierto={decision === 'confirmar'}
        onAbiertoChange={alCambiar}
        titulo={t('¿Confirmar esta operación?')}
        descripcion={operacion.comision > 0
          ? t('Se enviarán {monto} a {destino}, más {comision} de comisión. Confirma solo si tú la pediste.', { monto: formatCurrency(language, operacion.monto, 'USD'), destino: operacion.destino, comision: formatCurrency(language, operacion.comision, 'USD') })
          : t('Se enviarán {monto} a {destino}. Confirma solo si tú la pediste.', { monto: formatCurrency(language, operacion.monto, 'USD'), destino: operacion.destino })}
        textoConfirmar={t('Sí, confirmar')}
        onConfirmar={() => responder(alConfirmar)}
      />
    </>
  )
}
