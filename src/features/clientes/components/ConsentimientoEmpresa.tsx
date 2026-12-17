import { useState, type FormEvent } from 'react'
import { z } from 'zod'
import { Button, FechaInput, Input } from '@/shared/ui'
import { fieldClassName } from '@/features/clientes/components/form-fields'
import { SelectorPersona, type PersonaRelacionada } from '@/features/clientes/components/FirmantesCliente'
import { useTranslate } from '@/shared/i18n/use-translate'
import type { ArchivoCliente } from '@/features/clientes/api/archivos'

type Respaldo = { tipo: string; referencia: string }
type Representante = {
  idCliente: number; cargo: string; fechaNombramiento: string; finPeriodo?: string;
  respaldo: Respaldo; respaldoContinuidad?: Respaldo;
  idArchivoSoporte?: number; idArchivoContinuidad?: number;
}
export type AltaEmpresa = {
  fechaConstitucion: string;
  representacion: { fechaEfectiva: string; minimoFirmantes: number; obligatorios: number[]; representantes: Representante[] };
  consentimientoEmpresarial: {
    versionTexto: string; firmas: { idFirmante: number; fechaFirma: string; respaldo: Respaldo }[];
  };
}

type Fila = { persona: PersonaRelacionada; datos: Representante; obligatoria: boolean; fechaFirma: string; respaldoFirma: string }

export function ConsentimientoEmpresa({ guardar, volver, cambio = false, respaldos, temporales }: {
  guardar: (datos: AltaEmpresa, respaldosRepresentantes?: Record<number, string>) => Promise<boolean>;
  volver: () => void;
  cambio?: boolean;
  respaldos?: readonly ArchivoCliente[];
  temporales?: readonly { id: string; nombre: string }[];
}) {
  const t = useTranslate()
  const [persona, elegir] = useState<PersonaRelacionada | null>(null)
  const [filas, setFilas] = useState<Fila[]>([])
  const [error, setError] = useState<
    | ''
    | 'Completa las fechas obligatorias y verifica que las fechas indicadas sean válidas.'
    | 'Completa el mínimo de firmas y las firmas obligatorias. Cada firma necesita fecha y referencia.'
    | 'Selecciona un respaldo diferente para cada representante.'
  >('')
  const [constitucion, setConstitucion] = useState('')
  const [vigencia, setVigencia] = useState('')
  const actualizar = (id: number, cambio: Partial<Fila>) => setFilas(actual => actual.map(
    fila => fila.persona.id === id ? { ...fila, ...cambio } : fila,
  ))

  async function confirmar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const campos = new FormData(evento.currentTarget)
    const valor = (campo: string) => String(campos.get(campo) ?? '').trim()
    const minimo = Number(valor('minimo'))
    const fechas = [vigencia, ...(!cambio ? [constitucion] : []), ...filas.flatMap(f => [f.datos.fechaNombramiento, ...(f.datos.finPeriodo ? [f.datos.finPeriodo] : []), ...(f.fechaFirma ? [f.fechaFirma] : [])])]
    if (fechas.some(fecha => !z.iso.date().safeParse(fecha).success)) {
      setError('Completa las fechas obligatorias y verifica que las fechas indicadas sean válidas.')
      return
    }
    const obligatorios = filas.filter(f => f.obligatoria).map(f => f.persona.id)
    const firmas = filas.filter(f => f.fechaFirma && f.respaldoFirma.trim()).map(f => ({
      idFirmante: f.persona.id, fechaFirma: f.fechaFirma,
      respaldo: { tipo: 'Consentimiento', referencia: f.respaldoFirma.trim() },
    }))
    if (!filas.length || obligatorios.length > minimo || (!cambio && (firmas.length < minimo ||
      obligatorios.some(id => !firmas.some(f => f.idFirmante === id)) ||
      filas.some(f => Boolean(f.fechaFirma) !== Boolean(f.respaldoFirma.trim()))))) {
      setError('Completa el mínimo de firmas y las firmas obligatorias. Cada firma necesita fecha y referencia.')
      return
    }
    setError('')
    const vinculados: Record<number, string> = {}
    for (const fila of filas) {
      const respaldo = valor(`temporal-${fila.persona.id}`)
      if (respaldo) vinculados[fila.persona.id] = respaldo
    }
    if (new Set(Object.values(vinculados)).size !== Object.keys(vinculados).length) {
      setError('Selecciona un respaldo diferente para cada representante.')
      return
    }
    const solicitud = {
      fechaConstitucion: constitucion,
      representacion: { fechaEfectiva: vigencia, minimoFirmantes: minimo, obligatorios, representantes: filas.map(f => f.datos) },
      consentimientoEmpresarial: { versionTexto: valor('version'), firmas },
    }
    if (Object.keys(vinculados).length) await guardar(solicitud, vinculados)
    else await guardar(solicitud)
  }

  return <form className="grid gap-5 [&_label:has(input:not([type=checkbox]))]:flex [&_label:has(input:not([type=checkbox]))]:flex-col [&_label:has(input:not([type=checkbox]))]:gap-2 [&_label]:text-[15px] [&_label]:font-semibold [&_label]:text-heading [&_input:not([type=checkbox])]:h-[52px] [&_input:not([type=checkbox])]:rounded-xl [&_input:not([type=checkbox])]:border-border [&_input:not([type=checkbox])]:bg-field [&_input:not([type=checkbox])]:px-4 [&_input:not([type=checkbox])]:text-base" onSubmit={e => void confirmar(e)}>
    <h2 className="text-xl font-semibold">{t('Representación y consentimiento')}</h2>
    <p className="text-sm text-muted-foreground">{t('Completa los campos obligatorios. En el alta, registra al menos el mínimo de firmas y todas las firmas obligatorias.')}</p>
    {!cambio && <FechaInput id="empresa-constitucion" label={t('Fecha de constitución')} value={constitucion} onChange={setConstitucion} onBlur={() => {}} required inputClassName={fieldClassName} />}
    <FechaInput id="empresa-vigencia" label={t('Inicio de vigencia de la regla')} value={vigencia} onChange={setVigencia} onBlur={() => {}} required inputClassName={fieldClassName} />
    <label>{t('Mínimo de firmantes') + ' '}<Input name="minimo" type="number" min={1} max={filas.length || 1} defaultValue={1} required /></label>
    {!cambio && <label>{t('Versión del consentimiento') + ' '}<Input name="version" maxLength={80} required /></label>}
    <SelectorPersona titular={0} elegir={elegir} etiqueta={t('Representante')} />
    <Button type="button" variant="outline" className="w-full sm:w-auto sm:justify-self-start" disabled={!persona || filas.some(f => f.persona.id === persona.id)}
      onClick={() => {
        if (persona) setFilas([...filas, { persona, obligatoria: false, fechaFirma: '', respaldoFirma: '',
          datos: { idCliente: persona.id, cargo: '', fechaNombramiento: '', respaldo: { tipo: 'Nombramiento', referencia: '' } },
        }])
      }}>{t('Agregar representante')}</Button>
    {filas.map(fila => {
      const id = fila.persona.id
      const datos = fila.datos
      return <fieldset key={id} className="grid gap-3 rounded-xl border p-4">
        <legend>{fila.persona.nombre}</legend>
        <label>{t('Cargo') + ' '}<Input required maxLength={80} value={datos.cargo} onChange={e => actualizar(id, { datos: { ...datos, cargo: e.target.value } })} /></label>
        <FechaInput id={`empresa-nombramiento-${id}`} label={t('Fecha de nombramiento')} value={datos.fechaNombramiento} onChange={fecha => actualizar(id, { datos: { ...datos, fechaNombramiento: fecha } })} onBlur={() => {}} required inputClassName={fieldClassName} />
        <label>{t('Referencia del nombramiento') + ' '}<Input required maxLength={250} value={datos.respaldo.referencia} onChange={e => actualizar(id, { datos: { ...datos, respaldo: { ...datos.respaldo, referencia: e.target.value } } })} /></label>
        {respaldos && <label className="grid gap-2">{t('Archivo de nombramiento')}
          <select className={fieldClassName} value={datos.idArchivoSoporte ?? ''} onChange={e => actualizar(id, {
            datos: { ...datos, idArchivoSoporte: Number(e.target.value) || undefined },
          })}>
            <option value="">{t('Sin archivo vinculado')}</option>
            {respaldos.map(a => <option key={a.idArchivo} value={a.idArchivo}>{a.nombreOriginal} · v{a.version}</option>)}
          </select>
        </label>}
        {temporales && temporales.length > 0 && <label className="grid gap-2">
          {t('Archivo de nombramiento')}
          <select className={fieldClassName} name={`temporal-${id}`}>
            <option value="">{t('Sin archivo vinculado')}</option>
            {temporales.map(a => <option key={a.id} value={a.id}>{a.nombre}</option>)}
          </select>
        </label>}
        <FechaInput id={`empresa-fin-${id}`} label={t('Fin del período (opcional)')} value={datos.finPeriodo ?? ''} onChange={fecha => actualizar(id, { datos: { ...datos, finPeriodo: fecha || undefined } })} onBlur={() => {}} inputClassName={fieldClassName} />
        <label>{t('Referencia de continuidad (opcional)') + ' '}<Input maxLength={250} value={datos.respaldoContinuidad?.referencia ?? ''} onChange={e => actualizar(id, {
          datos: { ...datos, respaldoContinuidad: e.target.value.trim() ? { tipo: 'Continuidad', referencia: e.target.value } : undefined,
            idArchivoContinuidad: e.target.value.trim() ? datos.idArchivoContinuidad : undefined },
        })} /></label>
        {respaldos && datos.respaldoContinuidad && <label className="grid gap-2">{t('Archivo de continuidad')}
          <select className={fieldClassName} value={datos.idArchivoContinuidad ?? ''} onChange={e => actualizar(id, {
            datos: { ...datos, idArchivoContinuidad: Number(e.target.value) || undefined },
          })}>
            <option value="">{t('Sin archivo vinculado')}</option>
            {respaldos.map(a => <option key={a.idArchivo} value={a.idArchivo}>{a.nombreOriginal} · v{a.version}</option>)}
          </select>
        </label>}
        <label className="flex items-center gap-2"><input type="checkbox" checked={fila.obligatoria} onChange={e => actualizar(id, { obligatoria: e.target.checked })} />{' ' + t('Firma obligatoria (opcional)')}</label>
        {!cambio && <>
          <FechaInput id={`empresa-firma-${id}`} label={t('Fecha de firma')} value={fila.fechaFirma} onChange={fecha => actualizar(id, { fechaFirma: fecha })} onBlur={() => {}} inputClassName={fieldClassName} />
          <label>{t('Referencia del consentimiento firmado') + ' '}<Input maxLength={250} value={fila.respaldoFirma} onChange={e => actualizar(id, { respaldoFirma: e.target.value })} /></label>
        </>}
        <Button type="button" variant="outline" className="w-full sm:w-auto sm:justify-self-start" onClick={() => setFilas(actual => actual.filter(f => f.persona.id !== id))}>{t('Quitar representante')}</Button>
      </fieldset>
    })}
    {error && <p role="alert">{t(error)}</p>}
    <div className="flex flex-wrap gap-3">
      <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={volver}>{t(cambio ? 'Cancelar' : 'Volver')}</Button>
      <Button type="submit" className="w-full sm:w-auto">{cambio ? t('Confirmar cambio de representación') : t('Registrar empresa')}</Button>
    </div>
  </form>
}
