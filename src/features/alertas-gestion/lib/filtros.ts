import {
  CODIGOS_REGLA,
  ESTADOS_ALERTA_GESTION,
  type CodigoRegla,
  type EstadoAlertaGestion,
  type Responsable,
} from '@/features/alertas-gestion/api/alertas-gestion.contract'

export const PAGE_SIZE = 25
export const ANTIGUEDADES = [1, 3, 7, 15, 30] as const

export interface FiltrosAlertas {
  regla: CodigoRegla | ''
  /** Por defecto, las que nadie ha atendido */
  estado: 'abiertas' | 'todas' | EstadoAlertaGestion
  antiguedad: number | null
  mias: boolean
  /** Solo tipo e id: el nombre no va en la dirección */
  responsable: Pick<Responsable, 'tipo' | 'id'> | null
  page: number
}

export interface ParametrosAlertas {
  regla?: CodigoRegla
  estado?: EstadoAlertaGestion
  abiertas?: true
  antiguedadDias?: number
  mias?: true
  idUsuarioResponsable?: number
  idCargoResponsable?: number
  page: number
  pageSize: number
}

const elegido = <T extends string>(valor: string | null, opciones: readonly T[]) => opciones.find((opcion) => opcion === valor)

function leerResponsable(valor: string | null): FiltrosAlertas['responsable'] {
  const partes = /^(usuario|cargo)-([1-9]\d{0,9})$/.exec(valor ?? '')
  if (!partes || Number(partes[2]) > 2_147_483_647) return null
  return { tipo: partes[1] as Responsable['tipo'], id: Number(partes[2]) }
}

/** Lo que no se reconoce en la dirección se ignora. Quien solo ve lo suyo no filtra por responsable. */
export function leerFiltros(url: URLSearchParams, veTodas: boolean): FiltrosAlertas {
  const page = url.get('page') ?? ''
  const responsable = veTodas ? leerResponsable(url.get('responsable')) : null
  return {
    regla: elegido(url.get('regla'), CODIGOS_REGLA) ?? '',
    estado: elegido(url.get('estado'), ['abiertas', 'todas', ...ESTADOS_ALERTA_GESTION] as const) ?? 'abiertas',
    antiguedad: ANTIGUEDADES.find((dias) => String(dias) === url.get('antiguedad')) ?? null,
    mias: veTodas && !responsable && url.get('mias') === '1',
    responsable,
    page: /^[1-9]\d{0,4}$/.test(page) ? Number(page) : 1,
  }
}

/** Solo lleva lo que difiere de los valores por defecto. */
export function escribirFiltros({ regla, estado, antiguedad, mias, responsable, page }: FiltrosAlertas): Record<string, string> {
  return {
    ...(regla ? { regla } : {}),
    ...(estado !== 'abiertas' ? { estado } : {}),
    ...(antiguedad !== null ? { antiguedad: String(antiguedad) } : {}),
    ...(mias ? { mias: '1' } : {}),
    ...(responsable ? { responsable: `${responsable.tipo}-${responsable.id}` } : {}),
    ...(page > 1 ? { page: String(page) } : {}),
  }
}

/** Cambiar un filtro vuelve a la primera página; «Mías» y un responsable concreto se excluyen. */
export function cambiarFiltros(actuales: FiltrosAlertas, cambio: Partial<Omit<FiltrosAlertas, 'page'>>): FiltrosAlertas {
  return {
    ...actuales,
    ...(cambio.mias ? { responsable: null } : {}),
    ...(cambio.responsable ? { mias: false } : {}),
    ...cambio,
    page: 1,
  }
}

export function armarParametros({ regla, estado, antiguedad, mias, responsable, page }: FiltrosAlertas): ParametrosAlertas {
  return {
    ...(regla ? { regla } : {}),
    ...(estado === 'abiertas' ? { abiertas: true } : estado === 'todas' ? {} : { estado }),
    ...(antiguedad !== null ? { antiguedadDias: antiguedad } : {}),
    ...(mias ? { mias: true } : {}),
    ...(responsable?.tipo === 'usuario' ? { idUsuarioResponsable: responsable.id } : {}),
    ...(responsable?.tipo === 'cargo' ? { idCargoResponsable: responsable.id } : {}),
    page,
    pageSize: PAGE_SIZE,
  }
}

export const totalPaginas = (total: number) => Math.max(1, Math.ceil(total / PAGE_SIZE))
