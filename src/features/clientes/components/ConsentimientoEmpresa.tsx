import { useState, type FormEvent } from 'react'
import { Button, Input } from '@/shared/ui'
import { SelectorPersona, type PersonaRelacionada } from '@/features/clientes/components/FirmantesCliente'

type Respaldo = { tipo: string; referencia: string }
type Representante = {
  idCliente: number; cargo: string; fechaNombramiento: string; finPeriodo?: string;
  respaldo: Respaldo; respaldoContinuidad?: Respaldo;
}
export type AltaEmpresa = {
  fechaConstitucion: string;
  representacion: { fechaEfectiva: string; minimoFirmantes: number; obligatorios: number[]; representantes: Representante[] };
  consentimientoEmpresarial: {
    versionTexto: string; firmas: { idFirmante: number; fechaFirma: string; respaldo: Respaldo }[];
  };
}

type Fila = { persona: PersonaRelacionada; datos: Representante; obligatoria: boolean; fechaFirma: string; respaldoFirma: string }

export function ConsentimientoEmpresa({ guardar, volver, cambio = false }: {
  guardar: (datos: AltaEmpresa) => Promise<boolean>;
  volver: () => void;
  cambio?: boolean;
}) {
  const [persona, elegir] = useState<PersonaRelacionada | null>(null)
  const [filas, setFilas] = useState<Fila[]>([])
  const [error, setError] = useState('')
  const actualizar = (id: number, cambio: Partial<Fila>) => setFilas(actual => actual.map(
    fila => fila.persona.id === id ? { ...fila, ...cambio } : fila,
  ))

  async function confirmar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const campos = new FormData(evento.currentTarget)
    const valor = (campo: string) => String(campos.get(campo) ?? '').trim()
    const minimo = Number(valor('minimo'))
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
    await guardar({
      fechaConstitucion: valor('constitucion'),
      representacion: { fechaEfectiva: valor('vigencia'), minimoFirmantes: minimo, obligatorios, representantes: filas.map(f => f.datos) },
      consentimientoEmpresarial: { versionTexto: valor('version'), firmas },
    })
  }

  return <form className="grid gap-4" onSubmit={e => void confirmar(e)}>
    <h2 className="text-xl font-semibold">Representación y consentimiento</h2>
    {!cambio && <label>Fecha de constitución <Input name="constitucion" type="date" required /></label>}
    <label>Inicio de vigencia de la regla <Input name="vigencia" type="date" required /></label>
    <label>Mínimo de firmantes <Input name="minimo" type="number" min={1} max={filas.length || 1} defaultValue={1} required /></label>
    {!cambio && <label>Versión del consentimiento <Input name="version" maxLength={80} required /></label>}
    <SelectorPersona titular={0} elegir={elegir} etiqueta="Representante" />
    <Button type="button" variant="outline" disabled={!persona || filas.some(f => f.persona.id === persona.id)}
      onClick={() => {
        if (persona) setFilas([...filas, { persona, obligatoria: false, fechaFirma: '', respaldoFirma: '',
          datos: { idCliente: persona.id, cargo: '', fechaNombramiento: '', respaldo: { tipo: 'Nombramiento', referencia: '' } },
        }])
      }}>Agregar representante</Button>
    {filas.map(fila => {
      const id = fila.persona.id
      const datos = fila.datos
      return <fieldset key={id} className="grid gap-3 rounded-xl border p-4">
        <legend>{fila.persona.nombre}</legend>
        <label>Cargo <Input required maxLength={80} value={datos.cargo} onChange={e => actualizar(id, { datos: { ...datos, cargo: e.target.value } })} /></label>
        <label>Fecha de nombramiento <Input type="date" required value={datos.fechaNombramiento} onChange={e => actualizar(id, { datos: { ...datos, fechaNombramiento: e.target.value } })} /></label>
        <label>Referencia del nombramiento <Input required maxLength={250} value={datos.respaldo.referencia} onChange={e => actualizar(id, { datos: { ...datos, respaldo: { ...datos.respaldo, referencia: e.target.value } } })} /></label>
        <label>Fin del período <Input type="date" value={datos.finPeriodo ?? ''} onChange={e => actualizar(id, { datos: { ...datos, finPeriodo: e.target.value || undefined } })} /></label>
        <label>Referencia de continuidad, si aplica <Input maxLength={250} value={datos.respaldoContinuidad?.referencia ?? ''} onChange={e => actualizar(id, {
          datos: { ...datos, respaldoContinuidad: e.target.value.trim() ? { tipo: 'Continuidad', referencia: e.target.value } : undefined },
        })} /></label>
        <label><input type="checkbox" checked={fila.obligatoria} onChange={e => actualizar(id, { obligatoria: e.target.checked })} /> Firma obligatoria</label>
        {!cambio && <>
          <label>Fecha de firma <Input type="date" value={fila.fechaFirma} onChange={e => actualizar(id, { fechaFirma: e.target.value })} /></label>
          <label>Referencia del consentimiento firmado <Input maxLength={250} value={fila.respaldoFirma} onChange={e => actualizar(id, { respaldoFirma: e.target.value })} /></label>
        </>}
        <Button type="button" variant="outline" onClick={() => setFilas(actual => actual.filter(f => f.persona.id !== id))}>Quitar representante</Button>
      </fieldset>
    })}
    {error && <p role="alert">{error}</p>}
    <div className="flex flex-wrap gap-3">
      <Button type="button" variant="outline" onClick={volver}>Volver</Button>
      <Button type="submit">{cambio ? 'Confirmar cambio de representación' : 'Registrar empresa'}</Button>
    </div>
  </form>
}
