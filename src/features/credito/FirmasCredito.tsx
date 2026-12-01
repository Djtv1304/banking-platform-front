import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api'
import { Button, Input } from '@/shared/ui'

type Firma = { tipo: string; versionPlan: number; soporte: 'PDF' | 'FISICO'; fechaUtc: string }

export function FirmasCredito({ id, version }: { id: number; version: number }) {
  const url = '/api/v1/creditos/solicitudes/' + id + '/firmas'
  const [fisico, setFisico] = useState(false)
  const cache = useQueryClient()
  const clave = ['creditos', 'firmas', id] as const
  const firmas = useQuery({
    queryKey: clave,
    queryFn: async ({ signal }) => (await apiClient.get<Firma[]>(url, { signal })).data,
    gcTime: 0,
  })
  const requisitos = useQuery({
    queryKey: ['creditos', 'requisitos-desembolso', id],
    queryFn: async ({ signal }) => (await apiClient.get<{ codigo: string; estado: string }[]>(
      '/api/v1/creditos/solicitudes/' + id + '/requisitos-desembolso', { signal },
    )).data,
    gcTime: 0,
  })
  const registrar = useMutation({
    mutationFn: async (formulario: FormData) => {
      const tipo = formulario.get('tipo') === 'CONTRATO' ? 'CONTRATO' : 'PAGARE'
      const destino = url + '/' + version + '/' + tipo
      if (fisico) {
        await apiClient.post(destino + '/archivo-fisico', { referencia: formulario.get('referencia') })
      } else {
        const archivo = formulario.get('archivo')
        if (!(archivo instanceof File) || archivo.size <= 0 || archivo.size > 5 * 1024 * 1024) {
          throw new Error('Seleccione un PDF de hasta 5 MB.')
        }
        await apiClient.post(destino + '/pdf', archivo, { headers: { 'Content-Type': 'application/pdf' } })
      }
    },
    onSuccess: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: clave }),
        cache.invalidateQueries({ queryKey: ['creditos', 'requisitos-desembolso', id] }),
      ])
    },
  })
  return <section className="grid gap-2">
    <h4 className="font-semibold">Documentos firmados</h4>
    {firmas.isError && <p role="alert">No se pudieron consultar las firmas.</p>}
    <ul className="list-disc pl-5">{firmas.data?.map(firma =>
      <li key={firma.versionPlan + '-' + firma.tipo}>
        {firma.tipo} · Versión {firma.versionPlan} · {firma.soporte === 'PDF' ? 'Copia PDF' : 'Archivo físico'}
      </li>,
    )}</ul>
    <form className="grid gap-2" onSubmit={event => {
      event.preventDefault()
      registrar.mutate(new FormData(event.currentTarget))
    }}>
      <label>Documento <select name="tipo" className="block rounded border p-2">
        <option value="PAGARE">Pagaré</option><option value="CONTRATO">Contrato</option>
      </select></label>
      <label><input type="checkbox" checked={fisico} onChange={e => setFisico(e.target.checked)} /> Firmado y archivado en físico</label>
      {fisico
        ? <label>UUID del archivo físico <Input name="referencia" required /></label>
        : <label>Copia firmada en PDF <Input type="file" name="archivo" accept="application/pdf" required /></label>}
      <label><input type="checkbox" required /> Confirmo que el documento corresponde a la versión {version} y está firmado.</label>
      <Button type="submit" disabled={registrar.isPending}>Registrar firma</Button>
    </form>
    {registrar.isError && <p role="alert">{registrar.error.message}</p>}
    {registrar.isSuccess && <p role="status">Firma registrada.</p>}
    <h4 className="font-semibold">Requisitos de desembolso</h4>
    {requisitos.isError && <p role="alert">No se pudieron verificar los requisitos.</p>}
    <ul className="list-disc pl-5">{requisitos.data?.map(requisito =>
      <li key={requisito.codigo}>{requisito.codigo.replaceAll('_', ' ')} ? {requisito.estado.replaceAll('_', ' ')}</li>,
    )}</ul>
  </section>
}
