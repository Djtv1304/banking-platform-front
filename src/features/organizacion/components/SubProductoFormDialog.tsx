import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import type { AvisoProducto } from '@/features/organizacion/lib/producto-form'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle, Save } from 'lucide-react'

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
import { useRedes, useRegistrosCatalogo } from '@/features/catalogos'
import type { ProductoAdmin } from '@/features/organizacion/api/productos.contract'
import { CampoAgencia as Campo, inputClassName } from '@/features/organizacion/components/CampoAgencia'
import { useCrearSubProducto } from '@/features/organizacion/hooks/useProductosAdmin'
import { a11yCampo } from '@/features/organizacion/lib/agencias'
import {
  mensajeErrorProducto,
  esErrorProductoPropio,
  subProductoFormSchema,
  type SubProductoFormData,
  type SubProductoFormInput,
} from '@/features/organizacion/lib/producto-form'

interface SubProductoFormDialogProps {
  /** Producto al que se agrega; null = cerrado */
  producto: ProductoAdmin | null
  onCerrar: () => void
  onGuardado: (aviso: AvisoProducto) => void
}

/** Alta de un subproducto (solo ADMIN): la variante que el asesor ofrece al cliente */
export function SubProductoFormDialog({ producto, onCerrar, onGuardado }: SubProductoFormDialogProps) {
  const t = useTranslate()
  return (
    <Dialog open={producto !== null} onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent className="gap-5 p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">
            {producto ? t('Nuevo modelo comercial de {nombre}', { nombre: producto.nombreProducto }) : t('Nuevo modelo comercial')}
          </DialogTitle>
          <DialogDescription>
            {t('El modelo se crea en Borrador. Su oferta requiere que los registros esten Activos y el cliente cumpla su elegibilidad.')}
          </DialogDescription>
        </DialogHeader>
        {producto && <Formulario key={producto.idProducto} producto={producto} onCancelar={onCerrar} onGuardado={onGuardado} />}
      </DialogContent>
    </Dialog>
  )
}

function Formulario({
  producto,
  onCancelar,
  onGuardado,
}: {
  producto: ProductoAdmin
  onCancelar: () => void
  onGuardado: (aviso: AvisoProducto) => void
}) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const crear = useCrearSubProducto()
  const esTarjeta = producto.tipoProducto === 'Tarjeta'
  // Sin tipo de tarjeta propio (catálogo anterior), el código lleva el prefijo TDB/TCR
  const exigirPrefijo = esTarjeta && !producto.tipoTarjeta
  const redes = useRedes()
  const bines = useRegistrosCatalogo(esTarjeta ? 'bines' : null)
  const codigoRed = redes.data.find((r) => r.idRed === producto.idRed)?.codigoRed
  const binesDeLaRed = (bines.data ?? []).filter((b) => b.estado === 'A' && b.red === codigoRed)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<SubProductoFormInput, unknown, SubProductoFormData>({
    resolver: zodResolver(subProductoFormSchema(producto.tipoProducto, exigirPrefijo)),
    defaultValues: { codigoSubProducto: producto.codigoProducto === 'APO001' && !producto.subproductos.length ? 'APO001-STD' : '', nombreSubProducto: '' },
  })
  const error = crear.error ? toApiError(crear.error) : null
  const ayuda = exigirPrefijo
    ? t('Empieza por TDB (débito) o TCR (crédito). Ej.: TDB002-VS.')
    : t('De 3 a 15 letras, números o guiones. Ej.: CDA, TVDB, CRHP.')

  const guardar = (datos: SubProductoFormData) =>
    crear.mutate(
      { idProducto: producto.idProducto, body: datos },
      {
        onSuccess: (s) => onGuardado({ mensaje: 'Agregamos el modelo {codigo} a {producto}.', valores: { codigo: s.codigoSubProducto, producto: producto.codigoProducto } }),
        onError: (e) => {
          const apiError = toApiError(e)
          if (apiError.code === 'CODIGO_DUPLICADO' || apiError.code === 'CODIGO_TARJETA_INVALIDO') {
            setError('codigoSubProducto', { type: 'server', message: mensajeErrorProducto(apiError) })
          }
          if (apiError.code === 'BIN_NO_APLICA') setError('idBin', { type: 'server', message: mensajeErrorProducto(apiError) })
        },
      },
    )

  const general =
    error && !['CODIGO_DUPLICADO', 'CODIGO_TARJETA_INVALIDO', 'BIN_NO_APLICA'].includes(error.code) ? (esErrorProductoPropio(error) ? tKnown(mensajeErrorProducto(error)) : error.message) : null

  return (
    <form onSubmit={handleSubmit(guardar)} noValidate className="flex flex-col gap-5">
      <Campo id="sub-codigo" label={t('Código')} error={errors.codigoSubProducto?.message ? (errors.codigoSubProducto.type === 'server' && error && !esErrorProductoPropio(error) ? errors.codigoSubProducto.message : tKnown(errors.codigoSubProducto.message)) : undefined} ayuda={ayuda}>
        <Input
          id="sub-codigo"
          autoComplete="off"
          maxLength={15}
          className={`${inputClassName} uppercase`}
          {...a11yCampo('sub-codigo', errors.codigoSubProducto?.message, ayuda)}
          {...register('codigoSubProducto')}
        />
      </Campo>
      <Campo id="sub-nombre" label={t('Nombre')} error={errors.nombreSubProducto?.message ? (errors.nombreSubProducto.type === 'server' && error && !esErrorProductoPropio(error) ? errors.nombreSubProducto.message : tKnown(errors.nombreSubProducto.message)) : undefined}>
        <Input
          id="sub-nombre"
          autoComplete="off"
          maxLength={100}
          className={inputClassName}
          {...a11yCampo('sub-nombre', errors.nombreSubProducto?.message)}
          {...register('nombreSubProducto')}
        />
      </Campo>
      {esTarjeta && (
        <Campo id="sub-bin" label={t('BIN ({red})', { red: producto.nombreRed ?? t('red del producto') })} error={errors.idBin?.message ? (errors.idBin.type === 'server' && error && !esErrorProductoPropio(error) ? errors.idBin.message : tKnown(errors.idBin.message)) : undefined} ayuda={t('Créalo con el botón BIN de la pestaña Tarjetas si aún no existe.')}>
          <select
            id="sub-bin"
            className={inputClassName}
            {...register('idBin', { setValueAs: (v: string) => (v === '' ? undefined : Number(v)) })}
            aria-invalid={!!errors.idBin}
          >
            <option value="">{bines.isPending ? t('Cargando…') : t('Elige el BIN')}</option>
            {binesDeLaRed.map((b) => (
              <option key={b.id} value={b.id}>
                {String(b.codigo)}
              </option>
            ))}
          </select>
        </Campo>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {(['edadMinima', 'edadMaxima', 'maximoPorCliente'] as const).map((campo) => (
          <Campo key={campo} id={`sub-${campo}`} label={tKnown({ edadMinima: 'Edad mínima', edadMaxima: 'Edad máxima', maximoPorCliente: 'Máximo por cliente' }[campo])} error={errors[campo]?.message ? tKnown(errors[campo].message) : undefined}>
            <Input id={`sub-${campo}`} type="number" min={campo.startsWith('edad') ? 0 : 1} max={campo.startsWith('edad') ? 120 : undefined} step={1} {...register(campo, { setValueAs: (v: string) => v === '' ? undefined : Number(v) })} aria-invalid={!!errors[campo]} aria-describedby={errors[campo] ? `sub-${campo}-error` : undefined} />
          </Campo>
        ))}
        <Campo id="sub-tipo-cliente" label={t('Tipo de cliente')}>
          <select id="sub-tipo-cliente" className={inputClassName} {...register('tipoClientePermitido')}>
            <option value="Ambos">{t('Ambos')}</option><option value="Natural">{t('Natural')}</option><option value="Juridico">{t('Jurídico')}</option>
          </select>
        </Campo>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" {...register('requiereTutor')} />{t('Requiere tutor')}</label>
      </div>
      {general ? <Aviso tono="error" error={error}>{general}</Aviso> : <CodigoSoporte error={error} />}
      <DialogFooter className="-mx-6 -mb-6 px-6">
        <Button type="button" variant="outline" size="lg" onClick={onCancelar} className="rounded-lg px-4">
          {t('Cancelar')}
        </Button>
        <Button type="submit" size="lg" disabled={crear.isPending} className="rounded-lg px-4 font-semibold">
          {crear.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
          {t('Agregar modelo')}
        </Button>
      </DialogFooter>
    </form>
  )
}
