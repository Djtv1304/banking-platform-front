import type { Language } from '@/shared/i18n/language-store'

// Seeded values from migration 202611291000_productos_grupos.up.sql.
// Compare each field independently so edited values remain untouched.
const grupos: Record<string, { nombre: readonly [string, string]; descripcion: readonly [string, string] }> = {
  CTA: { nombre: ['Cuentas', 'Accounts'], descripcion: ['Cuentas de ahorro y corrientes.', 'Savings and current accounts.'] },
  TAR: { nombre: ['Tarjetas', 'Cards'], descripcion: ['Tarjetas de débito y de crédito.', 'Debit and credit cards.'] },
  CRE: { nombre: ['Créditos', 'Loans'], descripcion: ['Créditos hipotecarios, de consumo y otros.', 'Mortgage, consumer and other loans.'] },
  INV: { nombre: ['Inversiones', 'Investments'], descripcion: ['Depósitos a plazo fijo.', 'Fixed-term deposits.'] },
}

export function translateBaseProductGroupValue(language: Language, codigo: string, field: 'nombre' | 'descripcion', value: string): string {
  const seeded = grupos[codigo]?.[field]
  return language === 'en' && seeded?.[0] === value ? seeded[1] : value
}
