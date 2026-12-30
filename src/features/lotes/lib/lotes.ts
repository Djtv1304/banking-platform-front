import { aCsv, type ColumnaCsv } from '@/shared/lib'
import type { DefinicionNueva, Fila } from '@/features/lotes/api/lotes.contract'
import { TIPOS_COLUMNA } from '@/features/lotes/api/lotes.contract'

/** Una columna por línea: `nombre:TIPO`, con `?` al final si es opcional */
export function leerColumnas(texto: string): DefinicionNueva['columnas'] | null {
  const columnas: DefinicionNueva['columnas'] = []
  for (const linea of texto.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const partes = /^([A-Za-z_][A-Za-z0-9_]{0,47})(?::([A-Za-z]+))?(\?)?$/.exec(linea)
    const tipo = TIPOS_COLUMNA.find((t) => t === (partes?.[2] ?? 'TEXTO').toUpperCase())
    if (!partes || !tipo) return null
    columnas.push({ nombre: partes[1], tipo, obligatoria: !partes[3] })
  }
  return columnas.length ? columnas : null
}

/** Las rechazadas, con su número, motivo y datos, para corregirlas fuera */
export function csvRechazadas(filas: readonly Fila[]) {
  const rechazadas = filas.filter((f) => f.estado === 'RECHAZADA')
  const nombres = [...new Set(rechazadas.flatMap((f) => Object.keys(f.datos)))]
  const columnas: ColumnaCsv<Fila>[] = [
    { titulo: 'fila', valor: (f) => f.numeroFila },
    { titulo: 'motivo', valor: (f) => f.motivo },
    ...nombres.map((n) => ({ titulo: n, valor: (f: Fila) => String(f.datos[n] ?? '') })),
  ]
  return aCsv(columnas, rechazadas)
}
