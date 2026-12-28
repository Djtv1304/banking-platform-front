import { useId, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { aplicarCargaCiiu, prepararCargaCiiu } from '@/features/catalogos/api/importacion-ciiu.api'
import { toApiError } from '@/shared/api'
import { Aviso, Button, Input } from '@/shared/ui'

const MENSAJES: Record<string, string> = {
  CODIGO_INVALIDO: 'El código de división debe tener dos dígitos y ser mayor que 00.',
  DESCRIPCION_INVALIDA: 'La descripción está vacía o contiene texto no admitido.',
  SECCION_INVALIDA: 'La sección debe estar entre A y U.',
  VERSION_INVALIDA: 'El formato de la versión debe ser numérico, como 4.0.',
  VIGENCIA_INVALIDA: 'Revise las fechas de inicio y fin.',
  FILA_DUPLICADA: 'El archivo repite el código o la descripción en una sección.',
  SECCION_NO_DISPONIBLE: 'La sección no está activa en esa versión.',
  CODIGO_YA_EXISTE: 'La versión ya contiene este código.',
  DESCRIPCION_YA_EXISTE: 'La sección ya contiene esta descripción.',
  VIGENCIA_FUERA_DE_SECCION: 'La vigencia de la división excede la de su sección.',
}

export function ImportarCiiu() {
  const entrada = useId()
  const queryClient = useQueryClient()
  const [archivo, setArchivo] = useState<File | null>(null)
  const revisar = useMutation({ mutationFn: prepararCargaCiiu, retry: false })
  const aplicar = useMutation({
    mutationFn: aplicarCargaCiiu,
    retry: false,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['catalogos'] }),
  })
  const filas = revisar.data?.filas
  const ocupado = revisar.isPending || aplicar.isPending
  const error = aplicar.error ?? revisar.error

  return (
    <section aria-labelledby={`${entrada}-titulo`} className="space-y-4 rounded-xl border bg-card p-4">
      <h2 id={`${entrada}-titulo`} className="font-semibold text-heading">Importar divisiones CIIU</h2>
      <p className="text-sm text-muted-foreground">
        CSV UTF-8 con Codigo, Descripcion, Seccion, Version, Desde y Hasta. Use fechas AAAA-MM-DD y deje Hasta vacío si es indefinida.
      </p>
      <label className="block text-sm font-medium" htmlFor={entrada}>Archivo CSV</label>
      <Input id={entrada} type="file" accept=".csv,text/csv" disabled={ocupado} onChange={(evento) => {
        setArchivo(evento.target.files?.[0] ?? null)
        revisar.reset()
        aplicar.reset()
      }} />
      <Button type="button" disabled={!archivo || ocupado} onClick={() => {
        if (archivo) {
          aplicar.reset()
          revisar.mutate(archivo)
        }
      }}>
        {revisar.isPending ? 'Revisando…' : 'Revisar archivo'}
      </Button>
      {error && <Aviso tono="error">{toApiError(error).message}</Aviso>}
      {filas && !aplicar.data && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Filas revisadas del archivo CIIU</caption>
              <thead>
                <tr><th>Fila</th><th>Código</th><th>Descripción</th><th>Sección</th><th>Versión</th><th>Desde</th><th>Hasta</th><th>Resultado</th></tr>
              </thead>
              <tbody>
                {filas.map((fila) => (
                  <tr key={fila.fila} className="border-t">
                    <td>{fila.fila}</td><td>{fila.Codigo}</td><td>{fila.Descripcion}</td>
                    <td>{fila.Seccion}</td><td>{fila.Version}</td><td>{fila.Desde}</td><td>{fila.Hasta || 'Indefinida'}</td>
                    <td>{fila.error ? MENSAJES[fila.error] ?? 'Fila no admitida' : 'Lista para aplicar'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button type="button" disabled={ocupado || filas.some((fila) => !!fila.error)} onClick={() => {
            if (revisar.data) aplicar.mutate(revisar.data.idImportacion)
          }}>
            {aplicar.isPending ? 'Aplicando…' : 'Aplicar al catálogo compartido'}
          </Button>
        </>
      )}
      {aplicar.data && <Aviso>Divisiones aplicadas: {aplicar.data.filasAplicadas}.</Aviso>}
    </section>
  )
}
