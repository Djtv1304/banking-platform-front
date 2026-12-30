import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle } from 'lucide-react'
import { Controller, useForm } from 'react-hook-form'

import type { OpcionesRegla, ReglaCalendario } from '@/features/organizacion/api/regla-calendario.contract'
import { CampoAgencia, inputClassName, selectClassName } from '@/features/organizacion/components/CampoAgencia'
import { useSolicitarReglaCalendario } from '@/features/organizacion/hooks/useReglaCalendario'
import {
  aReglaNueva,
  camposEditables,
  ETIQUETA_CAMPO,
  etiquetaValor,
  mensajeErrorRegla,
  reglaFormSchemaDesde,
  valoresInicialesRegla,
  type ReglaFormData,
  type ReglaFormInput,
} from '@/features/organizacion/lib/regla-calendario'
import { toApiError } from '@/shared/api'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui'

interface ReglaCalendarioDialogProps {
  abierto: boolean
  idSubProducto: number
  regla: ReglaCalendario
  opciones: OpcionesRegla
  onCerrar: () => void
  onEnviada: (idSolicitud: number) => void
}

export function ReglaCalendarioDialog({ abierto, onCerrar, ...formulario }: ReglaCalendarioDialogProps) {
  const t = useTranslate()
  return (
    <Dialog open={abierto} onOpenChange={(siguiente) => !siguiente && onCerrar()}>
      <DialogContent className="gap-5 p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">{t('Programar cambio de calendario')}</DialogTitle>
          <DialogDescription>{t('Otra persona debe aprobarlo. Los créditos ya otorgados conservan su plan.')}</DialogDescription>
        </DialogHeader>
        {abierto && <FormularioRegla {...formulario} onCancelar={onCerrar} />}
      </DialogContent>
    </Dialog>
  )
}

function FormularioRegla({
  idSubProducto,
  regla,
  opciones,
  onCancelar,
  onEnviada,
}: Omit<ReglaCalendarioDialogProps, 'abierto' | 'onCerrar'> & { onCancelar: () => void }) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const solicitar = useSolicitarReglaCalendario(idSubProducto)
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<ReglaFormInput, unknown, ReglaFormData>({
    resolver: zodResolver(reglaFormSchemaDesde(regla.fechaConsulta)),
    defaultValues: valoresInicialesRegla(regla),
  })
  const errorFecha = errors.vigenciaDesde?.message

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={handleSubmit((datos) => solicitar.mutate(aReglaNueva(datos), { onSuccess: (r) => onEnviada(r.idSolicitud) }))}
    >
      <CampoAgencia id="regla-desde" label={t('Vigente desde')} error={errorFecha && traducir(errorFecha)}>
        <Input
          id="regla-desde"
          type="date"
          min={regla.fechaConsulta}
          className={inputClassName}
          aria-invalid={Boolean(errorFecha)}
          aria-describedby={errorFecha ? 'regla-desde-error' : undefined}
          {...register('vigenciaDesde')}
        />
      </CampoAgencia>

      {camposEditables(opciones).map(({ campo, opciones: valores }) => (
        <CampoAgencia key={campo} id={`regla-${campo}`} label={t(ETIQUETA_CAMPO[campo])}>
          <Controller
            control={control}
            name={campo}
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id={`regla-${campo}`} ref={field.ref} onBlur={field.onBlur} className={selectClassName}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  {valores.map((valor) => (
                    <SelectItem key={valor} value={valor}>
                      {etiquetaValor(valor, t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </CampoAgencia>
      ))}

      {solicitar.isError && <Aviso tono="error" error={solicitar.error}>{mensajeErrorRegla(toApiError(solicitar.error), traducir)}</Aviso>}

      <DialogFooter className="-mx-6 -mb-6 px-6">
        <Button type="button" variant="outline" size="lg" onClick={onCancelar} className="rounded-lg px-4">
          {t('Cancelar')}
        </Button>
        <Button type="submit" size="lg" disabled={solicitar.isPending} className="rounded-lg px-4 font-semibold">
          {solicitar.isPending && <LoaderCircle className="animate-spin" />}
          {t('Enviar solicitud')}
        </Button>
      </DialogFooter>
    </form>
  )
}
