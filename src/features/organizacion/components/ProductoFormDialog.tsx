import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import type { AvisoProducto } from '@/features/organizacion/lib/producto-form'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle, Save } from 'lucide-react'

import { translateBaseProductGroupValue } from '@/shared/i18n/base-values'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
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
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui'
import { etiquetaTipoCuenta } from '@/features/cuenta/lib/formato'
import { useRedes } from '@/features/catalogos'
import {
  CODIGO_TIPO_CERTIFICADO,
  type GrupoProducto,
  type ProductoAdmin,
  type TipoProductoAdmin,
} from '@/features/organizacion/api/productos.contract'
import { CampoAgencia as Campo, inputClassName, selectClassName } from '@/features/organizacion/components/CampoAgencia'
import { useActualizarProducto, useCrearProducto, useSegmentosCredito, useTiposProducto } from '@/features/organizacion/hooks/useProductosAdmin'
import { a11yCampo } from '@/features/organizacion/lib/agencias'
import {
  campoDelError,
  esErrorProductoPropio,
  segmentosAgrupados,
  mensajeErrorProducto,
  payloadCrear,
  payloadEdicion,
  productoFormSchema,
  valoresEdicion,
  VALORES_NUEVO,
  type CampoProducto,
  type ProductoFormData,
  type ProductoFormInput,
} from '@/features/organizacion/lib/producto-form'

/** crear: un subproducto nuevo del grupo de la pestaña (Ahorros en Cuentas, Hipotecarios en Créditos…) */
export type ModoProducto = { tipo: 'crear'; grupo: GrupoProducto } | { tipo: 'editar'; producto: ProductoAdmin }

interface ProductoFormDialogProps {
  /** null = cerrado */
  modo: ModoProducto | null
  onCerrar: () => void
  onGuardado: (aviso: AvisoProducto) => void
}

const ETIQUETAS_SEGMENTO_EN: Readonly<Record<string, string>> = { PRODUCTIVO: 'Productive', CONSUMO: 'Consumer', EDUCATIVO: 'Education', VIVIENDA: 'Housing', MICROCREDITO: 'Microcredit' }

const AYUDA_NATURALEZA: Record<TipoProductoAdmin, string> = {
  Cuenta: 'Ahorros, Corriente… Sus modelos comerciales definen condiciones, cupos y numeración.',
  Tarjeta: 'Débito o Crédito, de una red. Sus modelos comerciales usan un BIN de esa red.',
  Credito: 'Hipotecarios, Consumo, Productivo… Es también el tipo de crédito: el segmento SEPS fija sus cuentas contables.',
  Inversion: 'Plazo fijo… Sus modelos comerciales definen montos, tasas por plazo y numeración.',
}

/** Alta y edición de un subproducto (solo ADMIN). El grupo y el tipo no cambian después de crearlo */
export function ProductoFormDialog({ modo, onCerrar, onGuardado }: ProductoFormDialogProps) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const language = useLanguage()
  const naturaleza = modo?.tipo === 'crear' ? modo.grupo.naturaleza : modo?.producto.tipoProducto
  return (
    <Dialog open={modo !== null} onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent className="gap-5 p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">
            {modo?.tipo === 'editar'
              ? t('Editar {codigo}', { codigo: modo.producto.codigoProducto })
              : modo ? t('Nuevo subproducto de {nombre}', { nombre: translateBaseProductGroupValue(language, modo.grupo.codigo, 'nombre', modo.grupo.nombre) }) : t('Nuevo subproducto')}
          </DialogTitle>
          <DialogDescription>
            {modo?.tipo === 'editar'
              ? t('Los datos se editan solo mientras está en Borrador y sin uso.')
              : naturaleza
                ? tKnown(AYUDA_NATURALEZA[naturaleza])
                : ''}
          </DialogDescription>
        </DialogHeader>
        {modo && naturaleza && (
          <FormularioProducto
            key={modo.tipo === 'editar' ? modo.producto.idProducto : `nuevo-${modo.grupo.idGrupoProducto}`}
            modo={modo}
            naturaleza={naturaleza}
            onCancelar={onCerrar}
            onGuardado={onGuardado}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

interface FormularioProductoProps {
  modo: ModoProducto
  naturaleza: TipoProductoAdmin
  onCancelar: () => void
  onGuardado: (aviso: AvisoProducto) => void
}

function FormularioProducto({ modo, naturaleza, onCancelar, onGuardado }: FormularioProductoProps) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const language = useLanguage()
  const editando = modo.tipo === 'editar'
  const enBorrador = !editando || modo.producto.estadoCatalogo === 'Borrador'
  const aportaciones = !editando && modo.grupo.codigo === 'APO'
  const [inicial] = useState(() => (modo.tipo === 'editar' ? valoresEdicion(modo.producto) : aportaciones ? { ...VALORES_NUEVO, codigoProducto: 'APO001' } : VALORES_NUEVO))
  const [sinCambios, setSinCambios] = useState(false)
  const redes = useRedes()
  const segmentos = useSegmentosCredito(naturaleza === 'Credito')
  const tipos = useTiposProducto(naturaleza === 'Cuenta' && !editando ? modo.grupo.idGrupoProducto : undefined)
  const idTipoCertificado = aportaciones
    ? tipos.data?.find(t => t.codigo === CODIGO_TIPO_CERTIFICADO && t.tipoProducto === 'Cuenta')?.idTipoProducto
    : undefined
  const opcionesCuenta = editando ? [inicial.tipoCuenta].filter(Boolean) : aportaciones
    ? (idTipoCertificado === undefined ? [] : [CODIGO_TIPO_CERTIFICADO])
    : ['Ahorro', 'Corriente'].filter(valor => tipos.data?.some(t =>
      t.tipoProducto === 'Cuenta' && t.codigo !== CODIGO_TIPO_CERTIFICADO && t.tipoCuenta === valor))
  const crear = useCrearProducto()
  const actualizar = useActualizarProducto()
  const mutacion = editando ? actualizar : crear

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ProductoFormInput, unknown, ProductoFormData>({
    resolver: zodResolver(productoFormSchema(naturaleza)),
    defaultValues: inicial,
  })

  const errorApi = mutacion.error ? toApiError(mutacion.error) : null
  const errorGeneral = errorApi && !campoDelError(errorApi) ? mensajeErrorProducto(errorApi) : null
  const alFallar = (error: unknown) => {
    const apiError = toApiError(error)
    const campo = campoDelError(apiError)
    if (campo) setError(campo, { type: 'server', message: mensajeErrorProducto(apiError) })
  }

  const avisoCampo = (campo: CampoProducto) => {
    const fallo = errors[campo]
    if (!fallo?.message) return undefined
    return fallo.type === 'server' && errorApi && !esErrorProductoPropio(errorApi) ? fallo.message : tKnown(fallo.message)
  }

  const guardar = (datos: ProductoFormData) => {
    setSinCambios(false)
    if (modo.tipo === 'crear') {
      if (naturaleza === 'Cuenta' && !opcionesCuenta.includes(datos.tipoCuenta)) {
        setError('tipoCuenta', { message: 'El tipo de cuenta no está disponible en el catálogo.' })
        return
      }
      crear.mutate(payloadCrear(datos, modo.grupo, idTipoCertificado), {
        onSuccess: (p) => onGuardado({ mensaje: 'Creamos {nombre} en Borrador. Ahora agrega sus modelos comerciales.', valores: { nombre: p.nombreProducto } }),
        onError: alFallar,
      })
      return
    }
    const body = payloadEdicion(inicial, datos, naturaleza)
    if (Object.keys(body).length === 0) {
      setSinCambios(true)
      return
    }
    actualizar.mutate(
      { idProducto: modo.producto.idProducto, body },
      { onSuccess: (p) => onGuardado({ mensaje: 'Guardamos los cambios de {codigo}.', valores: { codigo: p.codigoProducto } }), onError: alFallar },
    )
  }

  const AYUDA_CODIGO = t('De 3 a 10 letras, números o guiones (CTA-AHO). Se edita solo en Borrador.')
  const AYUDA_DESCRIPCION = t('Opcional. Qué es y para quién, en una línea.')

  const lista = (
    id: string,
    nombre: CampoProducto,
    label: string,
    opciones: readonly { valor: string; texto: string }[],
    { deshabilitado = false, placeholder = t('Elige') } = {},
  ) => (
    <Campo id={id} label={label} error={avisoCampo(nombre)}>
      <Controller
        control={control}
        name={nombre}
        render={({ field }) => (
          <Select value={String(field.value ?? '')} onValueChange={field.onChange} disabled={deshabilitado}>
            <SelectTrigger id={id} onBlur={field.onBlur} className={selectClassName} {...a11yCampo(id, errors[nombre]?.message)}>
              <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent>
              {opciones.map((o) => (
                <SelectItem key={o.valor} value={o.valor}>
                  {o.texto}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />
    </Campo>
  )

  return (
    <form onSubmit={handleSubmit(guardar)} noValidate className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="producto-codigo" label={t('Código')} error={avisoCampo('codigoProducto')} ayuda={AYUDA_CODIGO}>
          <Input
            id="producto-codigo"
            autoComplete="off"
            maxLength={10}
            disabled={!enBorrador}
            className={`${inputClassName} uppercase`}
            {...a11yCampo('producto-codigo', errors.codigoProducto?.message, AYUDA_CODIGO)}
            {...register('codigoProducto')}
          />
        </Campo>
        <Campo id="producto-nombre" label={t('Nombre')} error={avisoCampo('nombreProducto')}>
          <Input
            id="producto-nombre"
            autoComplete="off"
            maxLength={100}
            className={inputClassName}
            {...a11yCampo('producto-nombre', errors.nombreProducto?.message)}
            {...register('nombreProducto')}
          />
        </Campo>
        <div className="sm:col-span-2">
          <Campo id="producto-descripcion" label={t('Descripción')} error={avisoCampo('descripcion')} ayuda={AYUDA_DESCRIPCION}>
            <Input
              id="producto-descripcion"
              autoComplete="off"
              maxLength={250}
              className={inputClassName}
              {...a11yCampo('producto-descripcion', errors.descripcion?.message, AYUDA_DESCRIPCION)}
              {...register('descripcion')}
            />
          </Campo>
        </div>

        {naturaleza === 'Cuenta' && (
          <>
            {lista(
              'producto-tipo-cuenta',
              'tipoCuenta',
              t('Tipo de cuenta'),
              opcionesCuenta.map(valor => ({ valor, texto: tKnown(valor === CODIGO_TIPO_CERTIFICADO ? etiquetaTipoCuenta(valor) : valor) })),
              { deshabilitado: editando },
            )}
            {!editando && tipos.isError && <p role="alert">{esErrorProductoPropio(toApiError(tipos.error)) ? tKnown(mensajeErrorProducto(toApiError(tipos.error))) : toApiError(tipos.error).message}<CodigoSoporte error={tipos.error} /></p>}
            {!editando && tipos.isSuccess && !opcionesCuenta.length && <p role="alert">{t('No hay tipos disponibles para este grupo.')}</p>}
            <Campo id="producto-monto" label={t('Monto mínimo de apertura (USD)')} error={avisoCampo('montoAperturaMinimo')} ayuda={t('Vacío = 0. Cada modelo fija el suyo.')}>
              <Input
                id="producto-monto"
                inputMode="decimal"
                autoComplete="off"
                className={inputClassName}
                {...a11yCampo('producto-monto', errors.montoAperturaMinimo?.message, 'Vacío = 0. Cada modelo fija el suyo.')}
                {...register('montoAperturaMinimo')}
              />
            </Campo>
          </>
        )}

        {naturaleza === 'Credito' && (
          <div className="sm:col-span-2">
            <Campo id="producto-segmento" label={t('Segmento de crédito (SEPS)')} error={avisoCampo('segmentoCredito')}>
              <Controller
                control={control}
                name="segmentoCredito"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange} disabled={!enBorrador || segmentos.isPending}>
                    <SelectTrigger
                      id="producto-segmento"
                      onBlur={field.onBlur}
                      className={selectClassName}
                      {...a11yCampo('producto-segmento', errors.segmentoCredito?.message)}
                    >
                      <SelectValue placeholder={segmentos.isPending ? t('Cargando…') : t('Elige el segmento')} />
                    </SelectTrigger>
                    <SelectContent>
                      {segmentosAgrupados(segmentos.data ?? []).map((g) => (
                        <SelectGroup key={g.grupo}>
                          <SelectLabel>{language === 'en' ? ETIQUETAS_SEGMENTO_EN[g.grupo] ?? g.etiqueta : g.etiqueta}</SelectLabel>
                          {g.segmentos.map((s) => (
                            <SelectItem key={s.codigo} value={s.codigo}>
                              {s.codigo} – {s.nombre}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Campo>
          </div>
        )}

        {naturaleza === 'Tarjeta' && (
          <>
            {lista(
              'producto-red',
              'idRed',
              t('Red'),
              redes.data.map((r) => ({ valor: String(r.idRed), texto: r.nombre })),
              { deshabilitado: editando, placeholder: redes.isPending ? t('Cargando…') : t('Elige la red') },
            )}
            {lista(
              'producto-tipo-tarjeta',
              'tipoTarjeta',
              t('Tipo de tarjeta'),
              [
                { valor: 'Debito', texto: t('Débito') },
                { valor: 'Credito', texto: language === 'en' ? 'Credit' : 'Crédito' },
              ],
              { deshabilitado: editando },
            )}
          </>
        )}

        <div className="flex items-center gap-3 sm:col-span-2">
          <Controller
            control={control}
            name="permiteOperacionesPresenciales"
            render={({ field }) => (
              <Checkbox id="producto-presencial" checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} />
            )}
          />
          <Label htmlFor="producto-presencial" className="text-sm text-heading">
            {t('Permite operaciones en ventanilla')}
          </Label>
        </div>
      </div>

      {sinCambios && <Aviso>{t('No cambiaste ningún dato: no hay nada que guardar.')}</Aviso>}
      {errorGeneral ? <Aviso tono="error" error={errorApi}>{errorApi && esErrorProductoPropio(errorApi) ? tKnown(errorGeneral) : errorGeneral}</Aviso> : <CodigoSoporte error={errorApi} />}

      <DialogFooter className="-mx-6 -mb-6 px-6">
        <Button type="button" variant="outline" size="lg" onClick={onCancelar} className="rounded-lg px-4">
          {t('Cancelar')}
        </Button>
        <Button type="submit" size="lg" disabled={mutacion.isPending} className="rounded-lg px-4 font-semibold">
          {mutacion.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
          {editando ? t('Guardar cambios') : t('Crear en Borrador')}
        </Button>
      </DialogFooter>
    </form>
  )
}
