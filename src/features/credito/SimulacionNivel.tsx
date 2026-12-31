import { useState } from 'react'
import { ENTRADA } from '@/features/credito/configuracion.campos'
import { rangoPorMonto, superaUltimoRango, type revisarNiveles } from '@/features/credito/niveles'
import { useTranslate } from '@/shared/i18n/use-translate'
import { centavosDeTexto } from '@/shared/lib/monto'
import { MontoInput } from '@/shared/ui'

export function SimulacionNivel({ revision }: { revision: ReturnType<typeof revisarNiveles> }) {
  const t = useTranslate()
  const [monto, cambiar] = useState('')
  const centavos = centavosDeTexto(monto)
  const rango = revision.rangos && centavos !== null && centavos > 0
    ? rangoPorMonto(revision.rangos, BigInt(centavos)) : undefined
  return <section className="grid min-w-0 gap-3 rounded-xl border border-border bg-muted/30 p-4">
    <h3 className="font-semibold text-heading">{t('Simular por monto')}</h3>
    <p className="text-sm text-muted-foreground">{t('Vista previa de los rangos de esta propuesta, sin criterios de escalamiento.')}</p>
    <div className="grid min-w-0 items-end gap-3 sm:grid-cols-2">
      <label className="grid min-w-0 gap-2 text-sm font-semibold text-heading">{t('Monto a simular (USD)')}
        <MontoInput className={`${ENTRADA} pl-7`} value={monto} onChange={cambiar} />
      </label>
      <output className="text-sm font-semibold text-heading" aria-live="polite">
        {rango ? t('Fila {fila} · Nivel mínimo {nivel} · Firmas requeridas {firmas}', { fila: rango.fila, nivel: rango.nivel, firmas: rango.firmas }) + (rango.ponderacion === null ? '' : ` · ${t('Ponderación requerida')} ${rango.ponderacion}`)
          : revision.rangos && centavos && superaUltimoRango(revision.rangos, BigInt(centavos)) ? t('Supera el último rango: decide el Consejo de Administración.')
          : monto && !centavos ? t('Ingresa un monto mayor que cero.') : null}
      </output>
    </div>
  </section>
}
