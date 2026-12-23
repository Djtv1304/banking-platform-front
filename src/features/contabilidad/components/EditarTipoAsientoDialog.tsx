import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import type { MensajeContable } from '@/features/contabilidad/lib/mensajes'
import { toApiError } from '@/shared/api'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, Textarea } from '@/shared/ui'
import type { TipoAsiento } from '@/features/contabilidad/api/tipos-conceptos.contract'
import { CampoCuenta, inputCuentaClassName } from '@/features/contabilidad/components/CampoCuenta'
import { FormularioCatalogo } from '@/features/contabilidad/components/CatalogoContable'
import { useEditarTipoAsiento } from '@/features/contabilidad/hooks/useTiposConceptos'
import { a11yCampoCuenta } from '@/features/contabilidad/lib/cuenta-form'
import {
  LARGO_MAXIMO,
  erroresDeFormulario,
  mensajeErrorTiposConceptos,
  soloCambios,
  tipoAsientoFormSchema,
  type TipoAsientoFormData,
} from '@/features/contabilidad/lib/tipos-conceptos'

interface EditarTipoAsientoDialogProps {
  /** null = cerrado */
  tipo: TipoAsiento | null
  onCerrar: () => void
  onHecho: (mensaje: MensajeContable) => void
}

/** Nombre y descripción: el código, la clase y el módulo los fija el software */
export function EditarTipoAsientoDialog({ tipo, onCerrar, onHecho }: EditarTipoAsientoDialogProps) {
  const t = useTranslate()
  return (
    <Dialog open={tipo !== null} onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent className="gap-5 p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">{t("Editar tipo de asiento")}</DialogTitle>
          <DialogDescription className="font-mono">{tipo?.codigo}</DialogDescription>
        </DialogHeader>
        {tipo && <FormularioTipo key={tipo.idTipoAsiento} tipo={tipo} onCerrar={onCerrar} onHecho={onHecho} />}
      </DialogContent>
    </Dialog>
  )
}

function FormularioTipo({ tipo, onCerrar, onHecho }: EditarTipoAsientoDialogProps & { tipo: TipoAsiento }) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const editar = useEditarTipoAsiento()
  const [errorGeneral, setErrorGeneral] = useState<ReturnType<typeof toApiError> | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<TipoAsientoFormData>({
    resolver: zodResolver(tipoAsientoFormSchema),
    defaultValues: { nombre: tipo.nombre, descripcion: tipo.descripcion },
  })

  const guardar = (datos: TipoAsientoFormData) => {
    const cambios = soloCambios<TipoAsientoFormData>(tipo, datos)
    if (!cambios) return onCerrar()
    setErrorGeneral(null)
    editar.mutate(
      { id: tipo.idTipoAsiento, cambios },
      {
        onSuccess: ({ nombre }) => onHecho({ clave: 'Actualizamos el tipo de asiento {nombre}.', valores: { nombre } }),
        onError: (error) => {
          const apiError = toApiError(error)
          const deCampo = erroresDeFormulario(apiError, ['nombre', 'descripcion'])
          if (deCampo.size === 0) setErrorGeneral(apiError)
          deCampo.forEach((message, campo) => setError(campo, { type: 'server', message }))
        },
      },
    )
  }

  return (
    <FormularioCatalogo onSubmit={handleSubmit(guardar)} error={errorGeneral ? mensajeErrorTiposConceptos(errorGeneral, traducir) : null} guardando={editar.isPending} onCancelar={onCerrar}>
      <CampoCuenta id="tipo-nombre" label={t("Nombre")} error={errors.nombre?.message && (errors.nombre.type === 'server' ? errors.nombre.message : traducir(errors.nombre.message))}>
        <Input
          id="tipo-nombre"
          autoComplete="off"
          maxLength={LARGO_MAXIMO.nombre}
          className={inputCuentaClassName}
          {...a11yCampoCuenta('tipo-nombre', errors.nombre?.message)}
          {...register('nombre')}
        />
      </CampoCuenta>
      <CampoCuenta id="tipo-descripcion" label={t("Descripción")} error={errors.descripcion?.message && (errors.descripcion.type === 'server' ? errors.descripcion.message : traducir(errors.descripcion.message))}>
        <Textarea
          id="tipo-descripcion"
          maxLength={LARGO_MAXIMO.descripcion}
          {...a11yCampoCuenta('tipo-descripcion', errors.descripcion?.message)}
          {...register('descripcion')}
        />
      </CampoCuenta>
    </FormularioCatalogo>
  )
}
