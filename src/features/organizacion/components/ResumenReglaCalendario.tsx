import type { DetalleSolicitud } from '@/features/aprobaciones/api/aprobaciones.contract'
import { etiquetaCampoRegla, etiquetaValor, soloRegla } from '@/features/organizacion/lib/regla-calendario'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { ComparadorCambios, mostrarValor } from '@/shared/ui/comparador-cambios'

const texto = (valor: unknown) => (typeof valor === 'string' && valor ? valor : null)

/** Lo que ve quien aprueba un cambio de calendario: modelo, fecha de inicio y sólo los valores que cambian */
export function ResumenReglaCalendario({ solicitud: s }: { solicitud: DetalleSolicitud }) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const idioma = useLanguage()
  const modelo = texto(s.despues.subproducto) ?? t('modelo comercial #{id}', { id: s.idObjetivo })
  const producto = texto(s.despues.producto)
  const desde = texto(s.despues.vigenciaDesde)

  return (
    <section aria-label={t('Cambio propuesto')} className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <div>
        <h2 className="text-xl font-semibold">{t('Cambiar el calendario del modelo')}</h2>
        <p className="mt-2">{producto ? `${modelo} · ${producto}` : modelo}</p>
      </div>
      {desde && (
        <p className="text-sm text-muted-foreground">
          {t('Inicio: {fecha}', { fecha: String(mostrarValor(desde, undefined, traducir, idioma === 'en' ? 'en-US' : 'es-EC')) })}
        </p>
      )}
      <ComparadorCambios
        antes={soloRegla(s.antes)}
        despues={soloRegla(s.despues)}
        presentacion={{ campo: (clave) => etiquetaCampoRegla(clave, t), valor: (_, valor) => etiquetaValor(valor, t) }}
      />
    </section>
  )
}
