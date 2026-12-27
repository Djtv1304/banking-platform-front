import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState, type FormEvent } from 'react'

import { Button } from '@/shared/ui'
import { BALANCE_RANGO_MAX_DIAS, NIVELES_BALANCE } from '@/features/contabilidad/api/libros.contract'
import { CampoLibro, RangoFechasLibro, SelectAgenciaLibro, selectLibroClassName } from '@/features/contabilidad/components/CamposLibros'
import {
  agenciaDeLibro,
  etiquetaNivel,
  rangoMesActual,
  validarRango,
  type AgenciaLibroProps,
  type ConsultaBalance,
  type ErroresRango,
} from '@/features/contabilidad/lib/libros'

interface FiltrosBalanceProps extends AgenciaLibroProps {
  consultando: boolean
  onConsultar: (consulta: ConsultaBalance) => void
}

/** E4-02 · Rango (hasta 366 días), nivel y agencia del balance de comprobación */
export function FiltrosBalance({ consultando, onConsultar, ...agencia }: FiltrosBalanceProps) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const [rango, setRango] = useState(rangoMesActual)
  const [nivel, setNivel] = useState(6)
  const [idAgencia, setIdAgencia] = useState('')
  const [errores, setErrores] = useState<ErroresRango>({})
  const agenciaElegida = agenciaDeLibro(idAgencia, agencia)

  const enviar = (evento: FormEvent) => {
    evento.preventDefault()
    const nuevos = validarRango(rango.fechaDesde, rango.fechaHasta, BALANCE_RANGO_MAX_DIAS)
    setErrores(nuevos)
    if (Object.keys(nuevos).length > 0) return
    onConsultar({ ...rango, nivel, idAgencia: agenciaElegida })
  }

  return (
    <form onSubmit={enviar} noValidate aria-label={t("Consulta del balance de comprobación")} className="flex flex-col gap-5">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <RangoFechasLibro prefijo="balance" rango={rango} errores={errores} onCambiar={setRango} />

        <CampoLibro id="nivel-balance" label={t("Nivel")}>
          <select id="nivel-balance" className={selectLibroClassName} value={nivel} onChange={evento => setNivel(Number(evento.target.value))}>
            {NIVELES_BALANCE.map(n => (
              <option key={n} value={n}>
                {etiquetaNivel(n, traducir)}
              </option>
            ))}
          </select>
        </CampoLibro>

        <SelectAgenciaLibro id="agencia-balance" valor={agenciaElegida} onCambiar={setIdAgencia} {...agencia} />
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={consultando} className="h-[52px] rounded-xl px-6 text-base">
          {consultando ? t('Consultando…') : t('Consultar')}
        </Button>
      </div>
    </form>
  )
}
