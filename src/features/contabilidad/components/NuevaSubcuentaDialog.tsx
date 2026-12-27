import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle } from 'lucide-react'

import { ApiError, toApiError } from '@/shared/api'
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
  ErrorApi,
  Input,
  Label,
} from '@/shared/ui'
import { CampoCuenta, inputCuentaClassName } from '@/features/contabilidad/components/CampoCuenta'
import { useCrearCuenta } from '@/features/contabilidad/hooks/useMantenimientoCuentas'
import type { NodoCuenta } from '@/features/contabilidad/lib/arbol'
import { LARGO_CODIGO_SUBCUENTA, bloqueosCuenta } from '@/features/contabilidad/lib/cuenta-contable'
import { etiquetaCodigoContable } from '@/features/contabilidad/lib/etiquetas'
import {
  mensajeValidacionCuenta,
  LARGO_MAXIMO_NOMBRE,
  siguienteCodigoLibre,
  subcuentaFormSchema,
  type SubcuentaFormData,
  type SubcuentaFormInput,
  a11yCampoCuenta,
} from '@/features/contabilidad/lib/cuenta-form'
import { erroresDeCampo, mensajeErrorPlanCuentas, type ResultadoCuenta } from '@/features/contabilidad/lib/mensajes'

interface NuevaSubcuentaDialogProps {
  /** Cuenta superior; null = cerrado */
  padre: NodoCuenta | null
  onCerrar: () => void
  onHecho: (resultado: ResultadoCuenta) => void
}

/** Alta de una subcuenta bajo la cuenta seleccionada (POST propuesto) */
export function NuevaSubcuentaDialog({ padre, onCerrar, onHecho }: NuevaSubcuentaDialogProps) {
  const t = useTranslate()
  const language = useLanguage()
  return (
    <Dialog open={padre !== null} onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent className="gap-5 p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">{t("Nueva subcuenta")}</DialogTitle>
          <DialogDescription>
            {padre &&
              t('Bajo {codigo} · {nombre}. Hereda su naturaleza ({naturaleza}).', { codigo: padre.cuenta.codigoCuenta, nombre: padre.cuenta.nombreCuenta, naturaleza: padre.cuenta.naturaleza.trim() ? etiquetaCodigoContable(padre.cuenta.naturaleza, language) : '—' })}
          </DialogDescription>
        </DialogHeader>
        {padre && <FormularioSubcuenta key={padre.cuenta.idCuentaContable} padre={padre} onCancelar={onCerrar} onHecho={onHecho} />}
      </DialogContent>
    </Dialog>
  )
}

function FormularioSubcuenta({ padre, onCancelar, onHecho }: { padre: NodoCuenta; onCancelar: () => void; onHecho: (resultado: ResultadoCuenta) => void }) {
  const t = useTranslate()
  const language = useLanguage()
  const codigoPadre = padre.cuenta.codigoCuenta
  const codigosHijas = padre.hijos.map((hija) => hija.cuenta.codigoCuenta)
  const ultimoNivel = padre.hijos.length === 0
  const largoHija = codigoPadre.length + 2
  const bloqueo = bloqueosCuenta(padre.cuenta, !ultimoNivel).nuevaSubcuenta
  const siguienteLibre = siguienteCodigoLibre(codigoPadre, codigosHijas, ultimoNivel)
  const crear = useCrearCuenta()
  const [errorGeneral, setErrorGeneral] = useState<ApiError | null>(null)
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<SubcuentaFormInput, unknown, SubcuentaFormData>({
    resolver: zodResolver(subcuentaFormSchema(codigoPadre, codigosHijas, ultimoNivel)),
    defaultValues: { codigoCuenta: siguienteLibre ?? codigoPadre, nombreCuenta: '', esImputable: true },
  })

  const guardar = (datos: SubcuentaFormData) => {
    if (bloqueo || !siguienteLibre) return
    setErrorGeneral(null)
    crear.mutate(
      { ...datos, idCuentaSuperior: padre.cuenta.idCuentaContable },
      {
        onSuccess: ({ pendiente }) => onHecho({ pendiente, accion: 'crear', codigo: datos.codigoCuenta }),
        onError: (error) => {
          const apiError = toApiError(error)
          const campos = erroresDeCampo(apiError, ['codigoCuenta', 'nombreCuenta'])
          for (const [campo, mensaje] of campos) setError(campo, { type: 'server', message: mensaje }, { shouldFocus: true })
          if (campos.size === 0 || apiError.traceId) {
            const mensaje = campos.size ? apiError.message : mensajeErrorPlanCuentas(apiError, 'mantenimiento', language)
            setErrorGeneral(new ApiError(mensaje, apiError.status, apiError.code, apiError.fields, apiError.traceId))
          }
        },
      },
    )
  }

  const ayudaCodigo = siguienteLibre
    ? `Son ${largoHija} dígitos: ${codigoPadre} más 2 (01 a 99). Siguiente libre: ${siguienteLibre}.`
    : undefined

  return (
    <form onSubmit={handleSubmit(guardar)} noValidate className="flex flex-col gap-5">
      {padre.cuenta.esImputable && (
        <Aviso>{t('La cuenta {codigo} dejará de recibir movimientos: los recibirán sus subcuentas.', { codigo: codigoPadre })}</Aviso>
      )}

      {bloqueo && <Aviso tono="error">{bloqueo}</Aviso>}
      {!bloqueo && siguienteLibre === null && (
        <Aviso tono="error">{t('La cuenta {codigo} no admite más subcuentas: ya no quedan códigos libres bajo ella.', { codigo: codigoPadre })}</Aviso>
      )}

      <CampoCuenta id="subcuenta-codigo" label={t("Código")} error={mensajeValidacionCuenta(errors.codigoCuenta, language)} ayuda={ayudaCodigo}>
        <Input
          id="subcuenta-codigo"
          inputMode="numeric" formatoNumerico="entero"
          autoComplete="off"
          maxLength={Math.max(largoHija, LARGO_CODIGO_SUBCUENTA)}
          className={`${inputCuentaClassName} font-mono`}
          {...a11yCampoCuenta('subcuenta-codigo', errors.codigoCuenta?.message, ayudaCodigo)}
          {...register('codigoCuenta')}
        />
      </CampoCuenta>

      <CampoCuenta id="subcuenta-nombre" label={t("Nombre")} error={mensajeValidacionCuenta(errors.nombreCuenta, language)}>
        <Input
          id="subcuenta-nombre"
          autoComplete="off"
          maxLength={LARGO_MAXIMO_NOMBRE}
          className={inputCuentaClassName}
          {...a11yCampoCuenta('subcuenta-nombre', errors.nombreCuenta?.message)}
          {...register('nombreCuenta')}
        />
      </CampoCuenta>

      <div className="flex items-start gap-3">
        <Controller
          control={control}
          name="esImputable"
          render={({ field }) => (
            <Checkbox
              id="subcuenta-imputable"
              checked={field.value}
              onCheckedChange={(valor) => field.onChange(valor === true)}
              aria-describedby="subcuenta-imputable-ayuda"
              className="mt-0.5"
            />
          )}
        />
        <div className="flex flex-col gap-1">
          <Label htmlFor="subcuenta-imputable" className="text-sm font-semibold text-heading">{t("Imputable")}
          </Label>
          <p id="subcuenta-imputable-ayuda" className="text-xs text-muted-foreground">{t("Recibe movimientos contables. Déjala sin marcar si solo agrupará otras subcuentas.")}
          </p>
        </div>
      </div>

      {errorGeneral && <ErrorApi error={errorGeneral} />}

      <DialogFooter className="-mx-6 -mb-6 px-6">
        <Button type="button" variant="outline" size="lg" onClick={onCancelar} className="rounded-lg px-4">
          {t("Cancelar")}</Button>
        <Button type="submit" size="lg" disabled={crear.isPending || Boolean(bloqueo) || siguienteLibre === null} className="rounded-lg px-4 font-semibold">
          {crear.isPending && <LoaderCircle className="animate-spin" />}{t("Crear subcuenta")}
        </Button>
      </DialogFooter>
    </form>
  )
}
