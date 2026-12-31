import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { apiClient } from '@/shared/api'
import { useAuthStore } from '@/features/auth'
import { Button } from '@/shared/ui'

const url = '/api/v1/seguridad/'
const estilo = 'flex flex-col gap-1 text-sm [&>input]:border [&>select]:border [&>select]:p-2 [&>input]:p-2'
type Catalogo = { roles: string[], funciones: { id: string, nombre: string }[] }
type Pendiente = { id: number, proponente: number, faltan: number, puede: boolean, datos: {motivo:string, cambios:{rol:string,funcion:string,permitido:boolean|null}[]} }

export function Politicas({ config }: { config: Catalogo }) {
  const [tipo, elegir] = useState('Par')
  const lista = useQuery({ queryKey: ['politicas-seg'], queryFn: async () => (await apiClient.get<Record<string, Record<string, string | boolean>[]>>(url+'politicas')).data })
  const cambio = useMutation({ mutationFn: (datos: Record<string, unknown>) => apiClient.post(url+'politicas', datos), onSuccess: () => lista.refetch() })
  const opciones = config.funciones.map(f => <option key={f.id} value={f.id}>{f.nombre} · {f.id}</option>)
  return <details className="rounded-xl border p-4">
    <summary className="cursor-pointer font-semibold">Políticas de segregación</summary>
    <form className="my-4 grid gap-3 md:grid-cols-2" onSubmit={e => {
      e.preventDefault()
      const d = new FormData(e.currentTarget)
      cambio.mutate({ tipo, rol: d.get('rol') ?? 'ADMIN', permiso: d.get('permiso') ?? '', motivo: d.get('motivo'), otro: d.get('otro') ?? '',
        dia: Number(d.get('dia') ?? 1), desde: d.get('desde') ?? '08:00', hasta: d.get('hasta') ?? '18:00',
        ver: d.has('ver'), editar: d.has('editar'), retirar: d.has('retirar') })
    }}>
      <label className={estilo}>Política<select value={tipo} onChange={e=>{elegir(e.target.value); cambio.reset()}}>
        <option value="Par">Permisos incompatibles</option><option>Horario</option><option>Campo</option><option value="Critico">Rol crítico</option>
      </select></label>
      {tipo !== 'Par' && <label className={estilo}>Rol<select name="rol">{config.roles.map(r=><option key={r}>{r}</option>)}</select></label>}
      {tipo !== 'Critico' && <label className={estilo}>Función<select name="permiso">{opciones}</select></label>}
      {tipo === 'Par' && <label className={estilo}>Función incompatible<select name="otro">{opciones}</select></label>}
      {tipo === 'Horario' && <>
        <label className={estilo}>Día (lunes 1 a domingo 7)<input type="number" name="dia" required min={1} max={7}/></label>
        <label className={estilo}>Desde (Ecuador continental)<input type="time" name="desde" required/></label>
        <label className={estilo}>Hasta<input type="time" name="hasta" required/></label></>}
      {tipo === 'Campo' && <>
        <label className={estilo}>Nombre del campo JSON<input name="otro" required maxLength={100}/></label>
        <label><input type="checkbox" name="ver"/> Ver</label><label><input type="checkbox" name="editar"/> Editar</label></>}
      <label className={estilo}>Motivo<input required minLength={10} maxLength={160} name="motivo"/></label>
      {tipo !== 'Critico' && <label><input type="checkbox" name="retirar"/> Retirar la regla indicada</label>}
      <Button type="submit" disabled={cambio.isPending || !lista.data}>Guardar política</Button>
      {cambio.isSuccess && <p role="status">Política guardada.</p>}
      {(lista.isError || cambio.isError) && <p role="alert">No se pudo completar la operación. Revisa el esquema, las restricciones y los datos.</p>}
    </form>
    {lista.data?.[tipo]?.map(f => <p className="border-t py-2 text-sm" key={JSON.stringify(f)}>{Object.entries(f).map(([k,v])=>k+' '+String(v)).join(' · ')}</p>)}
  </details>
}

export function Revisiones() {
  const activo = useAuthStore(s=>s.user?.roles.some(r=>r==='ADMIN'||r==='SUPERVISOR') ?? false)
  const pendientes = useQuery({queryKey:['revisiones-seg'], enabled: activo, refetchInterval:30000, queryFn: async ()=>(await apiClient.get<Pendiente[]>(url+'revisiones')).data})
  const firma = useMutation({mutationFn:(ruta:string)=>apiClient.post(url+'revisiones/'+ruta), onSuccess:()=>pendientes.refetch()})
  if (!activo) return null
  if (pendientes.isError) return <p role="alert">No se pudieron consultar los cambios críticos.</p>
  if (!pendientes.data?.length) return null
  return <section className="space-y-3 rounded-xl border p-4">
    <h2 className="font-semibold">Avisos de seguridad · Cambios críticos pendientes</h2>
    {pendientes.data.map(f=><article key={f.id} className="border-t py-2">
      <p>Solicitud #{f.id} · Proponente {f.proponente} · {f.faltan ? 'Firmas de jefatura pendientes '+f.faltan : 'Pendiente de seguridad'}</p>
      <p>{f.datos.motivo}</p>
      {f.datos.cambios.map(c=><p key={c.rol+c.funcion}>{c.rol} · {c.funcion} · {c.permitido===null?'Restablecer':c.permitido?'Conceder':'Retirar'}</p>)}
      {f.puede && <div className="flex gap-2"><Button disabled={firma.isPending} onClick={()=>firma.mutate(f.id+'/aprobar')}>Firmar</Button><Button variant="outline" disabled={firma.isPending} onClick={()=>firma.mutate(f.id+'/rechazar')}>Rechazar</Button></div>}
    </article>)}
    {firma.isError && <p role="alert">Firma no confirmada. Actualiza y revisa la solicitud.</p>}
  </section>
}
