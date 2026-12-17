import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useForm } from 'react-hook-form'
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
  Input,
} from '@/shared/ui'
import type { AgenciaDetalle } from '@/features/organizacion/api/agencias.contract'
import { CampoAgencia, inputClassName } from '@/features/organizacion/components/CampoAgencia'
import { useCambiarEstadoAgencia } from '@/features/organizacion/hooks/useAgenciasAdmin'
import {
  mensajeErrorAgenciaLocalizado,
  cambioEstadoAgenciaFormSchema,
  type MotivoFormData,
  type MotivoFormInput,
} from '@/features/organizacion/lib/agencia-form'
import { a11yCampo, type AccionEstado } from '@/features/organizacion/lib/agencias'
import type { AvisoAgencia } from '@/features/organizacion/lib/aviso-agencia'

export interface CambioEstado {
  agencia: Pick<AgenciaDetalle, 'idAgencia' | 'codigo'>
  accion: AccionEstado
}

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
      <DialogContent showLanguageMenu showCloseButton={!actualizar.isPending} onCloseAutoFocus={(event) => { event.preventDefault(); onRestaurarFoco() }} className="gap-5 p-6 sm:max-w-lg">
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
    handleSubmit,
    formState: { errors },
  } = useForm<MotivoFormInput & { confirmacion: string }, unknown, MotivoFormData & { confirmacion: string }>({
    resolver: zodResolver(cambioEstadoAgenciaFormSchema(accion)),
    defaultValues: { motivo: '', confirmacion: '' },
  })

  const guardar = ({ motivo }: MotivoFormData) => {
    const cuerpos = {
      desactivar: { estado: 'I', motivo },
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
        </Aviso>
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
