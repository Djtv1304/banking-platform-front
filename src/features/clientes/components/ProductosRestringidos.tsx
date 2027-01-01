import { useQuery } from '@tanstack/react-query'

import { consultarRequisitosAportes, requisitosAportesKey } from '@/features/clientes/api/requisitos-aportes'
import { useTranslate } from '@/shared/i18n/use-translate'
import { ErrorApi } from '@/shared/ui'

/** GOB-I03 · Productos que exigen aportes que el cliente todavía no cumple, y qué le falta */
export function ProductosRestringidos({ idCliente }: { idCliente: number }) {
  const t = useTranslate()
  const consulta = useQuery({
    queryKey: requisitosAportesKey(idCliente),
    queryFn: ({ signal }) => consultarRequisitosAportes(idCliente, signal),
    retry: false,
  })
  if (consulta.isPending) return <p role="status" className="text-sm text-muted-foreground">{t('Verificando los requisitos de aportes…')}</p>
  if (consulta.isError) return <ErrorApi error={consulta.error} reintentar={() => void consulta.refetch()} />
  if (consulta.data.length === 0) return null
  return (
    <div className="mt-4 grid gap-2">
      <h3 className="font-semibold text-heading">{t('Productos que aún no puede pedir')}</h3>
      <ul className="divide-y divide-border">
        {consulta.data.map((producto) => (
          <li key={producto.idSubProducto} className="py-2">
            <p className="font-medium">{producto.nombre}</p>
            <ul className="list-disc pl-6 text-sm">
              {producto.motivos.map((motivo) => <li key={motivo.codigo}>{motivo.detalle}</li>)}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  )
}
