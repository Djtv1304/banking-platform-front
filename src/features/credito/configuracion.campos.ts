import type { Fila } from '@/features/credito/configuracion.api'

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
  /** Un campo opcional que otra columna vuelve obligatorio */
  exigido?: (fila: Fila) => boolean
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
    { clave: 'montoMaximo', etiqueta: 'Monto máximo que puede aprobar (USD)', tipo: 'decimal', opcional: true, exigido: fila => fila.organo === 'Gerencia' || lleno(fila.sustento) },
    { clave: 'sustento', etiqueta: 'Sustento del monto máximo (estatuto, reglamento o asamblea)', tipo: 'texto', opcional: true, exigido: fila => fila.organo === 'Gerencia' || lleno(fila.montoMaximo) },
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
