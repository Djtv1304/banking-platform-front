import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle } from 'lucide-react'

import { toApiError } from '@/shared/api'
import {
  Aviso,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FechaInput,
  Input,
} from '@/shared/ui'
import { fechaEcuador } from '@/shared/lib'
import type { AgenciaDetalle } from '@/features/organizacion/api/agencias.contract'
import { CampoAgencia, inputClassName } from '@/features/organizacion/components/CampoAgencia'
import { useCambiarEstadoAgencia } from '@/features/organizacion/hooks/useAgenciasAdmin'
import {
  mensajeErrorAgenciaLocalizado,
  cambioEstadoAgenciaFormSchema,
  type MotivoFormInput,
} from '@/features/organizacion/lib/agencia-form'
import { a11yCampo, type AccionEstado } from '@/features/organizacion/lib/agencias'
import type { AvisoAgencia } from '@/features/organizacion/lib/aviso-agencia'

export interface CambioEstado {
  agencia: Pick<AgenciaDetalle, 'idAgencia' | 'codigo'>
  accion: AccionEstado
}

type CamposEstado = MotivoFormInput & { confirmacion: string; fechaAviso: string; dispuestoPorControl: boolean }

interface CambiarEstadoAgenciaDialogProps {
  /** null = cerrado */
  cambio: CambioEstado | null
  onCerrar: () => void
  onGuardado: (mensaje: AvisoAgencia | number) => void
  onRestaurarFoco: () => void
}

const TEXTOS: Record<AccionEstado, { titulo: string; descripcion: string; boton: string; hecho: string }> = {
  desactivar: {
    titulo: 'Desactivar agencia',
    descripcion:
      'La agencia seguirá activa hasta que otra persona apruebe la solicitud.',
    boton: 'Solicitar desactivación',
    hecho: 'Desactivamos',
  },
  activar: {
    titulo: 'Activar agencia',
    descripcion: 'Vuelve a estar disponible para operar.',
    boton: 'Activar',
    hecho: 'Activamos',
  },
  eliminar: {
    titulo: 'Eliminar agencia',
    descripcion: 'Otra persona debe aprobar la solicitud. Podrás restaurar la agencia desde Directorios.',
    boton: 'Solicitar eliminación',
    hecho: 'Eliminamos',
  },
  restaurar: {
    titulo: 'Restaurar agencia',
    descripcion: 'La agencia volverá a estar inactiva. Podrás activarla desde Agencias.',
    boton: 'Restaurar',
    hecho: 'Restauramos',
  },
}

/** ORG-02 con `estado` y el motivo, que queda en la auditoría */
export function CambiarEstadoAgenciaDialog({ cambio, onCerrar, onGuardado, onRestaurarFoco }: CambiarEstadoAgenciaDialogProps) {
  const tKnown = useTranslateKnown()
  const actualizar = useCambiarEstadoAgencia()
  const cerrar = () => {
    actualizar.reset()
    onCerrar()
  }
  return (
    <Dialog open={cambio !== null} onOpenChange={(abierto) => !abierto && !actualizar.isPending && cerrar()}>
      <DialogContent showCloseButton={!actualizar.isPending} onCloseAutoFocus={(event) => { event.preventDefault(); onRestaurarFoco() }} className="gap-5 p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">
            {cambio && `${tKnown(TEXTOS[cambio.accion].titulo)} ${cambio.agencia.codigo}`}
          </DialogTitle>
          <DialogDescription>{cambio && tKnown(TEXTOS[cambio.accion].descripcion)}</DialogDescription>
        </DialogHeader>
        {cambio && (
          <FormularioEstado key={`${cambio.agencia.idAgencia}-${cambio.accion}`} cambio={cambio} actualizar={actualizar} onCancelar={cerrar} onGuardado={(mensaje) => { actualizar.reset(); onGuardado(mensaje) }} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function FormularioEstado({ cambio, actualizar, onCancelar, onGuardado }: {
  cambio: CambioEstado
  actualizar: ReturnType<typeof useCambiarEstadoAgencia>
  onCancelar: () => void
  onGuardado: (mensaje: AvisoAgencia | number) => void
}) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const { agencia, accion } = cambio
  const textos = TEXTOS[accion]
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<CamposEstado, unknown, CamposEstado>({
    resolver: zodResolver(cambioEstadoAgenciaFormSchema(accion, fechaEcuador())),
    defaultValues: { motivo: '', confirmacion: '', fechaAviso: '', dispuestoPorControl: false },
  })

  const guardar = ({ motivo, fechaAviso, dispuestoPorControl }: CamposEstado) => {
    const cuerpos = {
      desactivar: { estado: 'I', motivo, ...(dispuestoPorControl ? { cierreDispuestoPorControl: true } : { fechaAvisoCierre: fechaAviso }) },
      activar: { estado: 'A', motivo },
      eliminar: { estado: 'E', motivo, confirmacion: 'ELIMINAR' },
      restaurar: { restaurar: true, motivo },
    } as const
    actualizar.mutate(
      { idAgencia: agencia.idAgencia, body: cuerpos[accion] },
      { onSuccess: (resultado) => onGuardado('idSolicitud' in resultado ? resultado.idSolicitud : { tipo: 'estado', accion, codigo: agencia.codigo }) },
    )
  }

  const errorApi = actualizar.isError ? toApiError(actualizar.error) : null
  const ayuda = t('Queda registrado en la auditoría.')

  return (
    <form onSubmit={handleSubmit(guardar)} noValidate className="flex flex-col gap-5">
      <CampoAgencia id="agencia-motivo" label={t('Motivo')} error={errors.motivo?.message ? tKnown(errors.motivo.message) : undefined} ayuda={ayuda}>
        <Input
          id="agencia-motivo"
          autoComplete="off"
          maxLength={300}
          readOnly={actualizar.isPending}
          className={inputClassName}
          {...a11yCampo('agencia-motivo', errors.motivo?.message, ayuda)}
          {...register('motivo')}
        />
      </CampoAgencia>

      {accion === 'desactivar' && (
        <fieldset disabled={actualizar.isPending} className="flex flex-col gap-4">
          <label className="flex items-start gap-2 text-sm text-heading">
            <input type="checkbox" className="mt-1 size-4" {...register('dispuestoPorControl')} />
            {t('La suspensión la dispuso el organismo de control')}
          </label>
          <Controller
            control={control}
            name="fechaAviso"
            render={({ field }) => (
              <FechaInput
                id="agencia-fecha-aviso" label={t('Fecha del aviso a la Superintendencia y al público')} value={field.value}
                onChange={field.onChange} onBlur={field.onBlur} inputRef={field.ref} inputClassName={inputClassName}
                invalid={!!errors.fechaAviso} errorId={errors.fechaAviso ? 'agencia-fecha-aviso-error' : undefined}
              />
            )}
          />
          {errors.fechaAviso?.message && <p id="agencia-fecha-aviso-error" role="alert" className="text-sm text-destructive">{tKnown(errors.fechaAviso.message)}</p>}
          <p className="text-xs text-muted-foreground">{t('Debe haberse publicado al menos 5 días antes. No se pide si la dispuso el organismo de control.')}</p>
        </fieldset>
      )}

      {accion === 'eliminar' && (
        <CampoAgencia id="agencia-confirmar-eliminacion" label={t('Escribe ELIMINAR para confirmar')} error={errors.confirmacion?.message ? tKnown(errors.confirmacion.message) : undefined}>
          <Input
            id="agencia-confirmar-eliminacion"
            autoComplete="off"
            spellCheck={false}
            readOnly={actualizar.isPending}
            className={inputClassName}
            {...a11yCampo('agencia-confirmar-eliminacion', errors.confirmacion?.message)}
            {...register('confirmacion')}
          />
        </CampoAgencia>
      )}

      {errorApi && (
        <Aviso tono="error">
          {errorApi.bloqueos.length > 0 ? (
            <>
              <p>{t('Estos recursos u operaciones bloquean el cambio de estado.')}</p>
              <ul className="list-disc pl-5">
                {errorApi.bloqueos.map((bloqueo) => <li key={bloqueo}>{bloqueo}</li>)}
              </ul>
            </>
          ) : mensajeErrorAgenciaLocalizado(errorApi, tKnown)}
        <CodigoSoporte error={errorApi} /></Aviso>
      )}

      <DialogFooter className="-mx-6 -mb-6 px-6">
        <Button type="button" variant="outline" size="lg" onClick={onCancelar} disabled={actualizar.isPending} className="rounded-lg px-4">
          {t('Cancelar')}
        </Button>
        <Button
          type="submit"
          size="lg"
          variant={accion === 'desactivar' || accion === 'eliminar' ? 'destructive' : 'default'}
          disabled={actualizar.isPending}
          className="rounded-lg px-4 font-semibold"
        >
          {actualizar.isPending && <LoaderCircle className="animate-spin" />}
          {actualizar.isPending ? t('Procesando…') : tKnown(textos.boton)}
        </Button>
      </DialogFooter>
    </form>
  )
}
