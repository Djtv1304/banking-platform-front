/** Alcance de un valor de parametro: el backend guarda un IdAgencia por valor (null = global). */
export type ModoAlcance = 'global' | 'matriz' | 'una' | 'varias'
export interface AgenciaOpcion { idAgencia: string; codigo: string; esMatriz: boolean }
export type Destino = string | null

export const MODOS_ALCANCE = [
  { modo: 'global', etiqueta: 'Global', ayuda: 'Aplica a todas las agencias que no tengan un valor propio.' },
  { modo: 'matriz', etiqueta: 'Solo matriz', ayuda: 'Aplica únicamente a la agencia matriz.' },
  { modo: 'una', etiqueta: 'Una agencia', ayuda: 'Aplica a una agencia especifica.' },
  { modo: 'varias', etiqueta: 'Varias agencias', ayuda: 'Registra el mismo valor en cada agencia seleccionada.' },
] as const satisfies readonly { modo: ModoAlcance; etiqueta: string; ayuda: string }[]

export type MensajeAlcance =
  | 'No hay una agencia matriz disponible para tu usuario.'
  | 'Selecciona una agencia.'
  | 'Selecciona al menos una agencia.'

/** Une las agencias permitidas al usuario con el tipo (Matriz/Sucursal) cuando se conoce. */
export function opcionesAgencia(
  permitidas: { idAgencia: string; codigo: string; estado: string }[],
  catalogo: { idAgencia: string; tipoAgencia: string }[] = [],
): AgenciaOpcion[] {
  const tipos = new Map(catalogo.map(a => [a.idAgencia, a.tipoAgencia]))
  return permitidas
    .filter(a => a.estado === 'A' && a.idAgencia !== '000')
    .map(a => ({ idAgencia: a.idAgencia, codigo: a.codigo, esMatriz: tipos.get(a.idAgencia) === 'Matriz' }))
}

/** Agencias de destino segun el modo elegido, o un mensaje de error. */
export function destinosAlcance(modo: ModoAlcance, seleccion: string[], agencias: AgenciaOpcion[]): { destinos: Destino[] } | { error: MensajeAlcance } {
  const validas = new Set(agencias.map(a => a.idAgencia))
  const elegidas = [...new Set(seleccion)].filter(id => validas.has(id))
  switch (modo) {
    case 'global': return { destinos: [null] }
    case 'matriz': {
      const matriz = agencias.filter(a => a.esMatriz).map(a => a.idAgencia)
      return matriz.length ? { destinos: matriz } : { error: 'No hay una agencia matriz disponible para tu usuario.' }
    }
    case 'una': return elegidas.length === 1 ? { destinos: elegidas } : { error: 'Selecciona una agencia.' }
    case 'varias': return elegidas.length ? { destinos: elegidas } : { error: 'Selecciona al menos una agencia.' }
  }
}

export function etiquetaAlcance(idAgencia: string | null, agencias: AgenciaOpcion[] = [], agencia = 'Agencia', matriz = 'Matriz'): string {
  if (idAgencia === null) return 'Global'
  const a = agencias.find(x => x.idAgencia === idAgencia)
  if (!a) return `${agencia} ${idAgencia}`
  return `${agencia} ${a.codigo} (${a.idAgencia})${a.esMatriz ? ` · ${matriz}` : ''}`
}


export function agenciaConsultada(busqueda: URLSearchParams, agenciaOperativa?: string | null) {
  return (busqueda.get('idAgencia') ?? agenciaOperativa) || null
}
