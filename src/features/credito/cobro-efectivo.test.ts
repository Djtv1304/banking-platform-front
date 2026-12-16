import { describe, expect, it } from 'vitest'

import { cobroEnEfectivo } from '@/features/credito/cobro-efectivo'

describe('cobro de créditos en efectivo (B26)', () => {
  it('la cuota exige el rol CAJERO, cre-pago y caj-deposito; la cancelación, el rol y cre-pago', () => {
    expect(cobroEnEfectivo(['CAJERO'], ['cre-pago', 'caj-deposito'])).toEqual({ cuota: true, cancelacion: true })
    expect(cobroEnEfectivo(['CAJERO'], ['cre-pago'])).toEqual({ cuota: false, cancelacion: true })
  })

  it('sin cre-pago no se cobra en efectivo aunque tenga caj-deposito', () => {
    expect(cobroEnEfectivo(['CAJERO'], ['caj-deposito'])).toEqual({ cuota: false, cancelacion: false })
  })

  it('otro rol no cobra en efectivo aunque tenga los permisos', () => {
    expect(cobroEnEfectivo(['ASESOR'], ['cre-pago', 'caj-deposito'])).toEqual({ cuota: false, cancelacion: false })
  })
})
