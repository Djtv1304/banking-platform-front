import type { Fila } from '@/features/credito/configuracion.api'

/** Mismos controles que Organización y Usuarios */
export const ENTRADA = 'h-11 rounded-xl border-border bg-field px-3 text-base font-normal md:text-base dark:bg-field dark:scheme-dark'
export const LISTA = 'h-11 w-full min-w-0 rounded-xl border border-border bg-field px-3 text-base font-normal text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 dark:scheme-dark'
export const ETIQUETA = 'text-sm font-semibold text-heading'
export const SECCION = 'grid min-w-0 grid-cols-1 gap-4 rounded-2xl border border-border bg-card p-4 sm:p-5'

export const CLASES = {
  tasas: 'Tasas',
  seguros: 'Seguros',
  impuestos: 'Impuestos',
  condiciones: 'Condiciones',
  niveles: 'Niveles de aprobación',
  escalamientos: 'Criterios de escalamiento',
  aprobadores: 'Aprobadores',
  categorias: 'Categorías de riesgo',
  recargos: 'Recargos de mora',
  bandas: 'Bandas de maduración',
}
export type Clase = keyof typeof CLASES
export const POR_SUBPRODUCTO: readonly Clase[] = ['tasas', 'seguros', 'impuestos', 'condiciones']
/** Rigen para toda la cooperativa: no admiten tipo de crédito. */
export const SOLO_GENERAL: readonly Clase[] = ['aprobadores']

/** Clases que deciden quién aprueba: se consultan juntas y enlazan su solicitud */
export const DE_APROBACION: readonly Clase[] = ['niveles', 'escalamientos', 'aprobadores']

export const CRITERIOS: Record<string, string> = {
  RIESGO_ALTO: 'Riesgo alto',
  RIESGO_MEDIO: 'Riesgo medio',
  PEP: 'Persona expuesta políticamente',
  SIN_GARANTIA: 'Sin garantía',
  OFICINA: 'Oficina',
  SUJETO_CUPO: 'Sujeta a cupo',
  VINCULADO: 'Persona vinculada',
}
export const ORGANOS: Record<string, string> = {
  ConsejoAdministracion: 'Consejo de Administración',
  Gerencia: 'Gerencia',
}

const lleno = (valor: unknown) => valor != null && String(valor).trim() !== ''

export type Campo = {
  clave: string
  etiqueta: string
  tipo: 'texto' | 'entero' | 'decimal' | 'opcion' | 'sistemas' | 'booleano' | 'usuario' | 'agencia'
  opciones?: readonly string[]
  /** Texto de cada opción cuando el código no es legible */
  textos?: Record<string, string>
  /** El campo solo aplica a algunas filas; en las demás viaja vacío */
  aplica?: (fila: Fila) => boolean
  opcional?: boolean
  /** Vacío no viaja, en lugar de viajar como null */
  omitirVacio?: boolean
  inicial?: string | boolean
}

const MINIMO_PLAZO: Campo = { clave: 'plazoMinimoMeses', etiqueta: 'Plazo mínimo en meses', tipo: 'entero', inicial: '1' }
const MAXIMO_PLAZO: Campo = { clave: 'plazoMaximoMeses', etiqueta: 'Plazo máximo en meses', tipo: 'entero' }
const RANGO_DIAS: Campo[] = [
  { clave: 'diasDesde', etiqueta: 'Días desde', tipo: 'entero' },
  { clave: 'diasHasta', etiqueta: 'Días hasta', tipo: 'entero', opcional: true },
]
const RUBRO: Campo[] = [
  { clave: 'codigo', etiqueta: 'Código', tipo: 'texto' },
  { clave: 'nombre', etiqueta: 'Nombre', tipo: 'texto' },
  { clave: 'tipoCalculo', etiqueta: 'Cálculo', tipo: 'opcion', opciones: ['Porcentaje', 'Fijo'] },
  { clave: 'valor', etiqueta: 'Valor', tipo: 'decimal' },
  { clave: 'idCuentaContable', etiqueta: 'ID de cuenta contable', tipo: 'entero' },
]

export const CAMPOS: Record<Clase, Campo[]> = {
  tasas: [
    { clave: 'montoMinimo', etiqueta: 'Monto mínimo', tipo: 'decimal', inicial: '0' },
    { clave: 'montoMaximo', etiqueta: 'Monto máximo', tipo: 'decimal', opcional: true },
    MINIMO_PLAZO,
    MAXIMO_PLAZO,
    { clave: 'tasaNominalAnual', etiqueta: 'Tasa nominal anual (0.16 equivale a 16 %)', tipo: 'decimal' },
  ],
  seguros: [
    ...RUBRO,
    { clave: 'montoDesde', etiqueta: 'Monto desde (inclusive)', tipo: 'decimal', opcional: true },
    { clave: 'montoHasta', etiqueta: 'Monto hasta (inclusive)', tipo: 'decimal', opcional: true },
    { clave: 'obligatorio', etiqueta: 'Obligatorio', tipo: 'booleano', inicial: true },
  ],
  impuestos: RUBRO,
  condiciones: [
    MINIMO_PLAZO,
    MAXIMO_PLAZO,
    { clave: 'sistemasAmortizacion', etiqueta: 'Sistemas de amortización', tipo: 'sistemas' },
    { clave: 'diasGraciaMora', etiqueta: 'Días de gracia antes de la mora', tipo: 'entero', inicial: '0' },
    { clave: 'garantePersonal', etiqueta: 'Requisito de garante personal', tipo: 'opcion', opciones: ['NO_EXIGIDO', 'SIEMPRE', 'CONDICIONAL'], opcional: true, inicial: '' },
    { clave: 'garanteMontoDesde', etiqueta: 'Exigir garante desde este monto (USD)', tipo: 'decimal', opcional: true },
    { clave: 'garanteCuotaCapacidadDesde', etiqueta: 'Exigir garante desde este porcentaje de cuota sobre capacidad', tipo: 'decimal', opcional: true },
  ],
  niveles: [
    { clave: 'montoDesde', etiqueta: 'Monto desde (inclusive)', tipo: 'decimal', inicial: '0' },
    { clave: 'montoHasta', etiqueta: 'Monto hasta (inclusive)', tipo: 'decimal', opcional: true },
    { clave: 'nivelJerarquiaMinimo', etiqueta: 'Nivel jerárquico mínimo', tipo: 'entero' },
    { clave: 'aprobacionesRequeridas', etiqueta: 'Firmas conjuntas requeridas', tipo: 'entero', inicial: '1' },
    { clave: 'ponderacionRequerida', etiqueta: 'Ponderación requerida', tipo: 'entero', opcional: true, omitirVacio: true },
  ],
  escalamientos: [
    { clave: 'criterio', etiqueta: 'Criterio', tipo: 'opcion', opciones: Object.keys(CRITERIOS), textos: CRITERIOS },
    { clave: 'idAgencia', etiqueta: 'Oficina del crédito', tipo: 'agencia', opcional: true, inicial: '', aplica: fila => fila.criterio === 'OFICINA' },
    { clave: 'montoDesde', etiqueta: 'Aplicar desde este monto (USD)', tipo: 'decimal', opcional: true },
    { clave: 'nivelJerarquiaMinimo', etiqueta: 'Nivel jerárquico mínimo', tipo: 'entero' },
    { clave: 'aprobacionesRequeridas', etiqueta: 'Firmas conjuntas requeridas', tipo: 'entero', inicial: '1' },
    { clave: 'ponderacionRequerida', etiqueta: 'Ponderación requerida', tipo: 'entero', opcional: true, omitirVacio: true },
  ],
  aprobadores: [
    { clave: 'idUsuario', etiqueta: 'Persona', tipo: 'usuario' },
    { clave: 'nivelJerarquia', etiqueta: 'Nivel del aprobador', tipo: 'entero' },
    { clave: 'ponderacion', etiqueta: 'Ponderación de su firma', tipo: 'entero', inicial: '1' },
    { clave: 'organo', etiqueta: 'Órgano que integra', tipo: 'opcion', opciones: Object.keys(ORGANOS), textos: ORGANOS, opcional: true, inicial: '' },
    { clave: 'montoMaximo', etiqueta: 'Monto máximo que puede aprobar (USD)', tipo: 'decimal', opcional: true },
    { clave: 'sustento', etiqueta: 'Sustento del monto máximo (estatuto, reglamento o asamblea)', tipo: 'texto', opcional: true },
  ],
  categorias: [
    ...RANGO_DIAS,
    { clave: 'categoria', etiqueta: 'Categoría', tipo: 'texto' },
    { clave: 'porcentajeProvision', etiqueta: 'Provisión (%)', tipo: 'decimal' },
  ],
  recargos: [...RANGO_DIAS, { clave: 'recargoSobreTasa', etiqueta: 'Recargo sobre tasa (%)', tipo: 'decimal' }],
  bandas: [
    { clave: 'estadoCartera', etiqueta: 'Estado de cartera', tipo: 'opcion', opciones: ['PorVencer', 'NoDevenga', 'Vencida'] },
    ...RANGO_DIAS,
    { clave: 'nombre', etiqueta: 'Nombre de la banda', tipo: 'texto' },
  ],
}

export function nuevaFila(clase: Clase): Fila {
  return Object.fromEntries(CAMPOS[clase].map(c => [c.clave, c.inicial ?? (c.tipo === 'sistemas' ? [] : c.opciones?.[0] ?? '')]))
}

/** Lo escrito en pantalla con los tipos del contrato; lo que no aplica a la fila viaja vacío. */
export function filasParaEnviar(clase: Clase, filas: Fila[]): Fila[] {
  return filas.map(fila => Object.fromEntries(CAMPOS[clase].map(c => {
    const valor = fila[c.clave]
    if (c.aplica?.(fila) === false || (c.opcional && !lleno(valor))) return [c.clave, c.omitirVacio ? undefined : null]
    if (c.tipo === 'entero' || c.tipo === 'usuario') return [c.clave, Number(valor)]
    if (c.clave === 'sustento') return [c.clave, String(valor).trim()]
    return [c.clave, c.tipo === 'decimal' ? String(valor).replace(',', '.') : valor]
  })))
}
