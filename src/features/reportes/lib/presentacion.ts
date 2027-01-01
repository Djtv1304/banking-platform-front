import { translate, type Message } from '@/shared/i18n/catalog'
import type { Language } from '@/shared/i18n/language-store'
import type { ReporteCatalogo } from '@/features/reportes/api/reportes.contract'

// Backend/app/modules/reportes y migrations/cooperativa: coincidencia exacta de reporte, campo y original.
// Nunca usar el texto API como clave de traducción.
type Campos = Readonly<Record<string, Message>>
type Definicion = { nombre: Message; modulo: Message; filtros: Campos; columnas: Campos }
const originales: Readonly<Record<string, Definicion>> = {
  'CTA-01': {
    nombre: 'Estado de cuenta', modulo: 'cuentas',
    filtros: {
      cuenta: 'Cuenta',
      desde: 'Desde',
      hasta: 'Hasta',
    },
    columnas: {
      fecha: 'Fecha',
      comprobante: 'Comprobante',
      descripcion: 'Descripción',
      debito: 'Débito',
      credito: 'Crédito',
      saldo: 'Saldo',
    },
  },
  'CTA-02': {
    nombre: 'Saldos inmovilizados', modulo: 'cuentas',
    filtros: {
      corte: 'Fecha de corte',
    },
    columnas: {
      cuenta: 'Cuenta',
      cliente: 'Cliente',
      identificacion: 'Identificación',
      agencia: 'Agencia',
      ultimoMovimiento: 'Último movimiento',
      aniosSinMovimiento: 'Años sin movimiento',
      saldo: 'Saldo',
      tramo: 'Tramo',
    },
  },
  'CAJ-01': {
    nombre: 'Parte diario de caja', modulo: 'caja',
    filtros: {
      fecha: 'Fecha contable',
      agencia: 'Agencia',
    },
    columnas: {
      tipo: 'Tipo',
      agencia: 'Agencia',
      idJornada: 'Jornada',
      caja: 'Caja / Bóveda',
      cajero: 'Cajero',
      estado: 'Estado',
      apertura: 'Apertura',
      dotaciones: 'Dotaciones',
      depositos: 'Depósitos',
      retiros: 'Retiros',
      pagos: 'Pagos',
      devoluciones: 'Devoluciones',
      teorico: 'Efectivo teórico',
      contado: 'Efectivo contado',
      diferencia: 'Diferencia',
      autorizadoPor: 'Autorizado por',
      bovedaInicio: 'Bóveda inicio',
      bovedaFin: 'Bóveda fin',
    },
  },
  'TRX-01': {
    nombre: 'Listado de transacciones', modulo: 'transacciones',
    filtros: {
      desde: 'Desde',
      hasta: 'Hasta',
      agencia: 'Agencia',
      cajero: 'Cajero',
      canal: 'Canal',
      tipo: 'Tipo',
      estado: 'Estado',
    },
    columnas: {
      seccion: 'Sección',
      fechaContable: 'Fecha contable',
      fechaHora: 'Fecha y hora',
      agencia: 'Agencia',
      canal: 'Canal',
      cajero: 'Cajero',
      tipo: 'Tipo',
      tipoOperacion: 'Operación',
      estado: 'Estado',
      comprobante: 'Comprobante',
      cuenta: 'Cuenta',
      codigoRespuesta: 'Respuesta',
      monto: 'Monto',
      cantidad: 'Cantidad',
      rechazadas: 'Rechazadas',
      totalTipo: 'Total por tipo',
      totalContable: 'Total contable',
      diferenciaContable: 'Diferencia contable',
    },
  },
  'CRE-01': {
    nombre: 'Cartera de créditos', modulo: 'Créditos',
    filtros: {
      corte: 'Fecha contable cerrada',
      agencia: 'Agencia',
      estado: 'Estado contable',
      asesor: 'Identificador del asesor',
      mora_desde: 'Días de mora desde',
      mora_hasta: 'Días de mora hasta',
    },
    columnas: {
      agencia: 'Agencia',
      estado: 'Estado contable',
      tipo_fila: 'Detalle',
      credito: 'Crédito',
      asesor: 'Asesor',
      dias_mora: 'Días de mora',
      capital: 'Capital pendiente',
      subtotal: 'Subtotal por agencia y estado',
    },
  },
  'CON-01': {
    nombre: 'Balance de comprobación', modulo: 'contabilidad',
    filtros: {
      desde: 'Desde',
      hasta: 'Hasta',
      nivel: 'Nivel',
      agencia: 'Agencia',
    },
    columnas: {
      codigo: 'Código',
      cuenta: 'Cuenta',
      saldoInicial: 'Saldo inicial',
      debitos: 'Débitos',
      creditos: 'Créditos',
      saldoFinal: 'Saldo final',
      estado: 'Estado',
    },
  },
  'CON-02': {
    nombre: 'Conciliación de efectivo y asientos', modulo: 'contabilidad',
    filtros: {
      agencia: 'Agencia',
    },
    columnas: {
      seccion: 'Sección',
      agencia: 'Agencia',
      custodio: 'Custodio',
      referencia: 'Referencia',
      contable: 'Contable',
      fisico: 'Físico',
      diferencia: 'Diferencia',
    },
  },
  'SIS-01': {
    nombre: 'Ejecución de tareas programadas', modulo: 'sistema',
    filtros: {
      desde: 'Desde',
      hasta: 'Hasta',
      codigo: 'Tarea',
      resultado: 'Resultado',
    },
    columnas: {
      idEjecucion: 'Ejecución',
      codigo: 'Código',
      modulo: 'Módulo',
      resultado: 'Resultado',
      inicioUtc: 'Inicio UTC',
      finUtc: 'Fin UTC',
      procesados: 'Procesados',
      modificados: 'Modificados',
      codigoError: 'Código error',
      ejecutadaPor: 'Ejecutada por',
      motivo: 'Motivo',
    },
  },
  'APR-01': {
    nombre: 'Historial y antigüedad de aprobaciones', modulo: 'aprobaciones',
    filtros: {
      desde: 'Desde',
      hasta: 'Hasta',
      estado: 'Estado',
      operacion: 'Operación',
      agencia: 'Agencia',
    },
    columnas: {
      idSolicitud: 'Solicitud',
      operacion: 'Operación',
      estado: 'Estado',
      agencia: 'Agencia',
      solicitante: 'Solicitante',
      aprobador: 'Aprobador',
      fechaSolicitud: 'Fecha solicitud',
      fechaResolucion: 'Fecha resolución',
      antiguedadDias: 'Antigüedad (días)',
      vencida: 'Vencida',
      resultadoEjecucion: 'Resultado ejecución',
    },
  },
}

const opciones: Readonly<Record<string, readonly Message[]>> = {
  'SIS-01:resultado': ['Exitoso', 'Parcial', 'Fallido'],
  'APR-01:estado': ['Pendiente', 'Aprobada', 'Ejecutada', 'Rechazada', 'Cancelada', 'Fallida'],
  'CRE-01:estado': ['Por vencer', 'Vencida', 'No devenga'],
}

/** Nombre de un reporte del sistema por su código; los demás no tienen traducción propia */
export function nombreReporte(codigo: string): Message | undefined {
  return Object.hasOwn(originales, codigo) ? originales[codigo].nombre : undefined
}

export function textoOpcion(idioma: Language, codigo: string, nombre: string, valor: string) {
  const original = opciones[`${codigo}:${nombre}`]?.find(opcion => opcion === valor)
  return original ? translate(idioma, original) : valor
}

function etiqueta(idioma: Language, campos: Campos, clave: string, valor: string) {
  return Object.hasOwn(campos, clave) && campos[clave] === valor ? translate(idioma, campos[clave]) : valor
}

/** Copia solo para presentación. Los filtros originales siguen validando y construyendo el payload. */
export function presentarReporte(idioma: Language, reporte: ReporteCatalogo) {
  if (idioma === 'es' || !Object.hasOwn(originales, reporte.codigo)) return reporte
  const base = originales[reporte.codigo]
  return {
    ...reporte,
    nombre: base.nombre === reporte.nombre ? translate(idioma, base.nombre) : reporte.nombre,
    modulo: base.modulo === reporte.modulo ? translate(idioma, base.modulo) : reporte.modulo,
    filtros: reporte.filtros.map(filtro => ({
      ...filtro,
      etiqueta: etiqueta(idioma, base.filtros, filtro.nombre, filtro.etiqueta),
    })),
    columnas: reporte.columnas.map(columna => ({
      ...columna,
      titulo: etiqueta(idioma, base.columnas, columna.clave, columna.titulo),
    })),
  }
}
