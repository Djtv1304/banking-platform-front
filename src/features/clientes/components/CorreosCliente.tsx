import { interpolate, type Message } from '@/shared/i18n/catalog'
import { toApiError } from '@/shared/api'
import { ErrorApi } from '@/shared/ui/error-api'
import { useTranslateKnown } from '@/shared/i18n/use-translate'
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Badge, Button, Input, Label } from '@/shared/ui'
import {
  agregarCorreo, clienteEmailNuevoSchema, correosClienteKey, eliminarCorreo, listarCorreos,
  verificarCorreoPrincipal, verificarCorreoSecundario, type ClienteEmail, type ClienteEmailNuevo,
} from '@/features/clientes/api/correos'
import { ErrorCliente } from '@/features/clientes/components/ErrorCliente'
import { AvisoOcultamiento, CampoEnmascarado, PanelRevelacion } from '@/features/clientes/components/CampoEnmascarado'
import { usePuedeVerSensible, useRevelacion } from '@/features/clientes/hooks/useRevelacion'

interface Props {
  cliente: { idCliente: number; email: string | null; emailVerificado: boolean; estado: string }
  puedeGestionar: boolean
  onBorrador?: (sucio: boolean) => void
  onProcesando?: (procesando: boolean) => void
  contactoTutor?: ReactNode
}
type Confirmacion = { tipo: 'principal' } | { tipo: 'verificar' | 'quitar'; correo: ClienteEmail }

const AVISO_VERIFICAR = 'El sistema no envía correos. Confirma solo si el personal comprobó que el cliente usa este correo.'
const ERROR_FORMULARIO = 'Revisa los datos: el correo debe tener un formato válido (5 a 150 caracteres) y la etiqueta de 1 a 30 caracteres.'
const AVISOS = {
  principal: 'Correo principal marcado como verificado por el personal.',
  verificar: 'Correo secundario marcado como verificado por el personal.',
  quitar: 'Correo secundario quitado.',
  agregar: 'Correo secundario agregado.',
} as const satisfies Record<string, Message>
const ESTADOS_SIN_ESCRITURA = ['Bloqueado', 'Eliminado']
/** E5-05 · Los correos llegan enmascarados; los secundarios completos se piden juntos con MFA */
const CAMPOS_SECUNDARIOS = ['correosSecundarios'] as const

export function CorreosCliente({ cliente, puedeGestionar, onBorrador, onProcesando, contactoTutor }: Props) {
  const t = useTranslateKnown()
  const id = cliente.idCliente
  const cache = useQueryClient()
  const [confirmacion, setConfirmacion] = useState<Confirmacion | null>(null)
  const [aviso, setAviso] = useState<keyof typeof AVISOS | null>(null)
  const [email, setEmail] = useState('')
  const [etiqueta, setEtiqueta] = useState('')
  const [errorFormulario, setErrorFormulario] = useState(false)
  const puedeVerSensible = usePuedeVerSensible()
  const revelacion = useRevelacion(id, CAMPOS_SECUNDARIOS)
  const secundariosCompletos = revelacion.estado.fase === 'visible' ? revelacion.estado.datos?.correosSecundarios ?? [] : null

  const consulta = useQuery({ queryKey: correosClienteKey(id), queryFn: ({ signal }) => listarCorreos(id, signal), retry: false })
  const actualizar = () => Promise.all([
    cache.invalidateQueries({ queryKey: correosClienteKey(id) }),
    cache.invalidateQueries({ queryKey: ['clientes', 'detalle', id] }),
    cache.invalidateQueries({ queryKey: ['clientes', 'historial', id] }),
  ])
  const alta = useMutation({ mutationKey: [...correosClienteKey(id), 'agregar'], mutationFn: (datos: ClienteEmailNuevo) => agregarCorreo(id, datos), onSuccess: actualizar })
  const baja = useMutation({ mutationKey: [...correosClienteKey(id), 'quitar'], mutationFn: (idEmail: number) => eliminarCorreo(id, idEmail), onSuccess: actualizar })
  const principal = useMutation({ mutationKey: [...correosClienteKey(id), 'principal'], mutationFn: () => verificarCorreoPrincipal(id), onSuccess: actualizar })
  const secundario = useMutation({ mutationKey: [...correosClienteKey(id), 'verificar'], mutationFn: (idEmail: number) => verificarCorreoSecundario(id, idEmail), onSuccess: actualizar })

  const pendiente = alta.isPending || baja.isPending || principal.isPending || secundario.isPending
  const sinEscritura = ESTADOS_SIN_ESCRITURA.includes(cliente.estado)
  const acciones = puedeGestionar && !sinEscritura
  const hayBorrador = acciones && Boolean(email || etiqueta || confirmacion)
  useEffect(() => onBorrador?.(hayBorrador), [hayBorrador, onBorrador])
  useEffect(() => onProcesando?.(pendiente), [pendiente, onProcesando])
  const errorAccion = baja.error ?? principal.error ?? secundario.error
  const correos = consulta.data ?? []

  const pedir = (c: Confirmacion) => { setAviso(null); baja.reset(); principal.reset(); secundario.reset(); setConfirmacion(c) }
  const terminar = (accion: Confirmacion['tipo']) => () => { setConfirmacion(null); setAviso(accion) }

  function confirmar() {
    if (!confirmacion) return
    if (confirmacion.tipo === 'principal') principal.mutate(undefined, { onSuccess: terminar('principal') })
    else if (confirmacion.tipo === 'verificar') secundario.mutate(confirmacion.correo.idClienteEmail, { onSuccess: terminar('verificar') })
    else baja.mutate(confirmacion.correo.idClienteEmail, { onSuccess: terminar('quitar') })
  }

  function agregar(evento: MouseEvent<HTMLButtonElement>) {
    evento.preventDefault()
    setAviso(null)
    const datos = clienteEmailNuevoSchema.safeParse({ email, etiqueta })
    if (!datos.success) {
      setErrorFormulario(true)
      return
    }
    setErrorFormulario(false)
    alta.mutate(datos.data, { onSuccess: () => { setEmail(''); setEtiqueta(''); setAviso('agregar') } })
  }

  const panelConfirmacion = (texto: string, botonConfirmar: string) => (
    <div className="mt-2 flex flex-col gap-2 rounded-lg border border-border bg-muted p-3">
      <p className="text-sm text-foreground">{texto}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={pendiente} onClick={confirmar}>{pendiente ? t('Procesando…') : botonConfirmar}</Button>
        <Button type="button" size="sm" variant="outline" disabled={pendiente} onClick={() => setConfirmacion(null)}>{t("Cancelar")}</Button>
      </div>
    </div>
  )

  return (
    <section aria-labelledby="titulo-correos-cliente" className="flex flex-col gap-4">
      <h3 id="titulo-correos-cliente" className="text-base font-semibold text-heading">{t("Correos")}</h3>
      <div aria-live="polite">{aviso && <p role="status" className="rounded-xl border border-border bg-muted p-3 text-sm text-heading">{t(AVISOS[aviso])}</p>}</div>
      {puedeGestionar && sinEscritura && <p className="text-sm text-muted-foreground">{t(cliente.estado === 'Bloqueado' ? 'No se pueden modificar los correos porque el cliente está bloqueado.' : 'No se pueden modificar los correos porque el cliente está eliminado.')}</p>}
      {errorAccion && <ErrorCorreo error={errorAccion} />}

      <div className="rounded-xl border border-border bg-field px-4 py-3">
        <p className="mb-1 text-sm text-muted-foreground">{contactoTutor ? t("Correo de contacto") : t("Correo principal")}</p>
        {cliente.email ? <>
          <div className="flex flex-wrap items-center gap-2 font-medium text-heading">
            <CampoEnmascarado idCliente={id} campo="email" valor={cliente.email} etiqueta="el correo principal" />
            <Badge variant={cliente.emailVerificado ? 'default' : 'outline'}>{cliente.emailVerificado ? t("Verificado por el personal") : t("Sin verificar")}</Badge>
          </div>
          {acciones && !cliente.emailVerificado && confirmacion?.tipo !== 'principal' &&
            <Button type="button" size="sm" variant="outline" className="mt-2" disabled={pendiente} onClick={() => pedir({ tipo: 'principal' })}
              aria-label={interpolate(t('Marcar como verificado el correo principal {email}'), { email: cliente.email })}>{t("Marcar como verificado")}</Button>}
          {acciones && confirmacion?.tipo === 'principal' && panelConfirmacion(t(AVISO_VERIFICAR), t("Confirmar verificación"))}
        </> : contactoTutor ?? <p className="text-sm text-muted-foreground">{t("El cliente no tiene correo principal registrado.")}</p>}
      </div>

      <div className="flex flex-col gap-2">
        <h4 className="text-sm font-semibold text-heading">{t("Correos secundarios")}</h4>
        {consulta.isPending && <p role="status" className="text-sm text-muted-foreground">{t('Cargando correos…')}</p>}
        {consulta.isError && <ErrorCliente error={consulta.error} reintentar={() => void consulta.refetch()} />}
        {consulta.isSuccess && correos.length === 0 && <p className="text-sm text-muted-foreground">{t("El cliente no tiene correos secundarios.")}</p>}
        {consulta.isSuccess && correos.length > 0 && puedeVerSensible && revelacion.estado.fase === 'cerrado' &&
          <Button type="button" size="sm" variant="outline" className="self-start" onClick={revelacion.abrir}
            aria-label={t("Mostrar valor completo: {etiqueta}").replace('{etiqueta}', t("los correos secundarios"))}>{t("Mostrar valor completo")}</Button>}
        <PanelRevelacion id={`revelar-secundarios-${id}`} etiqueta="los correos secundarios" control={revelacion} />
        {secundariosCompletos && <div className="flex flex-col gap-2 rounded-xl border border-border bg-muted p-3 text-sm">
          <p className="font-semibold text-heading">{t("Correos secundarios completos")}</p>
          {secundariosCompletos.length ? <ul className="break-all">{secundariosCompletos.map((correo) => <li key={correo}>{correo}</li>)}</ul>
            : <p className="text-muted-foreground">{t("El cliente no tiene correos secundarios.")}</p>}
          <AvisoOcultamiento />
          <Button type="button" size="sm" variant="outline" className="self-start" onClick={revelacion.ocultar}
            aria-label={t("Ocultar los correos secundarios")}>{t("Ocultar")}</Button>
        </div>}
        <ul className="flex flex-col gap-2">
          {correos.map((correo) => {
            const propia = confirmacion && confirmacion.tipo !== 'principal' && confirmacion.correo.idClienteEmail === correo.idClienteEmail ? confirmacion.tipo : null
            return <li key={correo.idClienteEmail} className="rounded-xl border border-border bg-field px-4 py-3">
              <p className="flex flex-wrap items-center gap-2 break-all font-medium text-heading">{correo.email}
                <Badge variant="secondary">{correo.etiqueta}</Badge>
                <Badge variant={correo.verificado ? 'default' : 'outline'}>{correo.verificado ? t("Verificado por el personal") : t("Sin verificar")}</Badge>
              </p>
              {acciones && !propia && <div className="mt-2 flex flex-wrap gap-2">
                {!correo.verificado && <Button type="button" size="sm" variant="outline" disabled={pendiente} onClick={() => pedir({ tipo: 'verificar', correo })}
                  aria-label={interpolate(t('Marcar como verificado el correo {email}'), { email: correo.email })}>{t("Marcar como verificado")}</Button>}
                <Button type="button" size="sm" variant="ghost" disabled={pendiente} onClick={() => pedir({ tipo: 'quitar', correo })}
                  aria-label={interpolate(t('Quitar el correo {email}'), { email: correo.email })}>{t("Quitar")}</Button>
              </div>}
              {acciones && propia === 'verificar' && panelConfirmacion(t(AVISO_VERIFICAR), t("Confirmar verificación"))}
              {acciones && propia === 'quitar' && panelConfirmacion(interpolate(t('¿Quitar {email}? Dejará de aparecer entre los correos del cliente.'), { email: correo.email }), t("Sí, quitar"))}
            </li>
          })}
        </ul>
      </div>

      {acciones && <form noValidate className="flex flex-col gap-3 rounded-xl border border-border p-4" aria-labelledby="titulo-agregar-correo">
        <h4 id="titulo-agregar-correo" className="text-sm font-semibold text-heading">{t("Agregar correo secundario")}</h4>
        <div className="flex flex-col gap-1">
          <Label htmlFor={`correo-nuevo-${id}`}>{t("Correo")}</Label>
          <Input id={`correo-nuevo-${id}`} type="email" autoComplete="off" maxLength={150} value={email} disabled={pendiente}
            aria-invalid={errorFormulario ? true : undefined} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={`etiqueta-nueva-${id}`}>{t("Etiqueta")}</Label>
          <Input id={`etiqueta-nueva-${id}`} maxLength={30} placeholder={t("Ej.: Trabajo")} value={etiqueta} disabled={pendiente}
            aria-invalid={errorFormulario ? true : undefined} onChange={(e) => setEtiqueta(e.target.value)} />
        </div>
        {errorFormulario && <p role="alert" className="text-sm text-destructive">{t(ERROR_FORMULARIO)}</p>}
        {alta.error && <ErrorCorreo error={alta.error} />}
        <div><Button type="submit" disabled={pendiente} onClick={agregar}>{alta.isPending ? t('Agregando…') : t("Agregar correo")}</Button></div>
      </form>}
    </section>
  )
}

function ErrorCorreo({ error }: { error: unknown }) {
  const t = useTranslateKnown()
  if (toApiError(error).code === 'LIMITE_EMAILS_SECUNDARIOS') {
    return <ErrorApi error={error} mensaje={t('El cliente alcanzó el máximo de correos secundarios.')} />
  }
  return <ErrorCliente error={error} />
}
