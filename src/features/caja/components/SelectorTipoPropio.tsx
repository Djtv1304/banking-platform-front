import type { TipoPropioCuenta } from '@/features/caja/api/tipos-propios.contract'
import { Campo, SelectCampo } from '@/features/caja/components/OperacionVentanilla'
import { useTiposPropiosCuenta } from '@/features/caja/hooks/useCaja'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso } from '@/shared/ui'

const NORMAL = { Deposito: 'Depósito', Retiro: 'Retiro' } as const

interface Props {
  id: string
  idCuenta: number
  base: TipoPropioCuenta['tipoBase']
  valor: string
  alCambiar: (codigo: string) => void
}

/** PAR-I04 · Solo aparece si la cuenta admite algún tipo propio; sin elegir, la operación es la normal */
export function SelectorTipoPropio({ id, idCuenta, base, valor, alCambiar }: Props) {
  const t = useTranslate()
  const consulta = useTiposPropiosCuenta(idCuenta)
  if (consulta.isError && !consulta.data) return <Aviso>{t('No pudimos consultar los tipos de transacción de tu cooperativa. Puedes registrar la operación normal.')}</Aviso>
  const tipos = consulta.data?.filter((tipo) => tipo.tipoBase === base) ?? []
  // Un tipo elegido que dejó de estar sigue a la vista: nunca se envía algo que la pantalla no muestra
  if (valor && !tipos.some((tipo) => tipo.codigo === valor)) tipos.push({ codigo: valor, nombre: valor, tipoBase: base })
  if (!tipos.length) return null
  return (
    <Campo id={id} etiqueta={t('Tipo de transacción')}>
      <SelectCampo id={id} value={valor} onChange={(evento) => alCambiar(evento.target.value)}>
        <option value="">{t(NORMAL[base])}</option>
        {tipos.map(({ codigo, nombre }) => <option key={codigo} value={codigo}>{nombre}</option>)}
      </SelectCampo>
    </Campo>
  )
}

/** El tipo propio elegido, en el resumen antes de confirmar */
export function DatoTipoPropio({ idCuenta, codigo }: { idCuenta: number; codigo: string | undefined }) {
  const consulta = useTiposPropiosCuenta(codigo ? idCuenta : null)
  return codigo ? <NombreTipoPropio nombre={consulta.data?.find((tipo) => tipo.codigo === codigo)?.nombre ?? codigo} /> : null
}

export function NombreTipoPropio({ nombre }: { nombre: string | null | undefined }) {
  const t = useTranslate()
  return nombre ? (
    <div>
      <dt className="text-sm text-muted-foreground">{t('Tipo de transacción')}</dt>
      <dd className="font-semibold text-heading">{nombre}</dd>
    </div>
  ) : null
}
