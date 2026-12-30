import type { AvisoProducto } from '@/features/organizacion/lib/producto-form'
import { useTranslate } from '@/shared/i18n/use-translate'
import { useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState, type FormEvent, type ReactNode } from 'react'
import { LoaderCircle, Save } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { Aviso, Button, Input } from '@/shared/ui'
import type { SubProductoAdmin } from '@/features/organizacion/api/productos.contract'
import { CampoAgencia as Campo, inputClassName } from '@/features/organizacion/components/CampoAgencia'
import {
  useActualizarSubProducto,
} from '@/features/organizacion/hooks/useProductosAdmin'
import { mensajeErrorProducto } from '@/features/organizacion/lib/producto-form'

interface SeccionProps {
  subproducto: SubProductoAdmin
  soloLectura: boolean
  onGuardado: (aviso: AvisoProducto) => void
}

function Seccion({ titulo, descripcion, children }: { titulo: string; descripcion: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border p-4">
      <div>
        <h3 className="text-base font-semibold text-heading">{titulo}</h3>
        <p className="text-sm text-muted-foreground">{descripcion}</p>
      </div>
      {children}
    </section>
  )
}

function Guardar({ ocupado }: { ocupado: boolean }) {
  const t = useTranslate()
  return (
    <div className="flex justify-end">
      <Button type="submit" disabled={ocupado} className="rounded-lg px-4 font-semibold">
        {ocupado ? <LoaderCircle className="animate-spin" /> : <Save />}
        {t("Guardar sección")}
      </Button>
    </div>
  )
}

export function SeccionElegibilidad({ subproducto, soloLectura, onGuardado }: SeccionProps) {
  const t = useTranslate()
  const tConocido = useTranslateKnown()
  const actualizar = useActualizarSubProducto()
  const texto = (v: number | null | undefined) => (v == null ? '' : String(v))
  const [minima, setMinima] = useState(() => texto(subproducto.edadMinima))
  const [maxima, setMaxima] = useState(() => texto(subproducto.edadMaxima))
  const [codigo, setCodigo] = useState(subproducto.codigoSubProducto)
  const [nombre, setNombre] = useState(subproducto.nombreSubProducto)
  const [tipoCliente, setTipoCliente] = useState(subproducto.tipoClientePermitido ?? 'Ambos')
  const [tutor, setTutor] = useState(subproducto.requiereTutor ?? false)
  const [maximo, setMaximo] = useState(() => texto(subproducto.maximoPorCliente))
  const [error, setError] = useState<string | null>(null)

  const leer = (v: string) => (v.trim() === '' ? null : /^\d{1,3}$/.test(v.trim()) && Number(v) <= 120 ? Number(v) : undefined)

  const enviar = (evento: FormEvent) => {
    evento.preventDefault()
    const edadMinima = leer(minima)
    const edadMaxima = leer(maxima)
    if (edadMinima === undefined || edadMaxima === undefined) return setError('Usa años enteros entre 0 y 120.')
    if (edadMinima !== null && edadMaxima !== null && edadMaxima < edadMinima) {
      return setError('La edad máxima no puede ser menor que la mínima.')
    }
    if (maximo !== '' && (!/^\d+$/.test(maximo) || Number(maximo) < 1 || Number(maximo) > 32767)) return setError('El máximo por cliente es un entero positivo.')
    const codigoNuevo = codigo.trim().toUpperCase()
    if (!/^[A-Z0-9-]{3,15}$/.test(codigoNuevo)) return setError('El código usa de 3 a 15 letras, números o guiones.')
    setError(null)
    actualizar.mutate(
      { idSubProducto: subproducto.idSubProducto, body: { ...(codigoNuevo !== subproducto.codigoSubProducto ? { codigoSubProducto: codigoNuevo } : {}), nombreSubProducto: nombre.trim(), edadMinima, edadMaxima, tipoClientePermitido: tipoCliente, requiereTutor: tutor, maximoPorCliente: maximo ? Number(maximo) : null } },
      { onSuccess: () => onGuardado({ mensaje: 'Guardamos los datos de {codigo}.', valores: { codigo: codigoNuevo } }) },
    )
  }

  const campo = (id: string, etiqueta: string, valor: string, cambiar: (v: string) => void, ayuda: string) => (
    <Campo id={id} label={etiqueta} ayuda={ayuda}>
      <Input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        maxLength={3}
        disabled={soloLectura}
        className={inputClassName}
        value={valor}
        onChange={(e) => cambiar(e.target.value)}
      />
    </Campo>
  )

  return (
    <Seccion
      titulo={t("Datos y elegibilidad")}
      descripcion="Edad del cliente para ofrecerle este subproducto. Vacío = sin límite. Rige la edad mínima más alta entre esta, la de la red (tarjetas) y la política de crédito EDAD_MINIMA (créditos); la ficha muestra la que rige."
    >
      <form onSubmit={enviar} noValidate className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo id="eleg-codigo" label={t('Código')}><Input id="eleg-codigo" value={codigo} maxLength={15} className="uppercase" onChange={(e) => setCodigo(e.target.value)} disabled={soloLectura} /></Campo>
          <Campo id="eleg-nombre" label={t('Nombre')}><Input id="eleg-nombre" value={nombre} minLength={3} maxLength={100} onChange={(e) => setNombre(e.target.value)} disabled={soloLectura} /></Campo>
          <Campo id="eleg-tipo" label={t('Tipo de cliente')}><select id="eleg-tipo" className={inputClassName} value={tipoCliente} onChange={(e) => setTipoCliente(e.target.value as typeof tipoCliente)} disabled={soloLectura}><option value="Ambos">{t("Ambos")}</option><option value="Natural">{t("Natural")}</option><option value="Juridico">{t("Jurídico")}</option></select></Campo>
          <Campo id="eleg-maximo" label={t('Máximo por cliente')}><Input id="eleg-maximo" type="number" min={1} max={32767} step={1} value={maximo} onChange={(e) => setMaximo(e.target.value)} disabled={soloLectura} /></Campo>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={tutor} onChange={(e) => setTutor(e.target.checked)} disabled={soloLectura} />{t("Requiere tutor")}</label>
          {campo('eleg-min', t('Edad mínima (años)'), minima, setMinima, t('Ej.: 18.'))}
          {campo('eleg-max', t('Edad máxima (años)'), maxima, setMaxima, t('Menores: 17.'))}
        </div>
        {error && <Aviso tono="error">{tConocido(error)}</Aviso>}
        {actualizar.error && <Aviso tono="error" error={actualizar.error}>{mensajeErrorProducto(toApiError(actualizar.error), tConocido)}</Aviso>}
        {!soloLectura && <Guardar ocupado={actualizar.isPending} />}
      </form>
    </Seccion>
  )
}
