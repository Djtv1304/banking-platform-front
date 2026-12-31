import { useTranslate } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { SelectorPersona, type PersonaRelacionada } from '@/features/clientes/components/FirmantesCliente'
import { useTiposIdentidad } from '@/features/clientes/api/documentos-identidad'
import { claveBienesGarantes, claveGarantes, rutaGarantes as ruta, useBienesGarante, useGarantes, type Garante } from '@/features/credito/garantes.api'
import { CamposAdicionales } from '@/features/parametros/components/CamposAdicionales'
import { apiClient } from '@/shared/api'
import { MENSAJE_CORREO, MENSAJE_NOMBRE, esCorreo, esNombre } from '@/shared/lib/validaciones'
import { Button, Input } from '@/shared/ui'

export function OpcionesGarantes({ garantes }: { garantes: Garante[] }) {
  const t = useTranslate()
  return <>
    <option value="">{t("Selecciona un garante")}</option>
    {garantes.map(g => <option key={g.idGarante} value={g.idGarante}>
      {g.nombres} {g.apellidos} · #{g.idGarante}
    </option>)}
  </>
}

export function GestionGarantes({ idCliente }: { idCliente: number }) {
  const t = useTranslate()
  const exigir = (campo: HTMLInputElement, cumple: (valor: string) => boolean, mensaje: typeof MENSAJE_NOMBRE | typeof MENSAJE_CORREO) => {
    const valor = campo.value.trim()
    campo.setCustomValidity(!valor || cumple(valor) ? '' : t(mensaje))
  }
  const cache = useQueryClient()
  const tipos = useTiposIdentidad()
  const lista = useGarantes()
  const [externo, setExterno] = useState(false)
  const [persona, setPersona] = useState<PersonaRelacionada | null>(null)
  const [tipo, setTipo] = useState('Otro')
  const [garante, setGarante] = useState('')
  const [idBien, seleccionarBien] = useState('')
  const bienes = useBienesGarante(garante)
  const alta = useMutation({
    mutationFn: async (formulario: FormData) => apiClient.post(ruta, externo ? {
      esExterno: true, tipoDocumento: formulario.get('tipoDocumento'),
      identificacion: formulario.get('identificacion'), nombres: formulario.get('nombres'),
      apellidos: formulario.get('apellidos') || null, fechaNacimiento: formulario.get('fechaNacimiento'),
      telefonoCelular: formulario.get('telefonoCelular'), email: String(formulario.get('email') ?? '').trim() || null,
      codigoPaisEmision: formulario.get('codigoPaisEmision') || null,
      ingresoMensual: formulario.get('ingresoMensual') || null,
      consentimientoDatos: formulario.has('consentimientoDatos'),
    } : { esExterno: false, idCliente: persona?.id, ingresoMensual: formulario.get('ingresoMensual') || null }),
    onSuccess: () => cache.invalidateQueries({ queryKey: claveGarantes }),
  })
  const bien = useMutation({
    mutationFn: (formulario: FormData) => apiClient.post<{ idGaranteBien: number }>(`${ruta}/${encodeURIComponent(garante)}/bienes`, {
      tipoBien: tipo, descripcion: formulario.get('descripcion'), valorAvaluo: formulario.get('valorAvaluo'),
      gravamen: formulario.get('gravamen'), tieneEscritura: tipo === 'Inmueble',
      numeroEscritura: formulario.get('numeroEscritura') || null, notaria: formulario.get('notaria') || null,
      fechaEscritura: formulario.get('fechaEscritura') || null, registroPropiedad: formulario.get('registroPropiedad') || null,
    }),
    onSuccess: ({ data }) => {
      seleccionarBien(String(data.idGaranteBien))
      return cache.invalidateQueries({ queryKey: claveBienesGarantes })
    },
  })
  return <details className="rounded-lg border p-3">
    <summary className="cursor-pointer font-semibold">{t("Registrar garantes y bienes")}</summary>
    <div className="mt-4 grid gap-5">
      <form className="grid gap-3" onSubmit={e => { e.preventDefault(); alta.mutate(new FormData(e.currentTarget)) }}>
        <label><input type="checkbox" checked={externo} onChange={e => setExterno(e.target.checked)} /> {t("Garante externo")}</label>
        {externo ? <>
          <label>{t("Tipo de documento")} <select name="tipoDocumento" required defaultValue="" className="w-full rounded-md border p-2">
            <option value="">{t("Selecciona el tipo")}</option>
            {tipos.data?.filter(t => t.activo && t.vigente !== false && t.aplicaNatural).map(t => <option key={t.codigo} value={t.codigo}>{t.nombre}</option>)}
          </select></label>
          <label>{t("Identificación")} <Input name="identificacion" required minLength={5} maxLength={13} /></label>
          <label>{t("País emisor (código de tres letras, cuando aplica)")} <Input name="codigoPaisEmision" pattern="[A-Z]{3}" /></label>
          <label>{t("Nombres")} <Input name="nombres" required maxLength={100} onChange={e => exigir(e.target, esNombre, MENSAJE_NOMBRE)} /></label>
          <label>{t("Apellidos")} <Input name="apellidos" maxLength={100} onChange={e => exigir(e.target, esNombre, MENSAJE_NOMBRE)} /></label>
          <label>{t("Fecha de nacimiento")} <Input name="fechaNacimiento" type="date" required /></label>
          <label>{t("Celular")} <Input name="telefonoCelular" type="tel" required maxLength={15} /></label>
          <label>{t("Correo")} <Input name="email" inputMode="email" maxLength={150} onChange={e => exigir(e.target, esCorreo, MENSAJE_CORREO)} /></label>
          <label><input name="consentimientoDatos" type="checkbox" required /> {t("El garante dio su consentimiento para el tratamiento de datos")}</label>
        </> : <SelectorPersona titular={idCliente} elegir={setPersona} etiqueta={t("Cliente garante")} />}
        <label>{t("Ingreso mensual")} <Input name="ingresoMensual" type="number" min="0" step="0.01" /></label>
        <Button type="submit" disabled={alta.isPending || (!externo && !persona)}>{t("Registrar garante")}</Button>
        {alta.error && <p role="alert">{alta.error.message}</p>}
        {alta.isSuccess && <p role="status">{t("Garante registrado.")}</p>}
      </form>
      <form className="grid gap-3" onSubmit={e => { e.preventDefault(); bien.mutate(new FormData(e.currentTarget)) }}>
        <label>{t("Garante propietario")} <select name="garante" required value={garante} disabled={bien.isPending}
          onChange={evento => { setGarante(evento.currentTarget.value); seleccionarBien(''); bien.reset() }} className="w-full rounded-md border p-2">
          <OpcionesGarantes garantes={lista.data ?? []} />
        </select></label>
        <label>{t("Tipo de bien")} <select className="w-full rounded-md border p-2" value={tipo} onChange={e => setTipo(e.target.value)}>
          <option value="Otro">{t("Otro")}</option><option value="Vehiculo">{t("Vehículo")}</option><option value="Inmueble">{t("Inmueble")}</option>
        </select></label>
        <label>{t("Descripción")} <Input name="descripcion" required maxLength={250} /></label>
        <label>{t("Avalúo")} <Input name="valorAvaluo" type="number" required min="0.01" step="0.01" /></label>
        <label>{t("Gravamen")} <select name="gravamen" className="w-full rounded-md border p-2">
          <option value="Libre">{t("Libre")}</option><option value="Hipotecado">{t("Hipotecado")}</option><option value="Prendado">{t("Prendado")}</option>
        </select></label>
        {tipo === 'Inmueble' && <>
          <label>{t("Número de escritura")} <Input name="numeroEscritura" required maxLength={50} /></label>
          <label>{t("Notaría")} <Input name="notaria" required maxLength={100} /></label>
          <label>{t("Fecha de escritura")} <Input name="fechaEscritura" type="date" required /></label>
          <label>{t("Registro de la propiedad")} <Input name="registroPropiedad" required maxLength={150} /></label>
        </>}
        <Button type="submit" disabled={bien.isPending}>{t("Registrar bien")}</Button>
        {bien.error && <p role="alert">{bien.error.message}</p>}
        {bien.isSuccess && <p role="status">{t("Bien registrado.")}</p>}
      </form>
      {garante && bienes.isError && <p role="alert">{bienes.error.message}</p>}
      {garante && bienes.data && bienes.data.length > 0 && <div className="grid gap-3">
        <label className="grid gap-1">{t('Bien de garantía')}
          <select className="rounded-md border p-2" value={idBien} onChange={evento => seleccionarBien(evento.currentTarget.value)}>
            <option value="">{t('Selecciona un bien')}</option>
            {bienes.data.map(item => <option key={item.idGaranteBien} value={item.idGaranteBien}>
              #{item.idGaranteBien} · {item.tipoBien}
            </option>)}
          </select>
        </label>
        {bienes.data.some(item => String(item.idGaranteBien) === idBien) && (
          <CamposAdicionales key={idBien} recurso="garantias" idRecurso={idBien} />
        )}
      </div>}
    </div>
  </details>
}
