import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { etiquetaTipo } from '@/shared/lib/tipos-transaccion'
import { ComparadorCambios } from '@/shared/ui'
import type { TipoAgencia } from '@/features/organizacion/api/agencias.contract'
import { useProductosAdmin } from '@/features/organizacion/hooks/useProductosAdmin'
import { claveFila, normalizarFilas, type Fila } from '@/features/organizacion/lib/actividades'
import { ETIQUETA_TIPO } from '@/features/organizacion/lib/agencias'

interface Solicitud {
  tipoObjetivo: string
  idObjetivo: string
  antes: Record<string, unknown>
  despues: Record<string, unknown>
}

/**
 * PAR-I01 · Lo que ve quien aprueba. El comparador oculta lo que no cambia, así que los totales y las
 * diferencias de saldo de un cierre o una reasignación se muestran aparte.
 */
export function ResumenOficina({ solicitud }: { solicitud: Solicitud }) {
  return solicitud.tipoObjetivo === 'MatrizOficina' ? <Matriz solicitud={solicitud} /> : <Oficina solicitud={solicitud} />
}

/** Constancia que respalda el cierre o la suspensión: solo llega en `despues` */
const CONSTANCIA = {
  fechaCierre: 'Fecha de cierre',
  resolucionCierre: 'Resolución del Consejo (cierre)',
  fechaAvisoCierre: 'Fecha del aviso a la Superintendencia y al público',
  cierreDispuestoPorControl: 'Cierre o suspensión dispuesto por el organismo de control',
  fechaInformeAsambleaCierre: 'Informe a la Asamblea (cierre)',
} as const

function Oficina({ solicitud: { antes, despues } }: { solicitud: Solicitud }) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const diferencias = Array.isArray(antes.diferenciasSaldo) ? antes.diferenciasSaldo as { codigoCuenta: string; importe: string }[] : null
  const totales = [
    [t('Cuentas por reasignar'), antes.totalCuentas],
    [t('Créditos por reasignar'), antes.totalCreditos],
  ].filter(([, valor]) => typeof valor === 'number')
  return (
    <section aria-label={t('Cambio propuesto')} className="space-y-4">
      <h2 className="text-lg font-semibold">{t('Cambios solicitados')}</h2>
      {totales.length > 0 && (
        <dl className="grid gap-4 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2">
          {totales.map(([etiqueta, valor]) => <div key={String(etiqueta)}><dt className="text-sm text-muted-foreground">{String(etiqueta)}</dt><dd className="font-medium">{String(valor)}</dd></div>)}
        </dl>
      )}
      {diferencias && (
        <div className="rounded-2xl border border-border bg-card p-4">
          <h3 className="font-semibold">{t('Diferencias de saldo contable')}</h3>
          {diferencias.length === 0 ? <p className="text-sm">{t('Sin diferencias.')}</p> : (
            <ul className="list-disc pl-5 text-sm">{diferencias.map((d) => <li key={d.codigoCuenta}>{t('Cuenta contable {codigo}: USD {importe}', { codigo: d.codigoCuenta, importe: d.importe })}</li>)}</ul>
          )}
        </div>
      )}
      <ComparadorCambios antes={antes} despues={despues} presentacion={{
        campo: (clave) => Object.hasOwn(CONSTANCIA, clave) ? t(CONSTANCIA[clave as keyof typeof CONSTANCIA]) : clave === 'idAgencia' ? tKnown('Oficina (ID)') : clave === 'tipoAgencia' ? tKnown('Tipo') : clave === 'estado' ? tKnown('Estado') : clave,
        valor: (clave, valor) => clave === 'tipoAgencia' && Object.hasOwn(ETIQUETA_TIPO, valor) ? tKnown(ETIQUETA_TIPO[valor as TipoAgencia])
          : clave === 'estado' ? ({ A: tKnown('Activa'), I: tKnown('Inactiva'), C: tKnown('Cerrada'), E: tKnown('Eliminada') } as Record<string, string>)[valor] : undefined,
      }} />
    </section>
  )
}

function Matriz({ solicitud: { idObjetivo, antes, despues } }: { solicitud: Solicitud }) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const productos = useProductosAdmin()
  const previas = normalizarFilas(antes.actividades)
  const nuevas = normalizarFilas(despues.actividades)
  const filas = new Map<string, Fila>([...previas, ...nuevas].map((f) => [claveFila(f), f]))
  const estado = (lista: Fila[], clave: string) => {
    // Un tipo sin configurar admite todo
    if (lista.length === 0) return t('Permitida')
    const fila = lista.find((f) => claveFila(f) === clave)
    return !fila ? t('Sin regla propia') : fila.permitida ? t('Permitida') : t('Bloqueada')
  }
  const tipo = Object.hasOwn(ETIQUETA_TIPO, idObjetivo) ? tKnown(ETIQUETA_TIPO[idObjetivo as TipoAgencia]) : idObjetivo
  return (
    <section aria-label={t('Cambio propuesto')} className="space-y-3">
      <h2 className="text-lg font-semibold">{t('Actividades permitidas · {tipo}', { tipo })}</h2>
      <p className="text-sm text-muted-foreground">{t('Lo que no figure en la matriz propuesta queda bloqueado.')}</p>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{t('Comparación de la matriz de actividades')}</caption>
          <thead className="bg-muted/50"><tr>{[t('Transacción'), t('Producto'), t('Antes'), t('Después')].map((c) => <th key={c} scope="col" className="p-3">{c}</th>)}</tr></thead>
          <tbody>
            {[...filas].map(([clave, f]) => (
              <tr key={clave} className="border-t border-border">
                <th scope="row" className="p-3 font-medium">{tKnown(etiquetaTipo(f.codigoTransaccion))}</th>
                <td className="p-3">{f.idProducto === null ? t('Todos') : productos.data?.find((p) => p.idProducto === f.idProducto)?.nombreProducto ?? t('Producto {id}', { id: f.idProducto })}</td>
                <td className="p-3">{estado(previas, clave)}</td>
                <td className="p-3">{estado(nuevas, clave)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
