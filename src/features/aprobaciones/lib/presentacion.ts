import { translate, type Message, type MessageValues } from '@/shared/i18n/catalog'
import type { Solicitud } from '@/features/aprobaciones/api/aprobaciones.contract'
import { z } from 'zod'

import { formatCurrency, formatDate } from '@/shared/i18n/formats'
import { etiquetaTipo } from '@/shared/lib/tipos-transaccion'
import { objetivoAutorizacion } from '@/shared/i18n/objetivo-autorizacion'
import { nombreCampo } from '@/shared/ui/comparador-cambios'
import { nombreReporte } from '@/features/reportes'

const tiposObjetivo = {
  PlantillaAsiento: 'Versión de plantilla contable',
  SubProducto: 'Modelo comercial',
  SubProductoCalendario: 'Calendario del modelo comercial',
  CajaFisica: 'Caja física',
  Parametro: 'Parámetro',
  Tarjeta: 'Tarjeta',
  Usuario: 'Usuario',
  Encargo: 'Encargo temporal',
  MatrizOficina: 'Matriz de actividades',
  PlantillaAviso: 'Versión de plantilla de aviso',
  AutorizacionOperacion: 'Autorización de operación',
  OperacionTerceros: 'Operación con terceros',
  UsuarioRoles: 'Roles de usuario',
  AltaUsuario: 'Alta de usuario',
  Absorcion: 'Absorción de entidad',
  ClienteFusion: 'Unión de fichas',
  'E201.PlanCorte': 'Corte contable',
  Directorio: 'Directorio de usuarios',
  Personal: 'Excepción temporal de MFA',
  Exportacion: 'Exportación de datos',
} as const satisfies Record<string, Message>

/** Nombre de cada operación que pasa por aprobación; el historial y los indicadores solo reciben el código */
const operaciones = {
  'ATM-CUADRE-REINGRESO': 'Reingreso de cuadre de ATM',
  'AUD-REGLA-ALERTA': 'Cambiar reglas de alerta',
  'CLI-DOCUMENTO': 'Cambiar documento principal',
  'CLI-EDITAR': 'Cambios sensibles del cliente',
  'CLI-ESTADO': 'Bloquear, desbloquear o eliminar un cliente',
  'CLI-FUSION': 'Unir dos fichas de un cliente',
  'CLI-REEVALUAR-RIESGO': 'Reabrir la evaluación de riesgo de un cliente',
  'CLI-REINCORPORAR': 'Reincorporar un cliente eliminado',
  'CLI-RIESGO': 'Evaluación de riesgo PEP, alta o rechazada',
  'CON-ASIENTO-MANUAL': 'Contabilizar asiento manual',
  'CON-ASIENTO-REVERSO': 'Reversar asiento manual',
  'CON-CIERRE-MENSUAL': 'Cerrar mes contable',
  // Herramienta retirada: solo nombra las solicitudes históricas
  'CON-CORTE-E201': 'Corte contable',
  'CON-MAPEO': 'Asignar cuentas contables a productos',
  'CON-PLANTILLA': 'Programar plantilla contable',
  'CON-RED-LIQUIDAR': 'Aplicar liquidación de red de pago',
  'CRE-CONFIGURACION': 'Programar configuración de crédito',
  'CRE-REVERSO': 'Reversar desembolso',
  'CTA-CERRAR': 'Cierre de cuenta',
  'CTA-ESTADO': 'Desbloquear cuenta',
  'CTA-LIBERACION': 'Liberar saldo retenido',
  'CTA-LIQ-INTERES': 'Liquidar intereses antes del cierre',
  'CTA-LIQUIDAR-APORTES': 'Liquidar certificados de aportación',
  'CTA-RETENCION': 'Retener saldo',
  'CTA-SUBPRODUCTO': 'Cambiar subproducto de cuenta',
  'NOT-PLANTILLA': 'Aprobar una plantilla de avisos',
  'NOT-REGLA-NEGOCIO': 'Cambiar reglas de alertas de negocio',
  'ORG-AGENCIA-EDITAR': 'Cambios sensibles de agencias',
  'ORG-ENCARGO': 'Registrar un encargo temporal',
  'PAR-ABSORCION': 'Absorber otra entidad',
  'PAR-CANCELAR': 'Cancelar valores programados de parámetros',
  'PAR-COMISION': 'Programar tarifa de comisión',
  'PAR-EDITAR': 'Programar valores de parámetros',
  'PRD-CONDICION': 'Programar condiciones, cupos y restricciones',
  'PRD-ESTADO': 'Cambiar estado de productos',
  'PRD-NUMERACION': 'Definir numeración de cuentas',
  'RET-EJECUTAR': 'Pagar retención por orden judicial',
  'SEG-ADMIN-ALTA': 'Crear un usuario Administrador',
  'SEG-ADMIN-ROL': 'Otorgar el rol Administrador',
  'SEG-DIRECTORIO': 'Cambio del directorio corporativo',
  'SEG-EXPORTAR': 'Autorizar exportación masiva',
  'SEG-MFA-EXCEPCION': 'Excepción temporal de segundo factor',
  'SEG-USUARIO-ALTA': 'Alta privilegiada de usuario',
  'SEG-USUARIO-ROLES': 'Cambiar roles de un usuario',
  'TAR-SOLICITAR': 'Solicitud de tarjeta de débito',
  'TRX-REVERSAR': 'Reverso de transacción',
} as const satisfies Record<string, Message>

export function etiquetaOperacion(codigo: string, t: (mensaje: Message) => string) {
  return Object.hasOwn(operaciones, codigo) ? t(operaciones[codigo as keyof typeof operaciones]) : codigo
}

export function etiquetaObjetivo(codigo: string, t: (mensaje: Message) => string) {
  return Object.hasOwn(tiposObjetivo, codigo) ? t(tiposObjetivo[codigo as keyof typeof tiposObjetivo]) : codigo
}

/** El identificador del objetivo en palabras del negocio cuando es un código interno */
export function idLegible(tipoObjetivo: string, idObjetivo: string, t: (mensaje: Message, valores?: MessageValues) => string, persona?: { nombre: string; username: string } | null) {
  if (tipoObjetivo === 'AltaUsuario') return persona ? `${persona.nombre} (${persona.username})` : t('Usuario nuevo')
  if (tipoObjetivo === 'Directorio') {
    // SEG-I04 · Un cambio o una baja llevan el número del usuario; un alta, la huella de su correo
    if (/^\d+$/.test(idObjetivo)) return t('Roles, vigencia o baja del usuario #{id}', { id: idObjetivo })
    return persona ? `${t('Alta de usuario')} · ${persona.nombre} (${persona.username})` : t('Alta de usuario')
  }
  if (tipoObjetivo === 'Personal') return t('Usuario #{id}', { id: idObjetivo })
  if (tipoObjetivo === 'ClienteFusion') return t('cliente #{id}', { id: idObjetivo })
  // La solicitud solo trae el número del registro, no el nombre de la entidad absorbida
  if (tipoObjetivo === 'Absorcion') return t('registro n.º {id}', { id: idObjetivo })
  return tipoObjetivo === 'AutorizacionOperacion' ? objetivoAutorizacion(idObjetivo, t) : idObjetivo
}

/** «Tipo: objetivo» para los listados. El de una exportación es una huella técnica: se consulta en el detalle */
export function objetivoLegible(s: Pick<Solicitud, 'tipoObjetivo' | 'idObjetivo'> & Partial<Pick<Solicitud, 'persona'>>, t: (mensaje: Message, valores?: MessageValues) => string, separador = ': ') {
  const etiqueta = etiquetaObjetivo(s.tipoObjetivo, t)
  return s.tipoObjetivo === 'Exportacion' ? etiqueta : `${etiqueta}${separador}${idLegible(s.tipoObjetivo, s.idObjetivo, t, s.persona)}`
}

const recursosExportacion = {
  'bitacora-auditoria': 'Bitácora de auditoría',
  'libro-diario': 'Libro diario',
  'parametros-historial': 'Historial de parámetros',
  agencias: 'Agencias',
  aprobaciones: 'Aprobaciones',
  clientes: 'Clientes',
  usuarios: 'Usuarios',
} as const satisfies Record<string, Message>

/** Nombre de lo que se exporta; un recurso desconocido se muestra con su código */
export function recursoExportacion(recurso: string, t: (mensaje: Message, valores?: MessageValues) => string) {
  if (Object.hasOwn(recursosExportacion, recurso)) return t(recursosExportacion[recurso as keyof typeof recursosExportacion])
  const cuenta = /^libro-mayor-(.+)$/.exec(recurso)?.[1]
  if (cuenta) return `${t('Libro mayor')} ${cuenta}`
  const lote = /^tib-(.+)$/.exec(recurso)?.[1]
  if (lote) return `${t('Interbancarias')} #${lote}`
  const reporte = nombreReporte(recurso)
  return reporte ? t(reporte) : recurso
}

export const esExportacion = (s: Pick<Solicitud, 'codigoTransaccion' | 'tipoObjetivo'>) =>
  s.codigoTransaccion === 'SEG-EXPORTAR' && s.tipoObjetivo === 'Exportacion'

/** «Exportación de datos · Bitácora de auditoría · CSV»; el tipo sólo viaja en el detalle */
export function objetivoExportacion(despues: Record<string, unknown>, t: (mensaje: Message, valores?: MessageValues) => string) {
  const recurso = typeof despues.recurso === 'string' ? recursoExportacion(despues.recurso, t) : null
  const formato = typeof despues.formato === 'string' ? despues.formato.toUpperCase() : null
  return [t('Exportación de datos'), recurso, formato].filter(Boolean).join(' · ')
}

const camposExportacion = {
  recurso: 'Tipo de exportación',
  formato: 'Formato',
  filas: 'Filas',
  acumulado: 'Filas exportadas recientemente',
  huella: 'Huella del contenido',
  idObjetivo: 'Identificador técnico',
} as const satisfies Record<string, Message>

/** Todo lo que registró la solicitud, con su identificador al final; la huella sólo se repite si no coincide con él */
export function datosExportacion(s: Pick<Solicitud, 'idObjetivo'> & { despues: Record<string, unknown> }, t: (mensaje: Message, valores?: MessageValues) => string) {
  return [...Object.entries(s.despues).filter(([clave, valor]) => clave !== 'huella' || valor !== s.idObjetivo), ['idObjetivo', s.idObjetivo] as const]
    .map(([clave, valor]) => ({
      clave,
      etiqueta: Object.hasOwn(camposExportacion, clave) ? t(camposExportacion[clave as keyof typeof camposExportacion]) : nombreCampo(clave),
      valor: clave === 'recurso' && typeof valor === 'string' ? recursoExportacion(valor, t) : valor,
    }))
}

export function responsable(s: Solicitud['solicitante']) { return `${s.nombre ?? s.sujeto}${s.idInterno != null ? `(${s.idInterno})` : ''}` }

const camposParametro: Record<string, string> = {
  cancelado: 'Valor programado',
  anterior: 'Valor anterior',
  estado: 'Estado',
  vigenciaHasta: 'Fin de vigencia',
  limiteEfectivoCaja: 'Límite máximo de efectivo',
}

export const presentacionCancelacionParametro = {
  campo: (clave: string) => camposParametro[clave] ?? nombreCampo(clave),
  valor: (clave: string, valor: string) => clave === 'estado' ? ({ A: 'Activo', C: 'Cancelado' }[valor]) : undefined,
}

const camposAviso = {
  evento: 'Evento',
  canal: 'Canal',
  tipoCliente: 'Tipo de cliente',
  version: 'Versión',
  asunto: 'Asunto del aviso',
  cuerpo: 'Texto del aviso',
  adjuntos: 'Archivos adjuntos',
  vigenciaDesde: 'Vigencia desde',
  vigenciaHasta: 'Vigencia hasta',
} as const satisfies Record<string, Message>

/** NOT-I02 · Quien aprueba compara el texto vigente con el propuesto. */
export const presentacionPlantillaAviso = (t: (mensaje: Message) => string) => ({
  campo: (clave: string) => Object.hasOwn(camposAviso, clave) ? t(camposAviso[clave as keyof typeof camposAviso]) : nombreCampo(clave),
})

/** PAR-I09 · El corte de una absorción. `socios` es la clave de las solicitudes ya creadas. */
const camposAbsorcion = {
  estado: 'Estado',
  clientes: 'Clientes',
  socios: 'Clientes',
  cuentas: 'Cuentas',
  totalCuentas: 'Saldo total de las cuentas',
  totalDebito: 'Total deudor del balance',
} as const satisfies Record<string, Message>
const estadosAbsorcion = { SIMULADA: 'Simulada', CONFIRMADA: 'Confirmada' } as const satisfies Record<string, Message>

export const presentacionAbsorcion = (t: (mensaje: Message) => string) => ({
  campo: (clave: string) => Object.hasOwn(camposAbsorcion, clave) ? t(camposAbsorcion[clave as keyof typeof camposAbsorcion]) : nombreCampo(clave),
  valor: (clave: string, valor: string) => {
    if (clave === 'estado') return Object.hasOwn(estadosAbsorcion, valor) ? t(estadosAbsorcion[valor as keyof typeof estadosAbsorcion]) : undefined
    return clave.startsWith('total') && /^\d+(\.\d+)?$/.test(valor) ? formatCurrency('es', Number(valor), 'USD') : undefined
  },
})

/** Abre la plantilla de la solicitud, con sus adjuntos y su historial. */
export function rutaPlantillaAviso(datos: Record<string, unknown>): string {
  const elegidos = ['evento', 'canal', 'tipoCliente'].flatMap((k) => typeof datos[k] === 'string' ? [[k, datos[k]]] : [])
  return `/notificaciones/plantillas?${new URLSearchParams(elegidos as string[][])}`
}

export const presentacionLimiteEfectivo = {
  campo: presentacionCancelacionParametro.campo,
  valor: (clave: string, valor: string) => clave === 'limiteEfectivoCaja' && /^\d+(\.\d+)?$/.test(valor)
    ? formatCurrency('es', Number(valor), 'USD') : undefined,
}

export function valorProgramadoCancelacion(antes: Record<string, unknown>) {
  const valor = antes.cancelado
  if (!valor || typeof valor !== 'object' || !('valor' in valor) || typeof valor.valor !== 'string') return null
  const fecha = 'vigenciaDesde' in valor && typeof valor.vigenciaDesde === 'string' ? valor.vigenciaDesde : null
  return { valor: valor.valor, fecha }
}

/** E1-11 · PAR-EDITAR sobre LimiteOperacion: antes es el límite vigente (vacío en un alta) y después, el propuesto */
const camposLimiteOperacion: Record<string, string> = {
  idLimiteOperacion: 'Límite',
  codigoTipoTransaccion: 'Tipo de transacción',
  idCanal: 'Canal',
  grupoId: 'Grupo',
  idAgencia: 'Agencia',
  montoRequiereAprobacion: 'Pide aprobación desde',
  montoMaximoOperacion: 'Máximo por operación',
  montoMaximoDiario: 'Máximo diario',
  vigenciaDesde: 'Vigente desde',
  vigenciaHasta: 'Vigente hasta',
  estado: 'Estado',
}
const MONTOS_LIMITE = new Set(['montoRequiereAprobacion', 'montoMaximoOperacion', 'montoMaximoDiario'])

export const presentacionLimiteOperacion = {
  campo: (clave: string) => camposLimiteOperacion[clave] ?? nombreCampo(clave),
  valor: (clave: string, valor: string) => MONTOS_LIMITE.has(clave) && /^\d+(\.\d+)?$/.test(valor)
    ? formatCurrency('es', Number(valor), 'USD') : undefined,
}

export const esLimiteOperacion = (s: Pick<Solicitud, 'codigoTransaccion' | 'tipoObjetivo'>) =>
  s.codigoTransaccion === 'PAR-EDITAR' && s.tipoObjetivo === 'LimiteOperacion'

/** «Límite operativo · Retiro · canal 1 · agencia 001»; el id del objetivo es un hash del alcance y no se muestra */
const enEspanol = (key: Message, values?: MessageValues) => translate('es', key, values)

export function objetivoLimiteOperacion(despues: Record<string, unknown>, nuevo: boolean, t = enEspanol) {
  const tipo = typeof despues.codigoTipoTransaccion === 'string' ? despues.codigoTipoTransaccion.replaceAll('_', ' ') : null
  const canal = typeof despues.idCanal === 'number' ? t('canal {id}', { id: despues.idCanal }) : null
  const alcance = typeof despues.idAgencia === 'string' ? t('agencia {id}', { id: despues.idAgencia }) : t('global')
  return [nuevo ? t('Nuevo límite operativo') : t('Cambio de límite operativo'), tipo, canal, alcance].filter(Boolean).join(' · ')
}

/**
 * E7-08 · TRX-REVERSAR congela el estado de la original y la jornada de quien pidió el reverso. Desde
 * fix/reverso-detalle-aprobador, `despues` trae además el motivo, la operación original, su comprobante, el monto y
 * el desglose; las solicitudes anteriores no los traen. No incluye datos del cliente.
 */
const MONTO = /^\d+(\.\d+)?$/
const FECHA = /^\d{4}-\d{2}-\d{2}$/
const camposReverso: Record<string, string> = {
  estado: 'Estado de la transacción',
  jornadaSolicitante: 'Jornada de caja de quien lo solicita',
  motivo: 'Motivo del reverso',
  tipoTransaccion: 'Operación que se reversa',
  numeroComprobante: 'Comprobante original',
  monto: 'Monto',
  fechaValor: 'Fecha valor',
  ajusteInteres: 'Ajuste de interés',
}

export const presentacionReverso = {
  campo: (clave: string) => camposReverso[clave] ?? nombreCampo(clave),
  valor: (clave: string, valor: string) => {
    if (clave === 'tipoTransaccion') return etiquetaTipo(valor)
    if (clave === 'fechaValor') return FECHA.test(valor) ? formatDate('es', valor) : undefined
    const importe = clave === 'ajusteInteres' ? valor.replace(/^-/, '') : clave === 'monto' ? valor : ''
    return MONTO.test(importe) ? formatCurrency('es', Number(valor), 'USD') : undefined
  },
}

const piezaReverso = z.object({ idDenominacion: z.number().int(), valor: z.string().regex(MONTO), cantidad: z.number().int().positive() })

/**
 * El desglose del reverso listo para mostrar, y el `despues` sin él (va en su propia tabla); null si la solicitud no
 * trae desglose (transferencia o solicitud anterior). Un desglose que no se puede leer no se oculta: queda en el
 * comparador tal como llegó.
 */
export function desgloseReverso(despues: Record<string, unknown>) {
  const leido = z.array(piezaReverso).min(1).safeParse(despues.desglose)
  if (!leido.success) return null
  const resto = Object.fromEntries(Object.entries(despues).filter(([clave]) => clave !== 'desglose'))
  const centavos = (valor: string) => Math.round(Number(valor) * 100)
  const filas = leido.data.map(({ idDenominacion, valor, cantidad }) => ({
    clave: idDenominacion,
    denominacion: formatCurrency('es', Number(valor), 'USD'),
    piezas: String(cantidad),
    subtotal: formatCurrency('es', (centavos(valor) * cantidad) / 100, 'USD'),
  }))
  const total = leido.data.reduce((suma, { valor, cantidad }) => suma + centavos(valor) * cantidad, 0) / 100
  return { filas, total: formatCurrency('es', total, 'USD'), resto }
}

/** Las solicitudes de reverso creadas antes del cambio no traen el motivo */
export const reversoSinDetalle = (despues: Record<string, unknown>) => !('motivo' in despues)

export const esReversoTransaccion = (s: Pick<Solicitud, 'codigoTransaccion' | 'tipoObjetivo'>) =>
  s.codigoTransaccion === 'TRX-REVERSAR' && s.tipoObjetivo === 'Transaccion'

/** E7-16 · RET-EJECUTAR congela el abono y el remanente; el objetivo es «cuenta:retención». */
const camposPagoJudicial: Record<string, string> = {
  estado: 'Estado de la retención',
  monto: 'Monto del abono',
  remanente: 'Remanente retenido',
  montoPagado: 'Acumulado pagado',
  montoLiberado: 'Importe por liberar',
  referenciaJudicial: 'Referencia de la orden judicial',
  pendienteOrden: 'Pendiente de la orden',
  idCuentaDestino: 'Cuenta de destino (ID)',
  idClienteBeneficiario: 'Beneficiario (ID)',
  evidenciaSha256: 'Huella SHA-256 de la instrucción',
}
const importesPagoJudicial = ['monto', 'remanente', 'montoPagado', 'montoLiberado', 'pendienteOrden']
const ESTADOS_RETENCION: Record<string, string> = { Activa: 'Activa', Ejecutada: 'Pagada por orden judicial' }

export const presentacionPagoJudicial = {
  campo: (clave: string) => camposPagoJudicial[clave] ?? nombreCampo(clave),
  valor: (clave: string, valor: string) => importesPagoJudicial.includes(clave) && /^\d+(\.\d+)?$/.test(valor)
    ? formatCurrency('es', Number(valor), 'USD')
    : clave === 'estado' ? ESTADOS_RETENCION[valor] : undefined,
}

export const presentacionLevantamientoJudicial = {
  ...presentacionPagoJudicial,
  campo: (clave: string) => clave === 'evidenciaSha256' ? 'Huella SHA-256 del levantamiento' : presentacionPagoJudicial.campo(clave),
}

export const esPagoJudicial = (s: Pick<Solicitud, 'codigoTransaccion' | 'tipoObjetivo'>) =>
  s.codigoTransaccion === 'RET-EJECUTAR' && s.tipoObjetivo === 'Retencion'

export function objetivoPagoJudicial(idObjetivo: string, t = enEspanol) {
  const [cuenta, retencion] = idObjetivo.split(':')
  return retencion ? t('Pago judicial de la retención {retencion} de la cuenta {cuenta}', { retencion, cuenta }) : t('Pago judicial de la retención {retencion}', { retencion: idObjetivo })
}
