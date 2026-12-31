import { useState } from 'react'

import { CampoBusqueda } from '@/features/credito/CampoBusqueda'
import { nombreCompleto, useUsuario, useUsuarios } from '@/features/usuarios'
import { useTranslate } from '@/shared/i18n/use-translate'

/** Busca entre los usuarios activos. `yaElegidas` se muestran, pero no se pueden repetir. */
export function SelectorAprobador({ etiqueta, valor, cambiar, yaElegidas }: {
  etiqueta: string
  valor: string
  cambiar: (valor: string) => void
  yaElegidas: ReadonlySet<string>
}) {
  const t = useTranslate()
  const [q, consultar] = useState<string | null>(null)
  const lista = useUsuarios({ page: '1', pageSize: '20', estado: 'Activo', ...(q ? { q } : {}) }, q !== null)
  const guardada = useUsuario(valor ? Number(valor) : null, true)
  const personas = (lista.data?.items ?? []).map(u => {
    const id = String(u.idUsuario)
    return { valor: id, nombre: nombreCompleto(u), detalle: yaElegidas.has(id) ? t('Ya está en la lista') : u.username, deshabilitada: yaElegidas.has(id) }
  })
  const elegida = valor ? personas.find(p => p.valor === valor)?.nombre ?? (guardada.data ? nombreCompleto(guardada.data) : t('Usuario #{id}', { id: valor })) : ''

  return <CampoBusqueda etiqueta={etiqueta} marcador={t('Buscar por nombre o usuario')} ayuda={t('Busca por nombre o usuario y elige un resultado.')}
    textoBuscando={t('Buscando personas…')} valor={valor} elegida={elegida} q={q} consultar={consultar} opciones={personas}
    cargando={lista.isPending || lista.isPlaceholderData} error={lista.error}
    aviso={!!lista.data && lista.data.total > personas.length && t('Hay más personas: busca por nombre.')}
    elegir={persona => cambiar(persona.valor)} />
}
