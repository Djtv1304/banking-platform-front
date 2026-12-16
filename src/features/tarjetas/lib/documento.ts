export type TipoDocumento = 'C' | 'R' | 'P'

/** Cédula (10 dígitos), RUC (13 dígitos) o pasaporte (5 a 13 alfanuméricos, como acepta el registro de clientes) */
export const TIPOS: Record<TipoDocumento, { etiqueta: string; regex: RegExp; error: string; placeholder: string }> = {
  C: { etiqueta: 'Cédula', regex: /^\d{10}$/, error: 'La cédula tiene 10 dígitos.', placeholder: 'Cédula' },
  R: { etiqueta: 'RUC', regex: /^\d{13}$/, error: 'El RUC tiene 13 dígitos.', placeholder: 'RUC' },
  P: {
    etiqueta: 'Pasaporte',
    regex: /^[A-Z0-9]{5,13}$/,
    error: 'El pasaporte tiene entre 5 y 13 letras o números.',
    placeholder: 'Pasaporte',
  },
}

/** Quita lo que el tipo no admite: solo dígitos en cédula/RUC; letras y números en mayúsculas en pasaporte */
export const limpiarDocumento = (tipo: TipoDocumento, texto: string) =>
  tipo === 'P' ? texto.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 13) : texto.replace(/\D/g, '').slice(0, 13)

export const errorDocumento = (tipo: TipoDocumento, valor: string) =>
  TIPOS[tipo].regex.test(valor) ? undefined : TIPOS[tipo].error
