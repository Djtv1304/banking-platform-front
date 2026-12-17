import { useState, type FormEvent } from 'react'
import { LoaderCircle, Save } from 'lucide-react'

import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { descriptorCatalogo, valorCatalogo } from '@/features/catalogos/lib/descriptor'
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
import type {
  CampoCatalogo,
  CatalogoAdministrable,
  RegistroCatalogo,
  ValorCampo,
} from '@/features/catalogos/api/catalogos.contract'
import type { ConfirmacionCatalogo } from '@/features/catalogos/components/TablaCatalogo'
import { ConfirmacionDialog } from '@/features/catalogos/components/ConfirmacionDialog'
import { Campo, inputClassName } from '@/features/catalogos/components/CampoCatalogo'
import { useActualizarRegistroCatalogo, useCrearRegistroCatalogo } from '@/features/catalogos/hooks/useCatalogos'
import { mensajeErrorCatalogoLocalizado } from '@/features/catalogos/lib/mensajes'
import { altaRegistro, aTexto, cambiosRegistro, mostrar, presentarErrorRegistro } from '@/features/catalogos/lib/registro-form'

interface EditarRegistroDialogProps {
  catalogo: CatalogoAdministrable
  /** Fila a editar; null = cerrado */
  registro: RegistroCatalogo | null
  /** alta: registro nuevo con `camposAlta` */
  modo?: 'edicion' | 'alta'
  /** Alta: campos que ya vienen en `registro` (p. ej. el producto de la pestaña) y no se preguntan */
  fijos?: readonly string[]
  onCerrar: () => void
  onGuardado: (mensaje: ConfirmacionCatalogo) => void
}

/** Alta o edición de una fila (solo ADMIN). Los campos de solo lectura se muestran sin control */
export function EditarRegistroDialog({ catalogo, registro, modo = 'edicion', fijos = [], onCerrar, onGuardado }: EditarRegistroDialogProps) {
  const t = useTranslate()
  const language = useLanguage()
  const alta = modo === 'alta'
  return (
    <Dialog open={registro !== null} onOpenChange={(a) => !a && onCerrar()}>
      <DialogContent showLanguageMenu className="max-h-[90vh] gap-5 overflow-y-auto p-6 sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">
            {t(alta ? 'Nuevo' : 'Editar')} · {descriptorCatalogo(language, catalogo.clave, 'nombre', catalogo.nombre)}
          </DialogTitle>
          <DialogDescription>
            {alta ? t('Los códigos se guardan en mayúsculas; un código repetido se rechaza.') : t('Los datos sin casilla de edición no cambian desde aquí.')}
          </DialogDescription>
        </DialogHeader>
        {registro && (
          <Formulario
            key={`${catalogo.clave}-${registro.id || 'nuevo'}`}
            catalogo={catalogo}
            registro={registro}
            alta={alta}
            fijos={fijos}
            onCancelar={onCerrar}
            onGuardado={onGuardado}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function Formulario({
  catalogo,
  registro,
  alta,
  fijos,
  onCancelar,
  onGuardado,
}: {
  catalogo: CatalogoAdministrable
  registro: RegistroCatalogo
  alta: boolean
  fijos: readonly string[]
  onCancelar: () => void
  onGuardado: (mensaje: ConfirmacionCatalogo) => void
}) {
  const t = useTranslate()
  const language = useLanguage()
  const tKnown = useTranslateKnown()
  const campos: readonly CampoCatalogo[] = alta ? (catalogo.camposAlta ?? []) : catalogo.campos
  const actualizar = useActualizarRegistroCatalogo()
  const crear = useCrearRegistroCatalogo()
  const mutacion = alta ? crear : actualizar
  const [entradas, setEntradas] = useState<Record<string, string | boolean>>(() =>
    Object.fromEntries(campos.filter((c) => c.editable).map((c) => [c.nombre, aTexto(c, registro[c.nombre])])),
  )
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [sinCambios, setSinCambios] = useState(false)
  // Alta en un catálogo sensible: el cuerpo espera el código de confirmación
  const [pendiente, setPendiente] = useState<Record<string, ValorCampo> | null>(null)
  const terminado = (accion: 'alta' | 'edicion') => (cambio: { idSolicitud: number | null }) => onGuardado(cambio.idSolicitud === null ? { tipo: 'registro', accion, clave: catalogo.clave, nombre: catalogo.nombre } : { tipo: 'solicitud', id: cambio.idSolicitud })

  const guardar = (evento: FormEvent) => {
    evento.preventDefault()
    const resultado = alta ? altaRegistro(campos, entradas) : cambiosRegistro(campos, registro, entradas)
    if ('errores' in resultado) {
      setErrores(resultado.errores)
      return
    }
    setErrores({})
    if (alta) {
      if (catalogo.requiereConfirmacion) {
        setPendiente(resultado.body)
        return
      }
      crear.mutate({ clave: catalogo.clave, body: resultado.body }, { onSuccess: terminado('alta') })
      return
    }
    if (Object.keys(resultado.body).length === 0) {
      setSinCambios(true)
      return
    }
    actualizar.mutate(
      { clave: catalogo.clave, id: registro.id, body: resultado.body },
      { onSuccess: terminado('edicion') },
    )
  }

  const cambiar = (nombreCampo: string, valor: string | boolean) => {
    setSinCambios(false)
    setEntradas((actual) => ({ ...actual, [nombreCampo]: valor }))
  }

  return (
    <form onSubmit={guardar} noValidate className="flex flex-col gap-5">
      {campos.map((campo) => {
        const id = `reg-${campo.nombre}`
        if (!campo.editable || (alta && fijos.includes(campo.nombre))) {
          return (
            <div key={campo.nombre} className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-heading">{descriptorCatalogo(language, catalogo.clave, 'campos', campo.etiqueta, campo.nombre)}</span>
              <span className="text-sm text-muted-foreground">{valorCatalogo(language, catalogo.clave, campo.nombre, mostrar(campo, registro[campo.nombre], language))}</span>
            </div>
          )
        }
        if (campo.tipo === 'booleano') {
          return (
            <div key={campo.nombre} className="flex items-center gap-3">
              <Checkbox id={id} checked={entradas[campo.nombre] === true} onCheckedChange={(v) => cambiar(campo.nombre, v === true)} />
              <Label htmlFor={id} className="text-sm text-heading">
                {descriptorCatalogo(language, catalogo.clave, 'campos', campo.etiqueta, campo.nombre)}
              </Label>
            </div>
          )
        }
        const errorOriginal = errores[campo.nombre]
        const error = errorOriginal ? presentarErrorRegistro(errorOriginal, language) : undefined
        const a11y = { 'aria-invalid': !!error, 'aria-describedby': error ? `${id}-error` : undefined }
        if (campo.tipo === 'opcion') {
          return (
            <Campo key={campo.nombre} id={id} label={descriptorCatalogo(language, catalogo.clave, 'campos', campo.etiqueta, campo.nombre)} error={error}>
              <select
                id={id}
                className={`${inputClassName} w-full border`}
                value={String(entradas[campo.nombre] ?? '')}
                onChange={(e) => cambiar(campo.nombre, e.target.value)}
                {...a11y}
              >
                <option value="">{t('Elige…')}</option>
                {(campo.opciones ?? []).map((o) => (
                  <option key={o} value={o}>
                    {valorCatalogo(language, catalogo.clave, campo.nombre, o)}
                  </option>
                ))}
              </select>
            </Campo>
          )
        }
        const ayuda = campo.tipo === 'porcentaje' ? t('En porcentaje: 16 = 16 %.') : campo.nulo ? t('Vacío: sin valor.') : undefined
        return (
          <Campo key={campo.nombre} id={id} label={descriptorCatalogo(language, catalogo.clave, 'campos', campo.etiqueta, campo.nombre)} error={error} ayuda={ayuda}>
            <Input
              id={id}
              type={campo.tipo === 'fecha' ? 'date' : 'text'}
              inputMode={campo.tipo === 'texto' || campo.tipo === 'fecha' ? undefined : 'decimal'}
              maxLength={campo.tipo === 'texto' ? (campo.maximo ?? undefined) : 20}
              autoComplete="off"
              className={inputClassName}
              value={String(entradas[campo.nombre] ?? '')}
              onChange={(e) => cambiar(campo.nombre, e.target.value)}
              {...a11y}
            />
          </Campo>
        )
      })}
      {sinCambios && <Aviso>{t('No cambiaste ningún dato.')}</Aviso>}
      {mutacion.error && <Aviso tono="error">{mensajeErrorCatalogoLocalizado(toApiError(mutacion.error), tKnown)}</Aviso>}
      <ConfirmacionDialog
        clave={catalogo.clave}
        abierto={pendiente !== null}
        accion={t('Crear en {nombre}', { nombre: descriptorCatalogo(language, catalogo.clave, 'nombre', catalogo.nombre).toLowerCase() })}
        onCancelar={() => setPendiente(null)}
        onConfirmado={(confirmacion) => {
          const body = pendiente
          setPendiente(null)
          if (body) {
            crear.mutate(
              { clave: catalogo.clave, body, confirmacion },
              { onSuccess: terminado('alta') },
            )
          }
        }}
      />
      <DialogFooter className="-mx-6 -mb-6 px-6">
        <Button type="button" variant="outline" size="lg" onClick={onCancelar} className="rounded-lg px-4">
          {t('Cancelar')}
        </Button>
        <Button type="submit" size="lg" disabled={mutacion.isPending} className="rounded-lg px-4 font-semibold">
          {mutacion.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
          {t(alta ? 'Crear' : 'Guardar')}
        </Button>
      </DialogFooter>
    </form>
  )
}
