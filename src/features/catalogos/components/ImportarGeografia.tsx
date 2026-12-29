import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'

import { publicarGeografia, revisarGeografia } from '@/features/catalogos/api/importacion-geografia.api'
import { toApiError } from '@/shared/api'
import { Aviso, Button, Input } from '@/shared/ui'

const mensajes: Record<string, string> = {
  CODIGO_GEOGRAFIA_INVALIDO: 'El código debe tener cuatro dígitos para cantones y seis para parroquias.',
  NOMBRE_GEOGRAFIA_INVALIDO: 'Revisa el nombre de la jurisdicción.',
  EDICION_GEOGRAFIA_INVALIDA: 'La edición debe ser un año de cuatro dígitos.',
  VIGENCIA_GEOGRAFIA_INVALIDA: 'Revisa las fechas de vigencia.',
  CODIGO_GEOGRAFIA_DUPLICADO: 'El código se repite en el archivo.',
  CANTON_GEOGRAFIA_FALTANTE: 'Incluye el cantón al que pertenece la parroquia.',
  CABECERA_GEOGRAFIA_FALTANTE: 'Incluye la cabecera cantonal con el código terminado en 50.',
  EDICION_GEOGRAFIA_NO_POSTERIOR: 'La edición y su vigencia deben ser posteriores a la publicación anterior.',
}

export function ImportarGeografia() {
  const id = useId()
  const cache = useQueryClient()
  const [archivo, setArchivo] = useState<File | null>(null)
  const revisar = useMutation({ mutationFn: revisarGeografia, retry: false })
  const publicar = useMutation({
    mutationFn: publicarGeografia,
    retry: false,
    onSuccess: () => cache.invalidateQueries({ queryKey: ['catalogos'] }),
  })
  const enCurso = revisar.isPending || publicar.isPending
  const error = publicar.error ?? revisar.error
  const revision = revisar.data
  return (
    <section className="grid gap-3 rounded-xl border bg-card p-4" aria-labelledby={`${id}-titulo`}>
      <h2 id={`${id}-titulo`} className="font-semibold text-heading">Importar cantones y parroquias</h2>
      <p className="text-sm text-muted-foreground">
        Usa un CSV UTF-8 con Codigo, Nombre, Edicion, Desde y Hasta. Incluye el cantón y todas
        sus parroquias vigentes en la edición. El periodo nuevo sustituye al anterior para los
        cantones incluidos. Para conservar los ceros iniciales, trata los códigos como texto.
      </p>
      <label htmlFor={id} className="text-sm font-medium">Archivo CSV</label>
      <Input id={id} type="file" accept=".csv,text/csv" disabled={enCurso} onChange={(evento) => {
        setArchivo(evento.currentTarget.files?.[0] ?? null)
        revisar.reset()
        publicar.reset()
      }} />
      <Button className="w-fit" type="button" disabled={!archivo || enCurso} onClick={() => {
        if (archivo) revisar.mutate(archivo)
      }}>{revisar.isPending ? 'Revisando…' : 'Revisar archivo'}</Button>
      {error && <Aviso tono="error">{toApiError(error).message}</Aviso>}
      {revision && !publicar.data && (
        <>
          <div tabIndex={0} className="max-h-72 overflow-auto" aria-label="Filas revisadas">
            <table className="w-full text-left text-sm">
              <thead><tr><th>Fila</th><th>Código</th><th>Nombre</th><th>Resultado</th></tr></thead>
              <tbody>{revision.filas.map((fila) => (
                <tr key={fila.fila} className="border-t">
                  <td>{fila.fila}</td><td>{fila.codigo}</td><td>{fila.nombre}</td>
                  <td>{fila.error ? mensajes[fila.error] ?? 'Fila no admitida' : 'Lista para publicar'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <Button className="w-fit" type="button" disabled={enCurso || revision.filas.some((fila) => !!fila.error)}
            onClick={() => publicar.mutate(revision.idImportacion)}>
            {publicar.isPending ? 'Publicando…' : 'Publicar edición geográfica'}
          </Button>
        </>
      )}
      {publicar.data && <Aviso>Jurisdicciones publicadas: {publicar.data.filasAplicadas}.</Aviso>}
    </section>
  )
}
