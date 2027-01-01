import { GRAVEDADES } from '@/features/organizacion/api/expediente.contract'
import { Campo, Fecha, Seleccion } from '@/features/organizacion/components/FormularioOrganigrama'
import { ETIQUETA_FECHA, NOMBRE_GRAVEDAD, PREGUNTA, SIN_FECHA, type Respuesta, type Respuestas } from '@/features/organizacion/lib/expediente'
import { campo } from '@/features/organizacion/lib/organigrama'
import type { Message } from '@/shared/i18n/catalog'
import { useTranslate } from '@/shared/i18n/use-translate'
import { fechaEcuador } from '@/shared/lib'

const VACIA: Respuesta = { declarado: '', fechaHecho: '', gravedad: '' }

export function PreguntasImpedimentos({ codigos, valor = {}, onCambiar, errores }: {
  codigos: readonly string[]
  valor?: Respuestas
  onCambiar: (valor: Respuestas) => void
  errores: Record<string, Message>
}) {
  const t = useTranslate()
  // Sin preguntas solo queda avisar por qué todavía no se puede guardar
  if (!codigos.length) return errores[''] ? <p role="alert" className="text-sm text-destructive">{t(errores[''])}</p> : null
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-2 text-sm font-semibold text-heading">{t('Impedimentos para el cargo')}</legend>
      {codigos.map((codigo) => {
        const id = `impedimento-${codigo}`
        const respuesta = valor[codigo] ?? VACIA
        const cambiar = (parte: Partial<Respuesta>) => onCambiar({ ...valor, [codigo]: { ...respuesta, ...parte } })
        const error = errores[codigo]
        return (
          <div key={codigo} className="flex flex-col gap-2">
            <Campo id={id} label={Object.hasOwn(PREGUNTA, codigo) ? t(PREGUNTA[codigo]) : t('Pregunta sin texto en esta pantalla ({codigo})', { codigo })} error={error}>
              <Seleccion {...campo(id, error)} value={respuesta.declarado} onChange={(e) => cambiar({ declarado: e.target.value as Respuesta['declarado'] })}>
                <option value="">{t('Elige una opción.')}</option>
                <option value="si">{t('Sí')}</option>
                <option value="no">{t('No')}</option>
              </Seleccion>
            </Campo>
            {respuesta.declarado === 'si' && !SIN_FECHA.has(codigo) && <Campo id={`${id}-fecha`} label={t(Object.hasOwn(ETIQUETA_FECHA, codigo) ? ETIQUETA_FECHA[codigo] : 'Fecha del hecho')}>
              <Fecha id={`${id}-fecha`} max={fechaEcuador()} value={respuesta.fechaHecho} onChange={(e) => cambiar({ fechaHecho: e.target.value })} />
            </Campo>}
            {respuesta.declarado === 'si' && codigo === 'SancionSeps' && <Campo id={`${id}-gravedad`} label={t('Gravedad de la sanción')}>
              <Seleccion id={`${id}-gravedad`} value={respuesta.gravedad} onChange={(e) => cambiar({ gravedad: e.target.value })}>
                <option value="">{t('Elige una opción.')}</option>
                {GRAVEDADES.map((g) => <option key={g} value={g}>{t(NOMBRE_GRAVEDAD[g])}</option>)}
              </Seleccion>
            </Campo>}
          </div>
        )
      })}
    </fieldset>
  )
}
