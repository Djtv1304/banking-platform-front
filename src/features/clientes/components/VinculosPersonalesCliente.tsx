import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import { useId, useRef, useState, type RefObject } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { useAuthStore } from '@/features/auth'
import { Button, FechaInput } from '@/shared/ui'
import {
  agregarVinculoPersonal, finalizarVinculoPersonal, listarVinculosPersonales,
  type TipoVinculoPersonal, type VinculoPersonal,
} from '@/features/clientes/api/vinculos-personales'
import { useTiposRelacion } from '@/features/clientes/api/tipos-relacion'
import { DialogoFicha } from '@/features/clientes/components/DialogoFicha'
import { Field, fieldClassName } from '@/features/clientes/components/form-fields'
import { SelectorPersona, type PersonaRelacionada } from '@/features/clientes/components/FirmantesCliente'
import { formatearFecha } from '@/features/clientes/lib/consulta'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'

const ETIQUETAS = {
  Conyuge: 'Cónyuge', Referencia: 'Referencia', SujetoCupo: 'Sujeto a cupo', Vinculado: 'Vinculado',
  Consanguinidad: 'Consanguinidad', Afinidad: 'Afinidad',
} as const
const requiereAdminParaFinalizar = (tipo: TipoVinculoPersonal) => tipo === 'SujetoCupo' || tipo === 'Vinculado'
const personaRequerida = new Error('Selecciona una persona.')
const fechaEcuador = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Guayaquil' })
type Edicion = 'alta' | VinculoPersonal

function FormularioVinculo({ id, edicion, tipos, disparador, cerrar, guardado }: {
  id: number
  edicion: Edicion
  tipos: TipoVinculoPersonal[]
  disparador: RefObject<HTMLButtonElement | null>
  cerrar: () => void
  guardado: () => void
}) {
  const t = useTranslate()
  const locale = LOCALES[useLanguage()]
  const fechaVisible = (valor: string) => formatearFecha(valor, locale)
  const [tipoElegido, setTipo] = useState<TipoVinculoPersonal>()
  const tipo = tipoElegido && tipos.includes(tipoElegido) ? tipoElegido : tipos[0]
  const [grado, setGrado] = useState('')
  const maximoGrado = tipo === 'Consanguinidad' ? 4 : tipo === 'Afinidad' ? 2 : 0
  const [persona, setPersona] = useState<PersonaRelacionada | null>(null)
  const [fecha, setFecha] = useState('')
  const campo = useId()
  const alta = edicion === 'alta'
  const hoy = fechaEcuador.format(new Date())
  const fechaValida = z.iso.date().safeParse(fecha).success && fecha <= hoy && (alta || fecha >= edicion.fechaInicio)
  const gradoValido = !maximoGrado || (Number(grado) >= 1 && Number(grado) <= maximoGrado)
  const listo = fechaValida && (!alta || (persona !== null && tipo !== undefined && gradoValido))
  const mutacion = useMutation({
    mutationFn: async () => {
      if (edicion !== 'alta') return finalizarVinculoPersonal(id, edicion.idRelacion, fecha)
      if (!persona || !tipo) throw personaRequerida
      await agregarVinculoPersonal(id, {
        tipo, idClienteRelacionado: persona.id, fechaInicio: fecha,
        ...(maximoGrado ? { grado: Number(grado) } : {}),
      })
    },
    onSuccess: guardado,
    retry: false,
  })

  return <DialogoFicha
    titulo={alta ? t('Agregar vínculo') : t('Finalizar vínculo de {name}', { name: edicion.nombre })}
    descripcion={alta ? t('Selecciona el tipo de vínculo y la persona relacionada.') : t('El vínculo de {type} quedará en el historial.', { type: t(ETIQUETAS[edicion.tipo]).toLowerCase() })}
    disparador={disparador} cerrar={cerrar} ocupado={mutacion.isPending}
  >
    <form onSubmit={e => { e.preventDefault(); if (listo && !mutacion.isPending) mutacion.mutate() }}>
      <fieldset disabled={mutacion.isPending} className="grid min-w-0 gap-5">
        {alta && <>
          <Field id={`${campo}-tipo`} label={t('Tipo de vínculo')}>
            <select id={`${campo}-tipo`} className={`${fieldClassName} w-full border dark:scheme-dark`} value={tipo}
              onChange={e => {
                setTipo(tipos.find(opcion => opcion === e.target.value))
                setGrado('')
              }}>
              {tipos.map(opcion => <option key={opcion} value={opcion}>{t(ETIQUETAS[opcion])}</option>)}
            </select>
          </Field>
          <SelectorPersona titular={id} elegir={setPersona} etiqueta={t('Persona relacionada')} />
          {maximoGrado > 0 && <Field id={`${campo}-grado`} label={t('Grado de parentesco')}>
            <select id={`${campo}-grado`} className={`${fieldClassName} w-full border dark:scheme-dark`}
              value={grado} onChange={e => setGrado(e.target.value)} required>
              <option value="">{t('Selecciona un grado')}</option>
              {Array.from({ length: maximoGrado }, (_, indice) => indice + 1).map(valor =>
                <option key={valor} value={valor}>{valor}</option>)}
            </select>
          </Field>}
        </>}
        <FechaInput id={`${campo}-fecha`} label={alta ? t('Vigente desde') : t('Finaliza desde')} value={fecha}
          onChange={setFecha} onBlur={() => {}} inputClassName={fieldClassName} required
          accion={<Button type="button" variant="outline" size="form" className="w-full sm:w-auto"
            onClick={() => setFecha(hoy)}>{t('Usar fecha de hoy')}</Button>} />
        {fecha && !fechaValida && <p role="alert" className="text-destructive">
          {alta ? t('Ingresa una fecha válida hasta hoy.') : t('Ingresa una fecha entre el inicio del vínculo y hoy.')}
        </p>}
        {listo && <p>{alta
          ? t('{name} figurará como {type} desde el {date}.', { name: persona?.nombre ?? '', type: tipo ? t(ETIQUETAS[tipo]).toLowerCase() : '', date: fechaVisible(fecha) })
          : t('{name} dejará de figurar como {type} desde el {date}.', { name: edicion.nombre, type: t(ETIQUETAS[edicion.tipo]).toLowerCase(), date: fechaVisible(fecha) })}</p>}
        {mutacion.isError && <p role="alert" className="text-destructive">{mutacion.error === personaRequerida ? t('Selecciona una persona') : mutacion.error.message}<CodigoSoporte error={mutacion.error} /></p>}
        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="outline" onClick={cerrar}>{t('Cancelar')}</Button>
          <Button type="submit" disabled={!listo || mutacion.isPending}>{alta ? t('Confirmar vínculo') : t('Confirmar fin')}</Button>
        </div>
      </fieldset>
    </form>
  </DialogoFicha>
}

export function VinculosPersonalesCliente({ id, editable, admiteConyuge }: {
  id: number; editable: boolean; admiteConyuge: boolean
}) {
  const t = useTranslate()
  const locale = LOCALES[useLanguage()]
  const fechaVisible = (valor: string) => formatearFecha(valor, locale)
  const cache = useQueryClient()
  const usuario = useAuthStore(estado => estado.user)
  const admin = usuario?.roles.includes('ADMIN') === true
  const queryKey = ['clientes', id, 'vinculos-personales', usuario?.idOrganizacion, usuario?.idUsuario]
  const consulta = useQuery({
    queryKey, queryFn: ({ signal }) => listarVinculosPersonales(id, signal),
    enabled: Boolean(usuario?.idOrganizacion && usuario.idUsuario),
  })
  const tiposRelacion = useTiposRelacion(editable)
  const opciones = admiteConyuge ? ['Conyuge', 'Referencia', 'Consanguinidad', 'Afinidad'] as const : ['Referencia'] as const
  const tipos = opciones.filter(codigo => tiposRelacion.data?.includes(codigo))
  const [edicion, setEdicion] = useState<Edicion | null>(null)
  const [aviso, setAviso] = useState<'' | 'Vínculo agregado.' | 'Vínculo finalizado.'>('')
  const disparador = useRef<HTMLButtonElement>(null)

  const abrir = (valor: Edicion, boton: HTMLButtonElement) => {
    disparador.current = boton
    setAviso('')
    setEdicion(valor)
  }

  return <div className="grid gap-3">
    <h3 className="font-semibold">{admiteConyuge ? t('Vínculos personales') : t('Referencias')}</h3>
    {consulta.isPending ? <p role="status">{t('Cargando vínculos…')}</p> : consulta.isError ? <p role="alert">
      {t('No pudimos consultar los vínculos.')} <Button variant="outline" onClick={() => void consulta.refetch()}>{t('Reintentar')}</Button>
    <CodigoSoporte error={consulta.error} /></p> : <>
      {consulta.data.length === 0 && <p>{admiteConyuge ? t('No hay vínculos personales registrados.') : t('No hay referencias registradas.')}</p>}
      {consulta.data.map(vinculo => <article key={vinculo.idRelacion} className="grid gap-1 rounded-xl border border-border p-4">
        <strong>{vinculo.nombre} · {t(ETIQUETAS[vinculo.tipo])}</strong>
        {vinculo.grado != null && <p>{t('Grado de parentesco')}: {vinculo.grado}</p>}
        <p>{vinculo.fechaFin ? t('Finalizado') : t('Vigente')} · {t('Desde el {date}', { date: fechaVisible(vinculo.fechaInicio) })}</p>
        {vinculo.fechaFin && <p>{t('Finalizó el {date}', { date: fechaVisible(vinculo.fechaFin) })}</p>}
        {editable && !vinculo.fechaFin && (admin || !requiereAdminParaFinalizar(vinculo.tipo)) && <Button className="justify-self-start" variant="outline"
          onClick={e => abrir(vinculo, e.currentTarget)}>{t('Finalizar vínculo')}</Button>}
      </article>)}
      {editable && tiposRelacion.isError && <Button variant="outline" onClick={() => void tiposRelacion.refetch()}>{t('Reintentar')}</Button>}
      {editable && tipos.length > 0 && <Button className="justify-self-start" onClick={e => abrir('alta', e.currentTarget)}>{t('Agregar vínculo')}</Button>}
    </>}
    {aviso && <p role="status">{t(aviso)}</p>}
    {editable && edicion && (edicion === 'alta' || admin || !requiereAdminParaFinalizar(edicion.tipo)) && <FormularioVinculo id={id} edicion={edicion} tipos={tipos} disparador={disparador}
      cerrar={() => setEdicion(null)} guardado={() => {
        setAviso(edicion === 'alta' ? 'Vínculo agregado.' : 'Vínculo finalizado.')
        setEdicion(null)
        void cache.invalidateQueries({ queryKey })
      }} />}
  </div>
}
