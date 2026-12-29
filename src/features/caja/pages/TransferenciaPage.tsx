import { mascaraCuenta } from '@/shared/lib/mascara-cuenta'
import { localizarValidacionCaja } from '@/features/caja/lib/localizacion'
import type { Message } from '@/shared/i18n/catalog'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router'
import { z } from 'zod'

import { useAuthStore } from '@/features/auth'
import { consultarCuentaDestino, mensajeErrorCaja, operacionSinConfirmar, registrarTransferencia } from '@/features/caja/api/caja.api'
import type { ComprobanteRetiro } from '@/features/caja/api/retiro.contract'
import { PERMISO_TRANSFERIR, type Transferencia } from '@/features/caja/api/transferencia.contract'
import { BotonComprobante } from '@/features/caja/components/BotonComprobante'
import { EsperaCliente } from '@/features/caja/components/EsperaCliente'
import { BusquedaCuenta, Campo, CamposDocumento, CierreConfirmacion, PaginaVentanilla, SelectCampo } from '@/features/caja/components/OperacionVentanilla'
import { CAJA_KEY } from '@/features/caja/hooks/useCaja'
import { useEnvioVentanilla } from '@/features/caja/hooks/useOperacionVentanilla'
import { nuevoRegistroUnico, NUMERO_DOCUMENTO, TIPO_DOCUMENTO } from '@/features/caja/lib/efectivo'
import { formatearFechaHora, formatearMonto } from '@/features/caja/lib/formato'
import { armarPresentantes } from '@/features/caja/lib/retiro'
import { useAutorizadosCuenta, type Cuenta } from '@/features/cuenta'
import { toApiError } from '@/shared/api'
import { centavosDeTexto, dolaresDeCentavos } from '@/shared/lib/monto'
import { Aviso, Button, Cargando, ErrorApi, Input, MontoInput } from '@/shared/ui'

const datosSchema = z.object({
  idPresentante: z.string().regex(/^\d+$/, 'Elige quién solicita la transferencia.'),
  tipoDocumento: z.string().regex(TIPO_DOCUMENTO, 'Elige el tipo de documento.'),
  numeroDocumento: z.string().trim().regex(NUMERO_DOCUMENTO, 'Usa entre 3 y 20 letras o números.'),
  monto: z.string().refine(valor => (centavosDeTexto(valor) ?? 0) > 0, 'Ingresa un monto mayor que cero.'),
})

interface Revision {
  origen: string
  titularDestino: string
  presentante: string
  datos: Transferencia
}

function mensajeTransferencia(error: unknown, accion: string, t: ReturnType<typeof useTranslate>, language: 'es' | 'en') {
  const { code } = toApiError(error)
  if (code === 'FUNCION_NO_DISPONIBLE') return t('Las transferencias internas no están habilitadas en esta agencia.')
  if (code === 'CUENTA_DESTINO_INVALIDA') return t('La cuenta de destino no admite transferencias. Verifica el número.')
  if (code === 'FONDOS_INSUFICIENTES') return t('La cuenta de origen no tiene saldo disponible suficiente para la transferencia y su comisión.')
  if (code === 'AUDITORIA_OPERACION_NO_DISPONIBLE') return t('La transferencia no se registró porque la bitácora no está disponible.')
  if (code === 'PERSONA_NO_AUTORIZADA') return t('La transferencia debe solicitarla el titular o una persona autorizada.')
  if (code === 'DOCUMENTO_NO_VERIFICADO' || code === 'DOCUMENTO_NO_COINCIDE') return t('Revisa el tipo y el número de documento de la persona que solicita la transferencia.')
  return mensajeErrorCaja(error, accion, t('No pudimos confirmar el resultado. Reintenta este mismo envío para evitar duplicar la transferencia.'), language)
}

/** El cliente ya respondió o venció su plazo: la misma transferencia no se puede reintentar */
const NO_REALIZADA: Record<string, Message> = {
  OPERACION_RECHAZADA_POR_CLIENTE: 'El cliente rechazó la operación. La transferencia no se hizo y el saldo reservado volvió a estar disponible.',
  OPERACION_EXPIRADA: 'Venció el plazo para que el cliente confirmara. La transferencia no se hizo y el saldo reservado volvió a estar disponible.',
  OPERACION_NO_COMPLETADA: 'El cliente confirmó, pero la operación no se pudo completar. La transferencia no se hizo y el saldo reservado volvió a estar disponible.',
}

function DatosTransferencia({ cuenta, alRevisar }: { cuenta: Cuenta; alRevisar: (revision: Revision) => void }) {
  const language = useLanguage()
  const t = useTranslate()
  const autorizados = useAutorizadosCuenta(cuenta.idCuenta)
  const presentantes = armarPresentantes(cuenta, autorizados.data ?? [])
  const [numero, setNumero] = useState('')
  const destino = useMutation({
    mutationFn: async (numeroCuenta: string) => ({ numeroCuenta, ...await consultarCuentaDestino(numeroCuenta) }),
  })
  const destinoEnmascarado = /[*•]/.test(numero)
  const verificado = !destinoEnmascarado && destino.data?.numeroCuenta === numero.trim() ? destino.data : undefined
  const { register, control, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(datosSchema),
    defaultValues: { idPresentante: '', tipoDocumento: '', numeroDocumento: '', monto: '' },
  })

  function consultar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (numero.trim() && !destinoEnmascarado && !destino.isPending) destino.mutate(numero.trim())
  }

  const revisar = handleSubmit(campos => {
    const autorizado = presentantes.find(persona => String(persona.idCliente) === campos.idPresentante)
    if (!verificado || !autorizado) return
    alRevisar({
      origen: cuenta.numeroCuenta,
      titularDestino: verificado.titularEnmascarado,
      presentante: autorizado.nombre,
      datos: {
        idCuenta: cuenta.idCuenta,
        numeroCuentaDestino: verificado.numeroCuenta,
        monto: dolaresDeCentavos(centavosDeTexto(campos.monto) ?? 0),
        idClientePresentante: autorizado.idCliente,
        tipoDocumentoVerificado: campos.tipoDocumento,
        numeroDocumentoVerificado: campos.numeroDocumento,
        registroUnico: nuevoRegistroUnico(),
      },
    })
  })

  return <>
    <section className="grid gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <h2 className="text-lg font-semibold text-heading">{t("Cuenta de destino")}</h2>
      <form className="flex flex-wrap items-end gap-3" onSubmit={consultar}>
        <div className="min-w-0 flex-1 sm:max-w-sm">
          <Campo id="transferencia-destino" etiqueta={t("Número de cuenta de destino")} error={destinoEnmascarado ? t("Ingresa el número completo de la cuenta de destino.") : undefined}>
            <Input id="transferencia-destino" autoComplete="off" maxLength={20} value={numero} disabled={destino.isPending} aria-invalid={destinoEnmascarado}
              onChange={evento => { setNumero(evento.target.value); destino.reset() }} />
          </Campo>
        </div>
        <Button type="submit" size="lg" disabled={!numero.trim() || destinoEnmascarado || destino.isPending}>
          {destino.isPending ? t("Consultando…") : t("Consultar cuenta")}
        </Button>
      </form>
      {destino.isError && <Aviso tono="error">{toApiError(destino.error).code === 'CUENTA_DESTINO_INVALIDA'
        ? mensajeTransferencia(destino.error, 'consultar la cuenta de destino', t, language) : mensajeErrorCaja(destino.error, 'consultar la cuenta de destino', false, language)}</Aviso>}
      {verificado && <div className="rounded-xl bg-muted/50 px-4 py-3"><p className="font-semibold text-heading">{verificado.titularEnmascarado}</p><p className="text-sm text-muted-foreground">{mascaraCuenta(verificado.numeroCuenta)}</p></div>}
    </section>
    {verificado && (autorizados.isPending ? <Cargando texto={t("Consultando quién puede transferir…")} /> : (
      <form className="grid gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6" onSubmit={revisar}>
        <h2 className="text-lg font-semibold text-heading">{t("Datos de la transferencia")}</h2>
        {autorizados.isError && <Aviso>{t("No se pudo consultar a las personas autorizadas. Selecciona al titular.")}</Aviso>}
        <Campo id="transferencia-presentante" etiqueta={t("Quién solicita la transferencia")} error={localizarValidacionCaja(errors.idPresentante?.message, language)}>
          <SelectCampo id="transferencia-presentante" aria-invalid={!!errors.idPresentante} {...register('idPresentante')}>
            <option value="">{t("Selecciona una persona")}</option>
            {presentantes.map(persona => <option key={persona.idCliente} value={persona.idCliente}>{persona.nombre}</option>)}
          </SelectCampo>
        </Campo>
        <CamposDocumento id="transferencia" etiquetaTipo={t("Documento revisado")} tipo={register('tipoDocumento')} numero={register('numeroDocumento')}
          errorTipo={localizarValidacionCaja(errors.tipoDocumento?.message, language)} errorNumero={localizarValidacionCaja(errors.numeroDocumento?.message, language)} />
        <Controller name="monto" control={control} render={({ field }) => (
          <Campo id="transferencia-monto" etiqueta={t("Monto de la transferencia")} error={localizarValidacionCaja(errors.monto?.message, language)}>
            <MontoInput validacionEstricta id="transferencia-monto" {...field} aria-invalid={!!errors.monto} aria-describedby={errors.monto ? 'transferencia-monto-error' : undefined} />
          </Campo>
        )} />
        <Button className="justify-self-end" type="submit">{t("Revisar transferencia")}</Button>
      </form>
    ))}
  </>
}

export function ConfirmarTransferencia({ idJornada, revision, alEditar, alNuevo, alCompletar }: {
  idJornada: number
  revision: Revision
  alEditar: () => void
  alNuevo: () => void
  alCompletar: (comprobante: ComprobanteRetiro) => void
}) {
  const t = useTranslate()
  const language = useLanguage()
  const { envio, envioIncierto, solicitud, espera } = useEnvioVentanilla(() => registrarTransferencia(idJornada, revision.datos), alCompletar)
  const noRealizada = envio.isError ? NO_REALIZADA[toApiError(envio.error).code] : undefined
  const situacion = noRealizada ? 'no-realizada' : espera ? 'espera' : null
  const titulo = useRef<HTMLHeadingElement>(null)
  // El botón pulsado desaparece al cambiar de situación
  useEffect(() => { if (situacion) titulo.current?.focus() }, [situacion])
  const deshabilitada = !solicitud && !espera && envio.isError && toApiError(envio.error).code === 'FUNCION_NO_DISPONIBLE'
  const consultar = () => {
    if (!envio.isPending) envio.mutate()
  }

  return <section className="grid gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6">
    <h2 ref={titulo} tabIndex={-1} className="text-xl font-semibold text-heading">
      {noRealizada ? t("Transferencia no realizada") : espera ? t("Transferencia en espera") : solicitud ? t("Solicitud de transferencia") : t("Confirmar transferencia")}
    </h2>
    <DatosResumen revision={revision} />
    {noRealizada ? <>
      <ErrorApi error={envio.error} mensaje={t(noRealizada)} />
      <Button className="justify-self-end" onClick={alNuevo}>{t("Nueva transferencia")}</Button>
    </> : espera ? <EsperaCliente operacion={espera} pendiente={envio.isPending} alConsultar={consultar} alNuevo={alNuevo}
      error={envio.error} mensajeError={operacionSinConfirmar(envio.error)
        ? t('No pudimos consultar la respuesta del cliente. Vuelve a intentarlo: consultar no repite la transferencia.')
        : mensajeTransferencia(envio.error, 'consultar la respuesta del cliente', t, language)} />
    : deshabilitada ? <>
      <ErrorApi error={envio.error} mensaje={mensajeTransferencia(envio.error, 'registrar la transferencia', t, language)} />
      <Button asChild variant="outline" className="w-fit"><Link to="/caja">{t("Volver a Mi ventanilla")}</Link></Button>
    </> : <CierreConfirmacion operacion="transferencia" articulo="la" solicitud={solicitud} envioIncierto={envioIncierto} pendiente={envio.isPending}
      error={envio.isError ? mensajeTransferencia(envio.error, solicitud ? 'consultar la aprobación' : 'registrar la transferencia', t, language) : null}
      alEditar={alEditar} alNuevo={alNuevo} alConfirmar={consultar} />}
  </section>
}

function DatosResumen({ revision, comprobante }: { revision: Revision; comprobante?: ComprobanteRetiro }) {
  const language = useLanguage()
  const t = useTranslate()
  const datos = [
    [t('Cuenta de origen'), revision.origen],
    [t('Cuenta de destino'), `${mascaraCuenta(revision.datos.numeroCuentaDestino)} · ${revision.titularDestino}`],
    [t('Solicitante'), revision.presentante],
    [t('Monto'), formatearMonto(comprobante?.monto ?? revision.datos.monto, language)],
    ...(comprobante ? [
      [t('Número de comprobante'), comprobante.numeroComprobante],
      ...(comprobante.comision != null ? [[t('Comisión'), formatearMonto(comprobante.comision, language)]] : []),
      ...(comprobante.fechaHoraSistema ? [[t('Fecha y hora'), formatearFechaHora(comprobante.fechaHoraSistema, language)]] : []),
    ] : []),
  ]
  return <dl className="grid gap-4 sm:grid-cols-2">{datos.map(([etiqueta, valor]) => (
    <div key={etiqueta}><dt className="text-sm text-muted-foreground">{etiqueta}</dt><dd className="break-words font-semibold text-heading">{valor}</dd></div>
  ))}</dl>
}

function FlujoTransferencia({ idJornada }: { idJornada: number }) {
  const t = useTranslate()
  const puedeImprimir = useAuthStore(s => s.user?.permisos.includes('trx-comprobante'))
  const [version, setVersion] = useState(0)
  const [revision, setRevision] = useState<Revision>()
  const [comprobante, setComprobante] = useState<ComprobanteRetiro>()
  const cache = useQueryClient()

  function nueva() {
    setRevision(undefined)
    setComprobante(undefined)
    setVersion(anterior => anterior + 1)
  }

  return <>
    <div hidden={!!revision}>
      <BusquedaCuenta key={version} id="transferencia" titulo={t("Cuenta de origen")}
        avisos={cuenta => cuenta.estado !== 'ACTIVA' && <Aviso tono="error">{t("El estado de esta cuenta impide transferencias.")}</Aviso>}>
        {cuenta => cuenta.estado === 'ACTIVA' && <DatosTransferencia key={cuenta.idCuenta} cuenta={cuenta} alRevisar={setRevision} />}
      </BusquedaCuenta>
    </div>
    {revision && !comprobante && <ConfirmarTransferencia idJornada={idJornada} revision={revision} alEditar={() => setRevision(undefined)} alNuevo={nueva} alCompletar={resultado => {
      setComprobante(resultado)
      void cache.invalidateQueries({ queryKey: CAJA_KEY })
      void cache.invalidateQueries({ queryKey: ['cuentas'] })
    }} />}
    {revision && comprobante && <section className="grid gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <h2 className="text-xl font-semibold text-heading">{t("Transferencia registrada")}</h2>
      <DatosResumen revision={revision} comprobante={comprobante} />
      <div className="flex flex-wrap justify-end gap-3">
        {puedeImprimir && <BotonComprobante idTransaccion={comprobante.idTransaccion} />}
        <Button onClick={nueva}>{t("Nueva transferencia")}</Button>
      </div>
    </section>}
  </>
}

export function TransferenciaPage() {
  const t = useTranslate()
  const permitido = useAuthStore(s => s.user?.permisos.includes(PERMISO_TRANSFERIR))
  if (!permitido) return <Aviso tono="error">{t("Tu perfil no permite registrar transferencias internas.")}<Button asChild variant="outline" className="w-fit"><Link to="/caja">{t("Volver a Mi ventanilla")}</Link></Button></Aviso>
  return <PaginaVentanilla titulo={t("Registrar transferencia")} sinJornada={t("Abre una jornada en Mi ventanilla para registrar transferencias.")}>
    {idJornada => <FlujoTransferencia idJornada={idJornada} />}
  </PaginaVentanilla>
}
