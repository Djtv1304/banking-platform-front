import { useState } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { formatearFechaHistorial, leerDetalleHistorial } from '@/features/clientes/lib/historial'

import { historialClienteKey, obtenerHistorial } from '@/features/clientes/api/gestion-clientes'
import { ErrorClientes, PaginacionClientes } from '@/features/clientes/components/consulta-clientes'

export function HistorialCliente({ id }: { id: number }) {
  const t = useTranslate()
  const idioma = useLanguage()
  const [page, setPage] = useState(1)
  const consulta = useQuery({
    queryKey: [...historialClienteKey(id), page],
    queryFn: ({ signal }) => obtenerHistorial(id, page, signal),
    gcTime: 0,
  })

  return (
    <section className="grid gap-4 rounded-2xl border border-border bg-card p-5">
      <h2 className="text-xl font-semibold text-heading">{t('Historial de cambios')}</h2>
      {consulta.isPending && <p role="status">{t('Cargando historial…')}</p>}
      {consulta.isError && <ErrorClientes error={consulta.error} reintentar={() => void consulta.refetch()} />}
      {consulta.data && (
        <>
          {consulta.data.items.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">{t('Historial de cambios del cliente')}</caption>
                <thead>
                  <tr className="border-b border-border">
                    {(['Fecha', 'Operación', 'Campo', 'Valor anterior', 'Valor nuevo', 'Usuario e IP', 'Motivo u observaciones'] as const).map((titulo) => (
                      <th key={titulo} scope="col" className="p-2">{t(titulo)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {consulta.data.items.map((cambio) => {
                    const detalle = leerDetalleHistorial(cambio.observaciones)
                    return (
                      <tr key={cambio.idHistorial} className="border-b border-border align-top">
                        <td className="p-2"><time dateTime={cambio.fechaModificacion}>{formatearFechaHistorial(cambio.fechaModificacion, idioma)}</time></td>
                        <td className="p-2">{cambio.tipoOperacion}</td>
                        <td className="p-2">{cambio.campoModificado}</td>
                        <td className="p-2 wrap-break-word">{cambio.valorAnterior ?? (detalle.tieneDetalle ? '—' : t('No disponible'))}</td>
                        <td className="p-2 wrap-break-word">{valorNuevo(cambio.valorNuevo, detalle) ?? t('No disponible')}</td>
                        <td className="p-2">ID {cambio.modificadoPor}<br />{cambio.direccionIP}</td>
                        <td className="p-2 wrap-break-word">
                          {detalle.motivo}
                          {cambio.idSolicitud != null && (
                            <><br /><Link className="font-medium text-link underline" to={`/aprobaciones/${cambio.idSolicitud}`}>{t('Aprobado en la solicitud #{id}', { id: cambio.idSolicitud })}</Link></>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : <p role="status">{t('Todavía no hay cambios registrados.')}</p>}
          <PaginacionClientes {...consulta.data} cambiar={setPage} />
        </>
      )}
    </section>
  )
}

/** E5-04 · la columna propia manda; el legado solo trae el valor dentro del JSON */
function valorNuevo(columna: string | null | undefined, detalle: ReturnType<typeof leerDetalleHistorial>) {
  if (columna != null) return columna
  if (!detalle.tieneDetalle) return null
  return detalle.nuevo === null ? '—' : String(detalle.nuevo)
}
