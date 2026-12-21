import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router'
import { z } from 'zod'

import { useAuthStore } from '@/features/auth'
import { consultarCuentaDestino, mensajeErrorCaja, registrarTransferencia } from '@/features/caja/api/caja.api'
import type { ComprobanteRetiro } from '@/features/caja/api/retiro.contract'
import { PERMISO_TRANSFERIR, type Transferencia } from '@/features/caja/api/transferencia.contract'
import { BotonComprobante } from '@/features/caja/components/BotonComprobante'
import { BusquedaCuenta, Campo, CamposDocumento, CierreConfirmacion, PaginaVentanilla, SelectCampo } from '@/features/caja/components/OperacionVentanilla'
import { CAJA_KEY } from '@/features/caja/hooks/useCaja'
import { useEnvioVentanilla } from '@/features/caja/hooks/useOperacionVentanilla'
import { nuevoRegistroUnico, NUMERO_DOCUMENTO, TIPO_DOCUMENTO } from '@/features/caja/lib/efectivo'
import { formatearFechaHora, formatearMonto } from '@/features/caja/lib/formato'
import { armarPresentantes } from '@/features/caja/lib/retiro'
import { useAutorizadosCuenta, type Cuenta } from '@/features/cuenta'
import { toApiError } from '@/shared/api'
import { centavosDeTexto, dolaresDeCentavos } from '@/shared/lib/monto'
import { Aviso, Button, Cargando, Input, MontoInput } from '@/shared/ui'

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

function mensajeTransferencia(error: unknown, accion: string) {
  const { code } = toApiError(error)
  if (code === 'FUNCION_NO_DISPONIBLE') return 'Las transferencias internas no están habilitadas en esta agencia.'
  if (code === 'CUENTA_DESTINO_INVALIDA') return 'La cuenta de destino no admite transferencias. Verifica el número.'
  if (code === 'FONDOS_INSUFICIENTES') return 'La cuenta de origen no tiene saldo disponible suficiente para la transferencia y su comisión.'
  if (code === 'PERSONA_NO_AUTORIZADA') return 'La transferencia debe solicitarla el titular o una persona autorizada.'
  if (code === 'DOCUMENTO_NO_VERIFICADO' || code === 'DOCUMENTO_NO_COINCIDE') return 'Revisa el tipo y el número de documento de la persona que solicita la transferencia.'
  return mensajeErrorCaja(error, accion, 'No pudimos confirmar el resultado. Reintenta este mismo envío para evitar duplicar la transferencia.')
}

function DatosTransferencia({ cuenta, alRevisar }: { cuenta: Cuenta; alRevisar: (revision: Revision) => void }) {
  const autorizados = useAutorizadosCuenta(cuenta.idCuenta)
  const presentantes = armarPresentantes(cuenta, autorizados.data ?? [])
  const [numero, setNumero] = useState('')
  const destino = useMutation({
    mutationFn: async (numeroCuenta: string) => ({ numeroCuenta, ...await consultarCuentaDestino(numeroCuenta) }),
  })
  const coincideConOrigen = numero.trim().toUpperCase() === cuenta.numeroCuenta.toUpperCase()
  const verificado = !coincideConOrigen && destino.data?.numeroCuenta === numero.trim() ? destino.data : undefined
  const { register, control, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(datosSchema),
    defaultValues: { idPresentante: '', tipoDocumento: '', numeroDocumento: '', monto: '' },
  })

  function consultar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (numero.trim() && !coincideConOrigen && !destino.isPending) destino.mutate(numero.trim())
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
      <h2 className="text-lg font-semibold text-heading">Cuenta de destino</h2>
      <form className="flex flex-wrap items-end gap-3" onSubmit={consultar}>
        <div className="min-w-0 flex-1 sm:max-w-sm">
          <Campo id="transferencia-destino" etiqueta="Número de cuenta de destino" error={coincideConOrigen ? 'Elige una cuenta diferente de la cuenta de origen.' : undefined}>
            <Input id="transferencia-destino" autoComplete="off" maxLength={20} value={numero} disabled={destino.isPending} aria-invalid={coincideConOrigen}
              onChange={evento => { setNumero(evento.target.value); destino.reset() }} />
          </Campo>
        </div>
        <Button type="submit" size="lg" disabled={!numero.trim() || coincideConOrigen || destino.isPending}>
          {destino.isPending ? 'Consultando…' : 'Consultar cuenta'}
        </Button>
      </form>
      {destino.isError && <Aviso tono="error">{toApiError(destino.error).code === 'CUENTA_DESTINO_INVALIDA'
        ? mensajeTransferencia(destino.error, 'consultar la cuenta de destino') : mensajeErrorCaja(destino.error, 'consultar la cuenta de destino')}</Aviso>}
      {verificado && <div className="rounded-xl bg-muted/50 px-4 py-3"><p className="font-semibold text-heading">{verificado.titularEnmascarado}</p><p className="text-sm text-muted-foreground">{verificado.numeroCuenta}</p></div>}
    </section>
    {verificado && (autorizados.isPending ? <Cargando texto="Consultando quién puede transferir…" /> : (
      <form className="grid gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6" onSubmit={revisar}>
        <h2 className="text-lg font-semibold text-heading">Datos de la transferencia</h2>
        {autorizados.isError && <Aviso>No se pudo consultar a las personas autorizadas. Selecciona al titular.</Aviso>}
        <Campo id="transferencia-presentante" etiqueta="Quién solicita la transferencia" error={errors.idPresentante?.message}>
          <SelectCampo id="transferencia-presentante" aria-invalid={!!errors.idPresentante} {...register('idPresentante')}>
            <option value="">Selecciona una persona</option>
            {presentantes.map(persona => <option key={persona.idCliente} value={persona.idCliente}>{persona.nombre}</option>)}
          </SelectCampo>
        </Campo>
        <CamposDocumento id="transferencia" etiquetaTipo="Documento revisado" tipo={register('tipoDocumento')} numero={register('numeroDocumento')}
          errorTipo={errors.tipoDocumento?.message} errorNumero={errors.numeroDocumento?.message} />
        <Controller name="monto" control={control} render={({ field }) => (
          <Campo id="transferencia-monto" etiqueta="Monto de la transferencia" error={errors.monto?.message}>
            <MontoInput validacionEstricta id="transferencia-monto" {...field} aria-invalid={!!errors.monto} aria-describedby={errors.monto ? 'transferencia-monto-error' : undefined} />
          </Campo>
        )} />
        <Button className="justify-self-end" type="submit">Revisar transferencia</Button>
      </form>
    ))}
  </>
}

function ConfirmarTransferencia({ idJornada, revision, alEditar, alNuevo, alCompletar }: {
  idJornada: number
  revision: Revision
  alEditar: () => void
  alNuevo: () => void
  alCompletar: (comprobante: ComprobanteRetiro) => void
}) {
  const { envio, envioIncierto, solicitud } = useEnvioVentanilla(() => registrarTransferencia(idJornada, revision.datos), alCompletar)
  const deshabilitada = !solicitud && envio.isError && toApiError(envio.error).code === 'FUNCION_NO_DISPONIBLE'
  const consultar = () => {
    if (!envio.isPending) envio.mutate()
  }

  return <section className="grid gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6">
    <h2 className="text-xl font-semibold text-heading">{solicitud ? 'Solicitud de transferencia' : 'Confirmar transferencia'}</h2>
    <DatosResumen revision={revision} />
    {deshabilitada ? <>
      <Aviso tono="error">{mensajeTransferencia(envio.error, 'registrar la transferencia')}</Aviso>
      <Button asChild variant="outline" className="w-fit"><Link to="/caja">Volver a Mi ventanilla</Link></Button>
    </> : <CierreConfirmacion operacion="transferencia" articulo="la" solicitud={solicitud} envioIncierto={envioIncierto} pendiente={envio.isPending}
      error={envio.isError ? mensajeTransferencia(envio.error, solicitud ? 'consultar la aprobación' : 'registrar la transferencia') : null}
      alEditar={alEditar} alNuevo={alNuevo} alConfirmar={consultar} />}
  </section>
}

function DatosResumen({ revision, comprobante }: { revision: Revision; comprobante?: ComprobanteRetiro }) {
  const datos = [
    ['Cuenta de origen', revision.origen],
    ['Cuenta de destino', `${revision.datos.numeroCuentaDestino} · ${revision.titularDestino}`],
    ['Solicitante', revision.presentante],
    ['Monto', formatearMonto(comprobante?.monto ?? revision.datos.monto)],
    ...(comprobante ? [
      ['Número de comprobante', comprobante.numeroComprobante],
      ...(comprobante.comision != null ? [['Comisión', formatearMonto(comprobante.comision)]] : []),
      ...(comprobante.fechaHoraSistema ? [['Fecha y hora', formatearFechaHora(comprobante.fechaHoraSistema)]] : []),
    ] : []),
  ]
  return <dl className="grid gap-4 sm:grid-cols-2">{datos.map(([etiqueta, valor]) => (
    <div key={etiqueta}><dt className="text-sm text-muted-foreground">{etiqueta}</dt><dd className="break-words font-semibold text-heading">{valor}</dd></div>
  ))}</dl>
}

function FlujoTransferencia({ idJornada }: { idJornada: number }) {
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
      <BusquedaCuenta key={version} id="transferencia" titulo="Cuenta de origen"
        avisos={cuenta => cuenta.estado !== 'ACTIVA' && <Aviso tono="error">El estado de esta cuenta impide transferencias.</Aviso>}>
        {cuenta => cuenta.estado === 'ACTIVA' && <DatosTransferencia key={cuenta.idCuenta} cuenta={cuenta} alRevisar={setRevision} />}
      </BusquedaCuenta>
    </div>
    {revision && !comprobante && <ConfirmarTransferencia idJornada={idJornada} revision={revision} alEditar={() => setRevision(undefined)} alNuevo={nueva} alCompletar={resultado => {
      setComprobante(resultado)
      void cache.invalidateQueries({ queryKey: CAJA_KEY })
      void cache.invalidateQueries({ queryKey: ['cuentas'] })
    }} />}
    {revision && comprobante && <section className="grid gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <h2 className="text-xl font-semibold text-heading">Transferencia registrada</h2>
      <DatosResumen revision={revision} comprobante={comprobante} />
      <div className="flex flex-wrap justify-end gap-3">
        {puedeImprimir && <BotonComprobante idTransaccion={comprobante.idTransaccion} />}
        <Button onClick={nueva}>Nueva transferencia</Button>
      </div>
    </section>}
  </>
}

export function TransferenciaPage() {
  const permitido = useAuthStore(s => s.user?.permisos.includes(PERMISO_TRANSFERIR))
  if (!permitido) return <Aviso tono="error">Tu perfil no permite registrar transferencias internas.<Button asChild variant="outline" className="w-fit"><Link to="/caja">Volver a Mi ventanilla</Link></Button></Aviso>
  return <PaginaVentanilla titulo="Registrar transferencia" sinJornada="Abre una jornada en Mi ventanilla para registrar transferencias.">
    {idJornada => <FlujoTransferencia idJornada={idJornada} />}
  </PaginaVentanilla>
}
