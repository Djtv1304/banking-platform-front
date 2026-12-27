import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle } from 'lucide-react'

import type { MensajeContable } from '@/features/contabilidad/lib/mensajes'
import { toApiError } from '@/shared/api'
import {
  Aviso,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
} from '@/shared/ui'
import type { Feriado } from '@/features/contabilidad/api/feriados.contract'
import { CampoCuenta, inputCuentaClassName } from '@/features/contabilidad/components/CampoCuenta'
import { useCrearFeriado, useEditarFeriado } from '@/features/contabilidad/hooks/useFeriados'
import { a11yCampoCuenta } from '@/features/contabilidad/lib/cuenta-form'
import {
  LARGO_MAXIMO_MOTIVO_TRASLADO,
  LARGO_MAXIMO_NOMBRE_FERIADO,
  MAXIMO_DIAS_FERIADO,
  aEntrada,
  aParche,
  feriadoFormSchemaDesde,
  mensajeErrorFeriados,
  valoresIniciales,
  type FeriadoFormData,
  type FeriadoFormInput,
} from '@/features/contabilidad/lib/feriados'

/** `undefined` = cerrado, `null` = registrar uno nuevo, un feriado = editarlo */
export type FeriadoEnEdicion = Feriado | null | undefined

interface FeriadoDialogProps {
  feriado: FeriadoEnEdicion
  fechaVigente: string
  onCerrar: () => void
  onHecho: (mensaje: MensajeContable) => void
}

/** Registrar o cambiar un feriado nacional. El rango es el descanso efectivo */
export function FeriadoDialog({ feriado, fechaVigente, onCerrar, onHecho }: FeriadoDialogProps) {
  const t = useTranslate()
  return (
    <Dialog open={feriado !== undefined} onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent className="gap-5 p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">
            {feriado ? t('Editar {nombre}', { nombre: feriado.nombre }) : t('Registrar feriado')}
          </DialogTitle>
          <DialogDescription>{t("Los días del rango dejan de ser hábiles en el calendario contable. Solo se cambian días posteriores a la fecha vigente.")}
          </DialogDescription>
        </DialogHeader>
        {feriado !== undefined && (
          <FormularioFeriado key={feriado?.idFeriado ?? 'nuevo'} feriado={feriado} fechaVigente={fechaVigente} onCancelar={onCerrar} onHecho={onHecho} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function FormularioFeriado({
  feriado,
  fechaVigente,
  onCancelar,
  onHecho,
}: {
  feriado: Feriado | null
  fechaVigente: string
  onCancelar: () => void
  onHecho: (mensaje: MensajeContable) => void
}) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const crear = useCrearFeriado()
  const editar = useEditarFeriado()
  const [errorGeneral, setErrorGeneral] = useState<ReturnType<typeof toApiError> | 'sin-cambio' | null>(null)
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<FeriadoFormInput, unknown, FeriadoFormData>({
    resolver: zodResolver(feriadoFormSchemaDesde(fechaVigente)),
    defaultValues: valoresIniciales(feriado),
  })
  const trasladado = useWatch({ control, name: 'trasladado' })
  const procesando = crear.isPending || editar.isPending

  const alFallar = (error: unknown) => setErrorGeneral(toApiError(error))

  const guardar = (datos: FeriadoFormData) => {
    setErrorGeneral(null)
    if (!feriado) {
      crear.mutate(aEntrada(datos), { onSuccess: (nuevo) => onHecho({ clave: 'Registramos el feriado {nombre}.', valores: { nombre: nuevo.nombre } }), onError: alFallar })
      return
    }
    const parche = aParche(feriado, datos)
    if (!parche) {
      setErrorGeneral('sin-cambio')
      return
    }
    editar.mutate(
      { id: feriado.idFeriado, parche },
      { onSuccess: (cambiado) => onHecho({ clave: 'Actualizamos el feriado {nombre}.', valores: { nombre: cambiado.nombre } }), onError: alFallar },
    )
  }

  return (
    <form onSubmit={handleSubmit(guardar)} noValidate className="flex flex-col gap-5">
      <CampoCuenta id="feriado-nombre" label={t("Nombre")} error={errors.nombre?.message && traducir(errors.nombre.message)}>
        <Input
          id="feriado-nombre"
          autoComplete="off"
          maxLength={LARGO_MAXIMO_NOMBRE_FERIADO}
          className={inputCuentaClassName}
          {...a11yCampoCuenta('feriado-nombre', errors.nombre?.message)}
          {...register('nombre')}
        />
      </CampoCuenta>

      <div className="grid gap-4 sm:grid-cols-2">
        <CampoCuenta id="feriado-desde" label={t("Primer día de descanso")} error={errors.fechaDesde?.message && traducir(errors.fechaDesde.message)}>
          <Input id="feriado-desde" type="date" className={inputCuentaClassName} {...a11yCampoCuenta('feriado-desde', errors.fechaDesde?.message)} {...register('fechaDesde')} />
        </CampoCuenta>
        <CampoCuenta
          id="feriado-hasta"
          label={t("Último día de descanso")}
          error={errors.fechaHasta?.message && traducir(errors.fechaHasta.message)}
          ayuda={t('Igual al primero si es un solo día. Máximo {dias} días.', { dias: MAXIMO_DIAS_FERIADO })}
        >
          <Input
            id="feriado-hasta"
            type="date"
            className={inputCuentaClassName}
            {...a11yCampoCuenta('feriado-hasta', errors.fechaHasta?.message, 'ayuda')}
            {...register('fechaHasta')}
          />
        </CampoCuenta>
      </div>

      <div className="flex items-center gap-3">
        <Checkbox
          id="feriado-trasladado"
          checked={trasladado}
          onCheckedChange={(marcado) => setValue('trasladado', marcado === true, { shouldValidate: false })}
        />
        <Label htmlFor="feriado-trasladado" className="text-sm font-medium text-heading">{t("El feriado se trasladó de otro día")}
        </Label>
      </div>

      {trasladado && (
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoCuenta id="feriado-original" label={t("Día en que caía")} error={errors.fechaOriginal?.message && traducir(errors.fechaOriginal.message)}>
            <Input id="feriado-original" type="date" className={inputCuentaClassName} {...a11yCampoCuenta('feriado-original', errors.fechaOriginal?.message)} {...register('fechaOriginal')} />
          </CampoCuenta>
          <CampoCuenta id="feriado-motivo" label={t("Motivo del traslado")} error={errors.motivoTraslado?.message && traducir(errors.motivoTraslado.message)}>
            <Input
              id="feriado-motivo"
              autoComplete="off"
              maxLength={LARGO_MAXIMO_MOTIVO_TRASLADO}
              className={inputCuentaClassName}
              {...a11yCampoCuenta('feriado-motivo', errors.motivoTraslado?.message)}
              {...register('motivoTraslado')}
            />
          </CampoCuenta>
        </div>
      )}

      {errorGeneral && <Aviso tono="error">{errorGeneral === 'sin-cambio' ? t('No cambiaste nada.') : mensajeErrorFeriados(errorGeneral, 'mantenimiento', traducir)}</Aviso>}

      <DialogFooter className="-mx-6 -mb-6 px-6">
        <Button type="button" variant="outline" size="lg" onClick={onCancelar} className="rounded-lg px-4">
          {t("Cancelar")}</Button>
        <Button type="submit" size="lg" disabled={procesando} className="rounded-lg px-4 font-semibold">
          {procesando && <LoaderCircle className="animate-spin" />}
          {feriado ? t('Guardar') : t('Registrar')}
        </Button>
      </DialogFooter>
    </form>
  )
}
