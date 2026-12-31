import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import { useId, useRef, useState, type RefObject } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { Landmark, Plus } from 'lucide-react'
import { Button, Cargando, EstadoPantalla, FechaInput, InsigniaEstado } from '@/shared/ui'
import {
  agregarVinculoPersonal, finalizarVinculoPersonal, listarVinculosPersonales,
  type TipoVinculoPersonal, type VinculoPersonal,
} from '@/features/clientes/api/vinculos-personales'
import { useAuthStore } from '@/features/auth'
import { useTiposRelacion } from '@/features/clientes/api/tipos-relacion'
import { DialogoFicha } from '@/features/clientes/components/DialogoFicha'
import { Field, fieldClassName } from '@/features/clientes/components/form-fields'
import { SelectorPersona, type PersonaRelacionada } from '@/features/clientes/components/FirmantesCliente'
import { formatearFecha } from '@/features/clientes/lib/consulta'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'

const ETIQUETAS = {
  Conyuge: 'Cónyuge', Referencia: 'Referencia', SujetoCupo: 'Sujeto a cupo', Vinculado: 'Persona vinculada',
  Consanguinidad: 'Consanguinidad', Afinidad: 'Afinidad',
} as const
/** Llevan los créditos al Consejo de Administración: el backend solo deja terminarlos a ADMIN */
const REGULADOS: readonly TipoVinculoPersonal[] = ['SujetoCupo', 'Vinculado']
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
  const usuario = useAuthStore(s => s.user)
  const esAdmin = usuario?.roles.includes('ADMIN') ?? false
  const puedeFinalizar = (tipo: TipoVinculoPersonal) => esAdmin || !REGULADOS.includes(tipo)
  const queryKey = ['clientes', id, 'vinculos-personales', usuario?.idOrganizacion, usuario?.idUsuario]
  const consulta = useQuery({
    queryKey, queryFn: ({ signal }) => listarVinculosPersonales(id, signal),
    enabled: Boolean(usuario?.idOrganizacion && usuario.idUsuario),
  })
  const tiposRelacion = useTiposRelacion(editable)
  const posibles: TipoVinculoPersonal[] = [
    ...(admiteConyuge ? ['Conyuge', 'Referencia', 'Consanguinidad', 'Afinidad'] as const : ['Referencia'] as const), ...REGULADOS,
  ]
  const tipos = posibles.filter(codigo => tiposRelacion.data?.includes(codigo))
  const [edicion, setEdicion] = useState<Edicion | null>(null)
  const [aviso, setAviso] = useState<'' | 'Vínculo agregado.' | 'Vínculo finalizado.'>('')
  const disparador = useRef<HTMLButtonElement>(null)

  const abrir = (valor: Edicion, boton: HTMLButtonElement) => {
    disparador.current = boton
    setAviso('')
    setEdicion(valor)
  }

  const puedeAgregar = editable && consulta.isSuccess && tipos.length > 0
  return <section className="grid gap-3" aria-labelledby="vinculos-personales">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 id="vinculos-personales" className="font-semibold text-heading">{t('Vínculos y referencias')}</h3>
      {puedeAgregar && <Button size="lg" className="px-4" onClick={e => abrir('alta', e.currentTarget)}><Plus aria-hidden />{t('Agregar vínculo')}</Button>}
    </div>
    {consulta.isPending ? <Cargando texto={t('Cargando vínculos…')} />
      : consulta.isError ? <EstadoPantalla estado="error" titulo={t('No pudimos consultar los vínculos.')} error={consulta.error} reintentar={() => void consulta.refetch()} />
      : consulta.data.length === 0 ? <EstadoPantalla estado="vacio" titulo={admiteConyuge ? t('No hay vínculos personales registrados.') : t('No hay referencias registradas.')}
        descripcion={t('Aquí también figuran las personas vinculadas y las sujetas a cupo.')} />
      : <div className="grid gap-3 sm:grid-cols-2">{consulta.data.map(vinculo => <article key={vinculo.idRelacion} className="grid content-start gap-3 rounded-xl border border-border bg-background p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold break-words text-heading">{vinculo.nombre}</p>
            <p className="text-sm text-muted-foreground">{t(ETIQUETAS[vinculo.tipo])}</p>
            {vinculo.grado != null && <p className="text-sm text-muted-foreground">{t('Grado de parentesco')}: {vinculo.grado}</p>}
          </div>
          <InsigniaEstado tono={vinculo.fechaFin ? 'neutro' : 'exito'} icono={null}>{vinculo.fechaFin ? t('Finalizado') : t('Vigente')}</InsigniaEstado>
        </div>
        <p className="text-sm">{t('Desde el {date}', { date: fechaVisible(vinculo.fechaInicio) })}
          {vinculo.fechaFin && <span className="block">{t('Finalizó el {date}', { date: fechaVisible(vinculo.fechaFin) })}</span>}</p>
        {!vinculo.fechaFin && REGULADOS.includes(vinculo.tipo) && <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Landmark aria-hidden className="mt-0.5 size-4 shrink-0 text-link" />{t('Los créditos de ambas personas los aprueba el Consejo de Administración.')}</p>}
        {editable && !vinculo.fechaFin && puedeFinalizar(vinculo.tipo) && <Button className="w-fit" variant="outline"
          onClick={e => abrir(vinculo, e.currentTarget)}>{t('Finalizar vínculo')}</Button>}
      </article>)}</div>}
    {editable && tiposRelacion.isError && <Button variant="outline" className="w-fit" onClick={() => void tiposRelacion.refetch()}>{t('Reintentar')}</Button>}
    {aviso && <p role="status" className="text-sm font-medium">{t(aviso)}</p>}
    {editable && edicion && (edicion === 'alta' || puedeFinalizar(edicion.tipo)) && <FormularioVinculo id={id} edicion={edicion} tipos={tipos} disparador={disparador}
      cerrar={() => setEdicion(null)} guardado={() => {
        setAviso(edicion === 'alta' ? 'Vínculo agregado.' : 'Vínculo finalizado.')
        setEdicion(null)
        void cache.invalidateQueries({ queryKey })
      }} />}
  </section>
}
