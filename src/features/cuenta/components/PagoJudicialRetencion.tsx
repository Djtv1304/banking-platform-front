import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Link } from 'react-router'

import { Button, Input, Label } from '@/shared/ui'
import { useAuthStore } from '@/features/auth'
import { toApiError } from '@/shared/api'
import { buscarCuentas } from '@/features/cuenta/api/cuentas.api'
import { solicitarPagoJudicial } from '@/features/cuenta/api/retenciones.api'
import type { ArchivoCliente } from '@/features/clientes/api/archivos'
import { Aviso } from '@/features/cuenta/components/Aviso'
import { EvidenciaJudicial } from '@/features/cuenta/components/EvidenciaJudicial'
import { centavosJudiciales, errorPagoJudicial, huellaEvidenciaJudicial, mensajeErrorPagoJudicial, solicitudJudicialPorRevisar } from '@/features/cuenta/lib/pago-judicial'

interface Destino {
  idCuenta: number
  numeroCuenta: string
  idCliente: number
  idAgencia: string
  nombreTitular?: string | null
}

interface Props {
  idCuenta: number
  idCliente: number
  idRetencion: number
  monto: string
  remanente: string
  onAceptada: (idSolicitud: number) => void
  onCancelar: () => void
}

/** E7-16 · Primero se identifica la cuenta de destino para confirmar el titular; luego se envía a aprobación */
export function PagoJudicialRetencion({ idCuenta, idCliente, idRetencion, monto, remanente, onAceptada, onCancelar }: Props) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const agencia = useAuthStore(s => s.user?.idAgencia)
  const [numero, setNumero] = useState('')
  const [referencia, setReferencia] = useState('')
  const [invalido, setInvalido] = useState<string | null>(null)
  const [destino, setDestino] = useState<Destino | null>(null)
  const [abono, setAbono] = useState('')
  const [beneficiario, setBeneficiario] = useState('')
  const [evidencia, setEvidencia] = useState<ArchivoCliente | null>(null)

  const buscar = useMutation({
    mutationFn: async (numeroCuenta: string) => {
      const { items } = await buscarCuentas({ numeroCuenta, page: '1', pageSize: '5' })
      return items.find(cuenta => cuenta.numeroCuenta === numeroCuenta) ?? null
    },
    onSuccess: cuenta => {
      if (!cuenta) return setInvalido('No encontramos una cuenta con ese número.')
      if (cuenta.idCuenta === idCuenta) return setInvalido('La cuenta de destino debe ser distinta de la cuenta retenida.')
      if (cuenta.idAgencia !== agencia) return setInvalido('La cuenta de destino debe pertenecer a la agencia operativa.')
      setDestino(cuenta)
    },
  })
  const enviar = useMutation({
    mutationFn: async ({ cuenta, importe, titular, archivo }: { cuenta: Destino; importe: string; titular: number; archivo: ArchivoCliente }) =>
      solicitarPagoJudicial(idCuenta, idRetencion, {
        idCuentaDestino: cuenta.idCuenta, referenciaJudicial: referencia.trim(), monto: importe,
        idClienteBeneficiario: titular, evidenciaSha256: await huellaEvidenciaJudicial(idCliente, archivo),
      }),
    onSuccess: ({ idSolicitud }) => onAceptada(idSolicitud),
  })
  const porRevisar = enviar.isError && solicitudJudicialPorRevisar(enviar.error)

  function cambiarNumero(valor: string) {
    setNumero(valor)
    setDestino(null)
    buscar.reset()
    enviar.reset()
  }

  function solicitar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (buscar.isPending || enviar.isPending || porRevisar) return
    const problema = errorPagoJudicial(numero, referencia)
    setInvalido(problema)
    if (problema) return
    if (!destino) {
      buscar.mutate(numero.trim())
      return
    }
    const importe = abono.trim().replace(',', '.')
    const titular = Number(beneficiario)
    if (!/^\d{1,16}(?:\.\d{1,2})?$/.test(importe) || Number(importe) <= 0) {
      setInvalido('Ingresa un abono mayor que cero con hasta dos decimales.')
      return
    }
    if (centavosJudiciales(importe) > centavosJudiciales(remanente)) {
      setInvalido('El abono supera el remanente retenido.')
      return
    }
    if (!/^\d+$/.test(beneficiario) || titular !== destino.idCliente) {
      setInvalido('El identificador del beneficiario de la orden debe coincidir con el titular de destino.')
      return
    }
    if (!evidencia) {
      setInvalido('Selecciona la instrucción de pago del titular de origen.')
      return
    }
    enviar.mutate({ cuenta: destino, importe, titular, archivo: evidencia })
  }

  return (
    <form className="space-y-4" onSubmit={solicitar} noValidate>
      <h3 className="font-semibold">{t("Pago por orden judicial")}</h3>
      <p className="text-sm text-muted-foreground">
        {t("Remanente retenido:")} {monto}{t(". Cada abono requiere una instrucción de pago distinta y se ejecuta después de la aprobación.")}
      </p>
      <fieldset disabled={enviar.isPending || porRevisar} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="pago-destino">{t("Cuenta de destino")}</Label>
            <Input id="pago-destino" value={numero} maxLength={20} disabled={buscar.isPending} onChange={e => cambiarNumero(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="pago-referencia">{t("Referencia de la orden judicial")}</Label>
            <Input id="pago-referencia" value={referencia} maxLength={60} onChange={e => { setReferencia(e.target.value); enviar.reset() }} />
          </div>
        </div>
        {destino && (
          <>
            <p role="status">{t("Destino:")} {destino.numeroCuenta}{destino.nombreTitular ? ` · ${destino.nombreTitular}` : ''} {t("· Cliente")} {destino.idCliente}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label>{t("Monto del abono (USD)")}<Input inputMode="decimal" maxLength={19} value={abono} onChange={e => setAbono(e.target.value)} /></label>
              <label>{t("ID del beneficiario indicado en la orden")}<Input inputMode="numeric" maxLength={10} value={beneficiario} onChange={e => setBeneficiario(e.target.value)} /></label>
            </div>
            <EvidenciaJudicial idCliente={idCliente} clase="ORDEN_PAGO_JUDICIAL" seleccion={evidencia} elegir={setEvidencia} />
          </>
        )}
      </fieldset>
      {invalido && <Aviso tono="error">{localize(invalido)}</Aviso>}
      {buscar.isError && <Aviso tono="error">{toApiError(buscar.error).message}</Aviso>}
      {enviar.isError && <Aviso tono="error">{mensajeErrorPagoJudicial(enviar.error, localize)}</Aviso>}
      {porRevisar && <Link className="underline" to="/aprobaciones">{t("Consultar solicitudes antes de reintentar")}</Link>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={buscar.isPending || enviar.isPending || porRevisar}>
          {destino ? t("Enviar a aprobación") : t("Verificar cuenta de destino")}
        </Button>
        <Button type="button" variant="outline" disabled={enviar.isPending} onClick={onCancelar}>{t("Cancelar")}</Button>
      </div>
    </form>
  )
}
