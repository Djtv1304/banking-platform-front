/* Arman los cuerpos de E10-02 y E10-03 a partir de lo escrito; null = falta algo o no es válido. */
import type { NuevaSolicitudEfectivo, SolicitudEfectivo, TerminalAlta, TerminalEdicion } from '@/features/atm/api/atm.contract'

const CODIGO_ATM = /^[A-Za-z0-9]{8}$/
const CODIGO_ADQUIRENTE = /^(\d{11}|[A-Za-z0-9]{5})$/

export type FormularioAlta = Record<'codigoATM' | 'codigoAdquirente' | 'idCanal' | 'fechaInstalacion' | 'idAgencia' | 'ubicacion' | 'numeroSerieATM', string> & {
  tipoTerminal: TerminalAlta['tipoTerminal']
}
export type FormularioEdicion = Record<'ubicacion' | 'numeroSerieATM' | 'codigoAdquirente', string>

export function armarAlta(f: FormularioAlta): TerminalAlta | null {
  if (!CODIGO_ATM.test(f.codigoATM) || !CODIGO_ADQUIRENTE.test(f.codigoAdquirente) || !f.idCanal || !f.fechaInstalacion) return null
  const ubicacion = f.ubicacion.trim()
  const serie = f.numeroSerieATM.trim()
  return {
    codigoATM: f.codigoATM,
    codigoAdquirente: f.codigoAdquirente,
    tipoTerminal: f.tipoTerminal,
    idCanal: Number(f.idCanal),
    fechaInstalacion: f.fechaInstalacion,
    ...(f.idAgencia ? { idAgencia: f.idAgencia } : {}),
    ...(ubicacion ? { ubicacion } : {}),
    ...(serie ? { numeroSerieATM: serie } : {}),
  }
}

/** Piezas por número de gaveta ya pedidas en descargas pendientes de confirmación */
export function piezasEnDescargaPendiente(solicitudes: SolicitudEfectivo[]): Map<number, number> {
  const piezas = new Map<number, number>()
  for (const s of solicitudes) {
    if (s.tipo !== 'Descarga' || s.estado !== 'Pendiente') continue
    for (const g of s.gavetas) piezas.set(g.numeroGaveta, (piezas.get(g.numeroGaveta) ?? 0) + g.cantidad)
  }
  return piezas
}

export function armarEdicion(f: FormularioEdicion): TerminalEdicion | null {
  const adquirente = f.codigoAdquirente.trim()
  if (adquirente && !CODIGO_ADQUIRENTE.test(adquirente)) return null
  const ubicacion = f.ubicacion.trim()
  const serie = f.numeroSerieATM.trim()
  const cuerpo = {
    ...(ubicacion ? { ubicacion } : {}),
    ...(serie ? { numeroSerieATM: serie } : {}),
    ...(adquirente ? { codigoAdquirente: adquirente } : {}),
  }
  return Object.keys(cuerpo).length > 0 ? cuerpo : null
}

export function armarSolicitud(idBoveda: string, piezas: Record<number, string>, observaciones: string): NuevaSolicitudEfectivo | null {
  const escritas = Object.entries(piezas).filter(([, texto]) => texto.trim() !== '' && texto.trim() !== '0')
  if (!idBoveda || escritas.length === 0 || escritas.some(([, texto]) => !/^\d{1,6}$/.test(texto.trim()) || Number(texto) > 100000)) return null
  const nota = observaciones.trim()
  return {
    idBoveda: Number(idBoveda),
    gavetas: escritas.map(([numero, texto]) => ({ numeroGaveta: Number(numero), cantidad: Number(texto) })),
    ...(nota ? { observaciones: nota } : {}),
  }
}
