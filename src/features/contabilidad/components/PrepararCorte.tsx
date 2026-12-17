import { useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { Plus, Trash2 } from 'lucide-react'
import { auxiliares, diferencias, manifiestoSchema, type Manifiesto } from '@/features/contabilidad/api/corte.contract'
import { Aviso, Button, Input } from '@/shared/ui'

const campos = [
  ['Libro210135', 'Mayor 210135'], ['LibroPN', 'Libro PN'], ['OperativoPN', 'Operativo PN'],
  ['LibroPJ', 'Libro PJ'], ['OperativoPJ', 'Operativo PJ'],
] as const
const estilo = 'grid content-start gap-1 text-sm font-medium'
const tarjeta = 'grid gap-4 rounded-2xl border border-border bg-card p-5'

export function PrepararCorte({ revisar, visible }: { revisar: (datos: Manifiesto) => void; visible: boolean }) {
  const [avisos, setAvisos] = useState<string[]>([])
  const { register, control, handleSubmit } = useForm<Manifiesto>({
    defaultValues: { Controles: auxiliares.map(CodigoAuxiliar => ({ CodigoAuxiliar })), ConciliacionAhorro: { EsEnsayo: false } },
  })
  const { fields, append, remove } = useFieldArray({ control, name: 'Controles' })

  function validar(datos: Manifiesto) {
    const resultado = manifiestoSchema.safeParse(datos)
    if (!resultado.success) {
      setAvisos(resultado.error.issues.map(i => 'Revisa el campo ' + i.path.join(' · ') + '.'))
      return
    }
    const errores = diferencias(resultado.data)
    setAvisos(errores)
    if (!errores.length) revisar(resultado.data)
  }

  return <form hidden={!visible} onSubmit={handleSubmit(validar)}>
    <div className="grid gap-5">
      <section className={tarjeta}>
        <h2 className="text-lg font-semibold">Manifiesto institucional</h2>
        <p className="text-sm text-muted-foreground">Ingresa los datos del corte de efectivo y ahorro. La institución asignará el ID del plan al prepararlo.</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className={estilo}>ID del corte (UUID)<Input required maxLength={36} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" {...register('IdCorte')} /></label>
          <label className={estilo}>Fecha y hora de corte<Input type="datetime-local" step="1" required {...register('FechaCorte')} /></label>
          <label className={estilo}>Número de asiento<Input required maxLength={20} {...register('NumeroAsiento')} /></label>
          <label className={estilo}>ID de fecha contable<Input type="number" min="1" required {...register('IdFechaContable', { valueAsNumber: true })} /></label>
          <label className={estilo}>ID de agencia<Input required minLength={3} maxLength={3} placeholder="001" {...register('IdAgencia')} /></label>
        </div>
      </section>

      <section className={tarjeta}>
        <h2 className="text-lg font-semibold">Controles por custodio</h2>
        <p className="text-sm text-muted-foreground">Documenta los cinco auxiliares, incluso con saldo cero. Agrega una fila por cada custodio adicional.</p>
        {fields.map((field, i) => <fieldset key={field.id} className="grid min-w-0 gap-3 border-t border-border pt-3 sm:grid-cols-2 xl:grid-cols-[8rem_1fr_9rem_1fr_1.4fr_2.5rem]">
          <legend className="sr-only">Control {i + 1}</legend>
          <label className={estilo}>Auxiliar
            <select className="h-9 rounded-md border border-input bg-card px-2" {...register(`Controles.${i}.CodigoAuxiliar`)}>
              {auxiliares.map(c => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className={estilo}>ID del custodio<Input required maxLength={60} {...register(`Controles.${i}.IdCustodio`)} /></label>
          <label className={estilo}>Monto (USD)<Input type="number" required step="0.01" min="0" {...register(`Controles.${i}.Monto`, { valueAsNumber: true })} /></label>
          <label className={estilo}>Fuente<Input required maxLength={250} {...register(`Controles.${i}.Fuente`)} /></label>
          <label className={estilo}>Evidencia<Input required maxLength={500} {...register(`Controles.${i}.Evidencia`)} /></label>
          {i >= auxiliares.length && <Button type="button" className="self-end" variant="outline" aria-label={'Quitar control ' + (i + 1)} onClick={() => remove(i)}><Trash2 /></Button>}
        </fieldset>)}
        <Button type="button" variant="outline" className="w-fit" disabled={fields.length >= 1000}
          onClick={() => append({ CodigoAuxiliar: auxiliares[0], IdCustodio: '', Monto: Number.NaN, Fuente: '', Evidencia: '' })}>
          <Plus /> Agregar control
        </Button>
      </section>

      <section className={tarjeta}>
        <h2 className="text-lg font-semibold">Conciliación de ahorro</h2>
        <p className="text-sm text-muted-foreground">Compara el mayor con los saldos operativos de personas naturales (PN) y jurídicas (PJ). Usa importes en USD y evidencia institucional definitiva.</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {campos.map(([campo, nombre]) => <label key={campo} className={estilo}>{nombre}
            <Input required type="number" min="0" step="0.01" {...register(`ConciliacionAhorro.${campo}`, { valueAsNumber: true })} />
          </label>)}
          <label className={estilo}>Líneas sin mapeo<Input required type="number" min="0" {...register('ConciliacionAhorro.LineasSinMapeo', { valueAsNumber: true })} /></label>
        </div>
        <label className={estilo}>Evidencia de conciliación<Input required maxLength={500} {...register('ConciliacionAhorro.Evidencia')} /></label>
      </section>
      {avisos.length > 0 && <Aviso tono="error"><ul>{avisos.map((aviso, i) => <li key={i}>{aviso}</li>)}</ul></Aviso>}
      <Button className="justify-self-end" type="submit">Revisar manifiesto</Button>
    </div>
  </form>
}
