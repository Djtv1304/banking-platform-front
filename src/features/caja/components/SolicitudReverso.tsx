import { localizarValidacionCaja } from '@/features/caja/lib/localizacion'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { ErrorApi } from '@/shared/ui/error-api'
import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router'

import { armarDesglose, claveDenominacion, totalDesglose } from '@/features/boveda'
import { toApiError } from '@/shared/api'
import { mensajeErrorReverso, solicitarReverso } from '@/features/caja/api/caja.api'
import { useAuthStore } from '@/features/auth'
import { consultarMotivosReverso, MOTIVO_REVERSO_MAX, type EfectivoReverso, type SolicitudReverso as Solicitud } from '@/features/caja/api/reverso.contract'
import { consultarVistaPreviaReverso } from '@/features/caja/api/reverso-vista.contract'
import { VistaPreviaReverso } from '@/features/caja/components/VistaPreviaReverso'
import { Campo, SeccionDesglose } from '@/features/caja/components/OperacionVentanilla'
import { useValoresDenominaciones } from '@/features/caja/hooks/useOperacionVentanilla'
import { formatearMonto } from '@/features/caja/lib/formato'
import { formularioReversoSchema, REVERSO_VACIO, tituloDesgloseReverso } from '@/features/caja/lib/reverso'
import { marcarReversoSolicitado, useSolicitudReverso } from '@/features/caja/store/reversos-solicitados.store'
import {
  AvisoRequiereAprobacion,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Textarea,
} from '@/shared/ui'

export interface SolicitudReversoProps {
  idTransaccion: number
  /** «Depósito», «Retiro»…: lo que se reversa */
  operacion: string
  monto: number
  efectivo: EfectivoReverso
  /** En una fila de tabla el botón es pequeño */
  compacto?: boolean
}

/**
 * E7-08 · Pide el reverso de una operación de ventanilla con su motivo y, si fue en efectivo, las piezas que se
 * devuelven o se reciben. Queda pendiente: otra persona lo aprueba en Aprobaciones (E0-08) y recién ahí se aplica.
 */
export function SolicitudReverso({ idTransaccion, operacion, monto, efectivo, compacto = false }: SolicitudReversoProps) {
  const language = useLanguage()
  const t = useTranslate()
  const ambito = useAuthStore(s => s.user ? `${s.user.idOrganizacion}:${s.user.idUsuario}` : '')
  const [abierto, setAbierto] = useState(false)
  const idSolicitud = useSolicitudReverso(idTransaccion)
  const [reversada, setReversada] = useState<number>()

  if (reversada === idTransaccion && !abierto) return <span>{t("Reversada")}</span>

  if (idSolicitud !== undefined && !abierto) {
    return (
      <Link className="w-fit text-sm font-medium text-link underline-offset-4 hover:underline" to={`/aprobaciones/${idSolicitud}`}>
        {t("Reverso pendiente · Solicitud")} {idSolicitud}
      </Link>
    )
  }

  const descripcion = t('{operacion} por {monto}', { operacion, monto: formatearMonto(monto, language) })
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size={compacto ? 'sm' : 'default'}
        className="w-fit"
        aria-label={compacto ? t('Reversar {operacion}', { operacion: descripcion.toLowerCase() }) : undefined}
        onClick={() => setAbierto(true)}
      >
        {t("Reversar")}
      </Button>
      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="max-h-[90vh] gap-5 overflow-y-auto p-6 sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-heading">{t("Solicitar reverso")}</DialogTitle>
            <DialogDescription>
              {descripcion} {t("· Transacción")} {idTransaccion}{t(". Otra persona debe aprobar el reverso antes de que se aplique.")}
            </DialogDescription>
          </DialogHeader>
          {abierto && (
            <FormularioReverso
              key={ambito}
              idTransaccion={idTransaccion}
              monto={monto}
              efectivo={efectivo}
              idSolicitud={idSolicitud}
              alDetectarReverso={() => setReversada(idTransaccion)}
              cerrar={() => setAbierto(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

function yaReversada(error: unknown) {
  const codigo = toApiError(error).code
  return codigo === 'YA_REVERSADA' || codigo === 'TRANSACCION_YA_REVERSADA'
}

function FormularioReverso({
  idTransaccion, monto, efectivo, idSolicitud, cerrar, alDetectarReverso,
}: Pick<SolicitudReversoProps, 'idTransaccion' | 'monto' | 'efectivo'> & { idSolicitud: number | undefined; cerrar: () => void; alDetectarReverso: () => void }) {
  const language = useLanguage()
  const t = useTranslate()
  const { catalogo, valores } = useValoresDenominaciones()
  const usuario = useAuthStore(s => s.user)
  const [codigoMotivo, seleccionarMotivo] = useState('')
  const motivos = useQuery({
    queryKey: ['transacciones', 'motivos-reverso', usuario?.idOrganizacion, usuario?.idUsuario],
    queryFn: ({ signal }) => consultarMotivosReverso(signal),
    enabled: Boolean(usuario?.idOrganizacion),
    gcTime: 0,
    retry: false,
  })
  // La primera consulta, sin fecha, trae los días que se pueden elegir.
  const [dias, setDias] = useState<{ desde: string; hasta: string }>()
  const [elegida, setElegida] = useState<string>()
  const fechaValor = elegida && elegida !== dias?.hasta ? elegida : undefined
  const fueraDeRango = Boolean(dias && fechaValor && (fechaValor < dias.desde || fechaValor > dias.hasta))
  const vista = useQuery({
    queryKey: ['transacciones', 'reverso-vista-previa', usuario?.idOrganizacion, usuario?.idUsuario, idTransaccion, fechaValor],
    queryFn: ({ signal }) => consultarVistaPreviaReverso(idTransaccion, fechaValor, signal),
    enabled: Boolean(usuario?.idOrganizacion) && !fueraDeRango && idSolicitud === undefined,
    placeholderData: keepPreviousData,
    gcTime: 0,
    retry: false,
  })
  if (!dias && vista.data) setDias({ desde: vista.data.fechaOperacion, hasta: vista.data.fechaContable })
  const sinVistaPrevia = fechaValor !== undefined && (fueraDeRango || !vista.isSuccess || vista.isPlaceholderData)
  const { register, control, handleSubmit, setValue, formState: { errors } } = useForm({
    defaultValues: REVERSO_VACIO,
    resolver: zodResolver(formularioReversoSchema(monto, efectivo, valores)),
  })
  const cantidades = useWatch({ control, name: 'cantidades' }) ?? {}
  const total = totalDesglose(armarDesglose(cantidades), valores)
  const solicitar = useMutation({
    mutationFn: (solicitud: Solicitud) => solicitarReverso(idTransaccion, solicitud),
    onError: error => {
      if (yaReversada(error)) alDetectarReverso()
    },
    onSuccess: (aceptada) => marcarReversoSolicitado(idTransaccion, aceptada.idSolicitud),
  })

  if (solicitar.isError && yaReversada(solicitar.error)) {
    return (
      <>
        <ErrorApi error={solicitar.error} mensaje={t("Esta operación ya fue reversada.")} />
        <DialogFooter><Button type="button" onClick={cerrar}>{t("Cerrar")}</Button></DialogFooter>
      </>
    )
  }

  if (idSolicitud !== undefined) {
    return (
      <>
        <AvisoRequiereAprobacion idSolicitud={idSolicitud} />
        <DialogFooter>
          <Button type="button" onClick={cerrar}>{t("Listo")}</Button>
        </DialogFooter>
      </>
    )
  }

  const enviar = handleSubmit((solicitud) => {
    if (!solicitar.isPending && !sinVistaPrevia) solicitar.mutate({
      ...solicitud,
      ...(codigoMotivo && { codigoMotivo }),
      ...(fechaValor && { fechaValor }),
    })
  })
  const idMotivo = `reverso-motivo-${idTransaccion}`
  const idFechaValor = `reverso-fecha-valor-${idTransaccion}`
  return (
    <form noValidate aria-busy={solicitar.isPending} onSubmit={enviar} className="grid gap-5">
      <fieldset disabled={solicitar.isPending} className="grid min-w-0 gap-5">
        <dl>
          <dt className="text-sm text-muted-foreground">{t("Monto que se reversa")}</dt>
          <dd className="text-lg font-semibold text-heading tabular-nums">{formatearMonto(monto, language)}</dd>
        </dl>
        {!!motivos.data?.length && (
          <label className="grid gap-1 text-sm">
            {t('Motivo configurado')}
            <select
              className="rounded-lg border bg-field px-3 py-2"
              value={codigoMotivo}
              onChange={evento => {
                const codigo = evento.currentTarget.value
                seleccionarMotivo(codigo)
                setValue('motivo', motivos.data.find(motivo => motivo.codigo === codigo)?.nombre ?? '', { shouldValidate: true })
              }}
            >
              <option value="">{t('Escribir otro motivo')}</option>
              {motivos.data.map(motivo => <option key={motivo.codigo} value={motivo.codigo}>{motivo.nombre}</option>)}
            </select>
          </label>
        )}
        <Campo id={idMotivo} etiqueta={t("Motivo del reverso")} error={localizarValidacionCaja(errors.motivo?.message, language)}>
          <Textarea
            id={idMotivo}
            rows={3}
            maxLength={MOTIVO_REVERSO_MAX}
            readOnly={Boolean(codigoMotivo)}
            aria-invalid={!!errors.motivo}
            aria-describedby={errors.motivo ? `${idMotivo}-error` : undefined}
            {...register('motivo')}
          />
        </Campo>
        {dias && dias.desde < dias.hasta && (
          <Campo id={idFechaValor} etiqueta={t('Fecha valor')} error={fueraDeRango ? t('La fecha valor va desde el día de la operación hasta hoy.') : undefined}>
            <Input
              id={idFechaValor}
              type="date"
              className="w-fit"
              min={dias.desde}
              max={dias.hasta}
              value={elegida ?? dias.hasta}
              aria-invalid={fueraDeRango}
              aria-describedby={fueraDeRango ? `${idFechaValor}-error` : undefined}
              onChange={(evento) => setElegida(evento.target.value)}
            />
          </Campo>
        )}
        {vista.data && !vista.isError && !fueraDeRango && <VistaPreviaReverso vista={vista.data} />}
        {fechaValor && !fueraDeRango && vista.isError && <ErrorApi error={vista.error} mensaje={mensajeErrorReverso(vista.error, language)} />}
        {efectivo === 'ninguna' ? (
          <p className="text-sm text-muted-foreground">{t("La transferencia se reversa entre las cuentas, sin efectivo.")}</p>
        ) : (
          <SeccionDesglose
            id={`reverso-desglose-${idTransaccion}`}
            titulo={tituloDesgloseReverso(efectivo)}
            catalogo={catalogo}
            cantidades={cantidades}
            total={total}
            registrar={(id) => register(`cantidades.${claveDenominacion(id)}`)}
            errores={errors.cantidades}
          />
        )}
      </fieldset>
      {solicitar.isError && <ErrorApi error={solicitar.error} mensaje={mensajeErrorReverso(solicitar.error, language)} />}
      <DialogFooter>
        <Button type="button" variant="ghost" disabled={solicitar.isPending} onClick={cerrar}>
          {t("Cancelar")}
        </Button>
        <Button type="submit" variant="destructive" disabled={solicitar.isPending || sinVistaPrevia || (efectivo !== 'ninguna' && !catalogo.data?.length)}>
          {solicitar.isPending ? t("Enviando…") : t("Solicitar reverso")}
        </Button>
      </DialogFooter>
    </form>
  )
}
