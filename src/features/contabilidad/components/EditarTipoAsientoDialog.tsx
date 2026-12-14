import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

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
  onHecho: (mensaje: string) => void
}

/** Nombre y descripción: el código, la clase y el módulo los fija el software */
export function EditarTipoAsientoDialog({ tipo, onCerrar, onHecho }: EditarTipoAsientoDialogProps) {
  return (
    <Dialog open={tipo !== null} onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent className="gap-5 p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">Editar tipo de asiento</DialogTitle>
          <DialogDescription className="font-mono">{tipo?.codigo}</DialogDescription>
        </DialogHeader>
        {tipo && <FormularioTipo key={tipo.idTipoAsiento} tipo={tipo} onCerrar={onCerrar} onHecho={onHecho} />}
      </DialogContent>
    </Dialog>
  )
}

function FormularioTipo({ tipo, onCerrar, onHecho }: EditarTipoAsientoDialogProps & { tipo: TipoAsiento }) {
  const editar = useEditarTipoAsiento()
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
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
        onSuccess: ({ nombre }) => onHecho(`Actualizamos el tipo de asiento ${nombre}.`),
        onError: (error) => {
          const apiError = toApiError(error)
          const deCampo = erroresDeFormulario(apiError, ['nombre', 'descripcion'])
          if (deCampo.size === 0) setErrorGeneral(mensajeErrorTiposConceptos(apiError))
          deCampo.forEach((message, campo) => setError(campo, { message }))
        },
      },
    )
  }

  return (
    <FormularioCatalogo onSubmit={handleSubmit(guardar)} error={errorGeneral} guardando={editar.isPending} onCancelar={onCerrar}>
      <CampoCuenta id="tipo-nombre" label="Nombre" error={errors.nombre?.message}>
        <Input
          id="tipo-nombre"
          autoComplete="off"
          maxLength={LARGO_MAXIMO.nombre}
          className={inputCuentaClassName}
          {...a11yCampoCuenta('tipo-nombre', errors.nombre?.message)}
          {...register('nombre')}
        />
      </CampoCuenta>
      <CampoCuenta id="tipo-descripcion" label="Descripción" error={errors.descripcion?.message}>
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
