import { useQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { Link } from 'react-router'
import { z } from 'zod'

import { useAuthStore, usePuedeFuncion } from '@/features/auth'
import { apiClient, toApiError } from '@/shared/api'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, Cargando } from '@/shared/ui'

const id = z.number().int().positive()
const productosCanal = z.object({
  fecha: z.iso.date(),
  subproductos: z.array(z.object({
    idSubProducto: id,
    producto: z.string(),
    subproducto: z.string(),
    cupoVigente: z.boolean(),
  })),
  siguiente: id.nullable(),
})

export function ProductosCanal({ idCanal }: { idCanal: number }) {
  const usuario = useAuthStore(s => s.user)
  const consultar = usePuedeFuncion('productos.consultar', usuario?.permisos.includes('prd-consultar') ?? false)
  if (!usuario?.idOrganizacion || !consultar) return null
  const sesion = [usuario.idOrganizacion, usuario.idUsuario] as const
  return <Panel key={JSON.stringify([...sesion, idCanal])} idCanal={idCanal} sesion={sesion} />
}

function Panel({ idCanal, sesion }: { idCanal: number; sesion: readonly [string, string] }) {
  const t = useTranslate()
  const titulo = useId()
  const [paginas, setPaginas] = useState([0])
  const despues = paginas.at(-1) ?? 0
  const consulta = useQuery({
    queryKey: ['catalogos', 'productos-por-canal', ...sesion, idCanal, despues],
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get(`/api/v1/catalogos/canales/${idCanal}/productos`, {
        params: { despues }, signal,
      })
      return productosCanal.parse(data)
    },
  })
  const siguiente = consulta.data?.siguiente
  return (
    <section aria-labelledby={titulo} className="grid gap-3 border-t border-border pt-4">
      <h3 id={titulo} className="font-semibold text-heading">{t('Productos por canal')}</h3>
      {consulta.isPending && <Cargando texto={t('Consultando productos del canal…')} />}
      {consulta.isError && <Aviso tono="error" error={consulta.error}>{toApiError(consulta.error).message}</Aviso>}
      {consulta.data && (
        <>
          <p className="text-sm text-muted-foreground">{t('Vigencia al')} <time dateTime={consulta.data.fecha}>{consulta.data.fecha}</time></p>
          {consulta.data.subproductos.length === 0 ? <p>{t('No hay subproductos en esta página.')}</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead><tr className="border-b border-border">
                  <th scope="col" className="p-2">{t('Subproducto')}</th>
                  <th scope="col" className="p-2">{t('Cupos por canal')}</th>
                </tr></thead>
                <tbody>{consulta.data.subproductos.map(fila => (
                  <tr key={fila.idSubProducto} className="border-b border-border">
                    <td className="p-2">
                      <Link className="underline" to={`/productos/subproductos/${fila.idSubProducto}/condiciones?tab=cupos`}>
                        {fila.subproducto}
                      </Link>
                      <span className="block text-muted-foreground">{fila.producto}</span>
                    </td>
                    <td className="p-2">{fila.cupoVigente ? t('Cupo vigente') : t('Sin cupo vigente')}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {paginas.length > 1 && <Button type="button" variant="outline" onClick={() => setPaginas(anteriores => anteriores.slice(0, -1))}>{t('Anterior')}</Button>}
        {siguiente != null && <Button type="button" variant="outline" onClick={() => setPaginas(anteriores => [...anteriores, siguiente])}>{t('Siguiente')}</Button>}
      </div>
    </section>
  )
}
