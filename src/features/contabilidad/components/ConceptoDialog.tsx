import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import type { MensajeContable } from '@/features/contabilidad/lib/mensajes'
import { toApiError } from '@/shared/api'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, Textarea } from '@/shared/ui'
import type { ConceptoContable } from '@/features/contabilidad/api/tipos-conceptos.contract'
import { CampoCuenta, inputCuentaClassName } from '@/features/contabilidad/components/CampoCuenta'
import { FormularioCatalogo } from '@/features/contabilidad/components/CatalogoContable'
import { useCrearConcepto, useEditarConcepto } from '@/features/contabilidad/hooks/useTiposConceptos'
import { a11yCampoCuenta } from '@/features/contabilidad/lib/cuenta-form'
import {
  LARGO_MAXIMO,
  conceptoEdicionFormSchema,
  conceptoNuevoFormSchema,
  erroresDeFormulario,
  mensajeErrorTiposConceptos,
  soloCambios,
  type ConceptoFormData,
} from '@/features/contabilidad/lib/tipos-conceptos'

/** undefined = cerrado; null = concepto nuevo */
export type ConceptoEnEdicion = ConceptoContable | null | undefined

interface ConceptoDialogProps {
  concepto: ConceptoEnEdicion
  onCerrar: () => void
  onHecho: (mensaje: MensajeContable) => void
}

export function ConceptoDialog({ concepto, onCerrar, onHecho }: ConceptoDialogProps) {
  const t = useTranslate()
  return (
    <Dialog open={concepto !== undefined} onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent className="gap-5 p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">{concepto ? t('Editar concepto') : t('Nuevo concepto')}</DialogTitle>
          <DialogDescription className={concepto ? 'font-mono' : undefined}>
            {concepto ? concepto.codigo : t('El código no se puede cambiar después.')}
          </DialogDescription>
        </DialogHeader>
        {concepto !== undefined && (
          <FormularioConcepto key={concepto?.idConceptoContable ?? 'nuevo'} concepto={concepto} onCerrar={onCerrar} onHecho={onHecho} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function FormularioConcepto({ concepto, onCerrar, onHecho }: ConceptoDialogProps & { concepto: ConceptoContable | null }) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const crear = useCrearConcepto()
  const editar = useEditarConcepto()
  const [errorGeneral, setErrorGeneral] = useState<ReturnType<typeof toApiError> | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ConceptoFormData>({
    resolver: zodResolver(concepto ? conceptoEdicionFormSchema : conceptoNuevoFormSchema),
    defaultValues: { codigo: concepto?.codigo ?? '', detalle: concepto?.detalle ?? '' },
  })

  const onError = (error: unknown) => {
    const apiError = toApiError(error)
    const deCampo = erroresDeFormulario(apiError, concepto ? ['detalle'] : ['codigo', 'detalle'])
    if (deCampo.size === 0) setErrorGeneral(apiError)
    deCampo.forEach((message, campo) => setError(campo, { type: campo === 'codigo' && apiError.code === 'CONCEPTO_DUPLICADO' ? 'duplicado' : 'server', message }))
  }

  const guardar = (datos: ConceptoFormData) => {
    setErrorGeneral(null)
    if (!concepto) {
      crear.mutate(datos, { onSuccess: ({ codigo }) => onHecho({ clave: 'Creamos el concepto {codigo}.', valores: { codigo } }), onError })
      return
    }
    const cambios = soloCambios<{ detalle: string }>(concepto, { detalle: datos.detalle })
    if (!cambios) return onCerrar()
    editar.mutate(
      { id: concepto.idConceptoContable, cambios },
      { onSuccess: ({ codigo }) => onHecho({ clave: 'Actualizamos el concepto {codigo}.', valores: { codigo } }), onError },
    )
  }

  return (
    <FormularioCatalogo onSubmit={handleSubmit(guardar)} error={errorGeneral ? mensajeErrorTiposConceptos(errorGeneral, traducir) : null} guardando={crear.isPending || editar.isPending} onCancelar={onCerrar}>
      {!concepto && (
        <CampoCuenta id="concepto-codigo" label={t("Código")} error={errors.codigo?.message && (errors.codigo.type === 'server' ? errors.codigo.message : traducir(errors.codigo.message))} ayuda={t("Letras, números y guion bajo. Por ejemplo, PAGO_SERVICIOS.")}>
          <Input
            id="concepto-codigo"
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={LARGO_MAXIMO.codigo}
            className={`${inputCuentaClassName} font-mono uppercase`}
            {...a11yCampoCuenta('concepto-codigo', errors.codigo?.message, 'ayuda')}
            {...register('codigo')}
          />
        </CampoCuenta>
      )}
      <CampoCuenta id="concepto-detalle" label={t("Detalle")} error={errors.detalle?.message && (errors.detalle.type === 'server' ? errors.detalle.message : traducir(errors.detalle.message))}>
        <Textarea
          id="concepto-detalle"
          maxLength={LARGO_MAXIMO.detalle}
          {...a11yCampoCuenta('concepto-detalle', errors.detalle?.message)}
          {...register('detalle')}
        />
      </CampoCuenta>
    </FormularioCatalogo>
  )
}
