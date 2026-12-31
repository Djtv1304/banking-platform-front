import { useState, type ReactNode } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'

import { useAuthStore } from '@/features/auth'
import { useAgencias } from '@/features/catalogos'
import { consultarConfiguracion, filasVigentes, simularNivel, type Fila, type NivelExigido, type OperacionNivel } from '@/features/credito/configuracion.api'
import { CRITERIOS, ENTRADA, ETIQUETA, LISTA, SECCION } from '@/features/credito/configuracion.campos'
import { FechaVigencia } from '@/features/credito/FechaVigencia'
import { fechaAdmitida } from '@/features/credito/fechas'
import { filasInalcanzables } from '@/features/credito/niveles'
import { errorCredito, motivoNivel, organoCredito } from '@/features/credito/presentacion'
import { useNombreAprobador } from '@/features/credito/useNombreAprobador'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { centavosDeTexto } from '@/shared/lib/monto'
import { Aviso, Button, MontoInput } from '@/shared/ui'

const OPERACIONES: Record<OperacionNivel, string> = {
  OTORGAMIENTO: 'Otorgamiento',
  NOVACION: 'Novación',
  REFINANCIAMIENTO: 'Refinanciamiento',
  REESTRUCTURACION: 'Reestructuración',
  CONTINGENTE: 'Contingente',
}
const CON_ORIGINAL: ReadonlySet<OperacionNivel> = new Set(['NOVACION', 'REFINANCIAMIENTO', 'REESTRUCTURACION'])

/** Nombre de quien figura como aprobador; sin acceso a usuarios queda su número. */
export function NombreAprobador({ id }: { id: number }) {
  return <>{useNombreAprobador(id)}</>
}

export function SelectorOficina({ etiqueta, valor, cambiar }: { etiqueta: string; valor: string; cambiar: (valor: string) => void }) {
  const t = useTranslate()
  const agencias = useAgencias()
  const opciones = (agencias.data ?? []).filter(a => a.estado === 'A' || a.idAgencia === valor)
  return <label className={`grid content-start gap-2 ${ETIQUETA}`}>{etiqueta}
    <select required className={LISTA} value={valor} onChange={e => cambiar(e.target.value)}>
      <option value="">{t('Elige una agencia')}</option>
      {opciones.map(a => <option key={a.idAgencia} value={a.idAgencia}>{a.idAgencia} · {a.nombre}</option>)}
    </select>
    {agencias.isError && <span role="alert" className="text-sm text-destructive">{errorCredito(t, agencias.error)}</span>}
  </label>
}

/** Órganos y motivos que resolvió el backend; ausentes en una versión anterior. */
export function OrganosYMotivos({ organos, motivos }: { organos?: string[]; motivos?: string[] }) {
  const t = useTranslate()
  const dato = (titulo: string, valor: ReactNode) => <div><dt>{titulo}</dt><dd className="break-words font-medium">{valor}</dd></div>
  return <>
    {!!organos?.length && dato(t('Órgano que aprueba'), organos.map(codigo => organoCredito(t, codigo)).join(` ${t('o')} `))}
    {!!motivos?.length && dato(t('Motivos del nivel exigido'), <ul className="list-disc pl-5">{motivos.map(codigo => <li key={codigo}>{motivoNivel(t, codigo)}</li>)}</ul>)}
  </>
}

function Exigencia({ datos }: { datos: NivelExigido }) {
  const t = useTranslate()
  return <dl aria-label={t('Resultado de la simulación')} role="group" className="grid gap-3 rounded-lg border bg-background p-3 text-sm sm:grid-cols-2">
    <div><dt>{t('Nivel requerido')}</dt><dd className="font-medium">{datos.nivelRequerido}</dd></div>
    <div><dt>{t('Firmas conjuntas requeridas')}</dt><dd className="font-medium">{datos.aprobacionesRequeridas}</dd></div>
    {datos.ponderacionRequerida != null && <div><dt>{t('Ponderación requerida')}</dt><dd className="font-medium">{datos.ponderacionRequerida}</dd></div>}
    <OrganosYMotivos organos={datos.organosRequeridos} motivos={datos.motivos} />
  </dl>
}

/** No bloquea: la lista de aprobadores puede tener otra propuesta en curso. */
export function AvisoAlcanzable({ filas }: { filas: Fila[] }) {
  const t = useTranslate()
  const { data } = useQuery({
    queryKey: ['credito', 'configuracion', 'aprobadores', 0],
    queryFn: ({ signal }) => consultarConfiguracion('aprobadores', 0, signal),
  })
  const aprobadores = data ? filasVigentes(data) : []
  const faltan = aprobadores.length ? filasInalcanzables(filas, aprobadores) : []
  if (!faltan.length) return null
  return <Aviso>{faltan.map(({ fila, personas, suma }) => <p key={fila}>
    {t('Fila {fila}. Con los aprobadores vigentes se reúnen como máximo {personas} firmas y {suma} de ponderación en ese nivel.', { fila, personas, suma })}
  </p>)}</Aviso>
}

/** Pregunta al backend quién tendría que aprobar; aquí no se resuelve ninguna regla. */
export function SimulacionVigente({ alcance, fecha }: { alcance: number; fecha: string }) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const puede = useAuthStore(s => s.user?.permisos.includes('prd-consultar') ?? false)
  const [monto, setMonto] = useState('')
  const [dia, setDia] = useState(fecha)
  const [operacion, setOperacion] = useState<OperacionNivel>('OTORGAMIENTO')
  const [originalConsejo, setOriginal] = useState(false)
  const [criterios, setCriterios] = useState<string[]>([])
  const [oficina, setOficina] = useState('')
  const simulacion = useMutation({ mutationFn: simularNivel, retry: false })
  const centavos = centavosDeTexto(monto)
  const porOficina = criterios.includes('OFICINA')
  // Un resultado anterior no corresponde a los datos nuevos
  const con = <T,>(cambiar: (valor: T) => void) => (valor: T) => { simulacion.reset(); cambiar(valor) }

  if (!puede) return null
  return <form className={SECCION} onSubmit={e => {
    e.preventDefault()
    if (!centavos || !fechaAdmitida(dia) || simulacion.isPending) return
    simulacion.mutate({
      monto: (centavos / 100).toFixed(2), idTipoCredito: alcance, fecha: dia, operacion, criterios,
      originalConsejo: CON_ORIGINAL.has(operacion) && originalConsejo, idAgencia: porOficina ? oficina : null,
    })
  }}>
    <h2 className="text-lg font-semibold text-heading">{t('Simular con la configuración aprobada')}</h2>
    <p className="text-sm text-muted-foreground">{t('Indica el caso y el sistema responde qué nivel, firmas y órgano exige. No consulta datos de ningún cliente.')}</p>
    <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      <label className={`grid min-w-0 content-start gap-2 ${ETIQUETA}`}>{t('Monto del crédito (USD)')}<MontoInput required className={`${ENTRADA} pl-7`} value={monto} onChange={con(setMonto)} /></label>
      <label className={`grid content-start gap-2 ${ETIQUETA}`}>{t('Operación')}
        <select className={LISTA} value={operacion} onChange={e => con(setOperacion)(e.target.value as OperacionNivel)}>
          {Object.entries(OPERACIONES).map(([codigo, nombre]) => <option key={codigo} value={codigo}>{localize(nombre)}</option>)}
        </select>
      </label>
    </div>
    <FechaVigencia etiqueta={t('Configuración vigente al')} valor={dia} cambiar={con(setDia)} />
    {CON_ORIGINAL.has(operacion) && <label className="flex items-center gap-2">
      <input type="checkbox" checked={originalConsejo} onChange={e => con(setOriginal)(e.target.checked)} />{t('El Consejo de Administración aprobó el crédito original')}
    </label>}
    <fieldset className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      <legend className={`mb-2 ${ETIQUETA}`}>{t('Criterios del caso')}</legend>
      {Object.entries(CRITERIOS).map(([codigo, nombre]) => <label key={codigo} className="flex items-center gap-2">
        <input type="checkbox" checked={criterios.includes(codigo)}
          onChange={e => con(setCriterios)(e.target.checked ? [...criterios, codigo] : criterios.filter(c => c !== codigo))} />{localize(nombre)}
      </label>)}
    </fieldset>
    {porOficina && <div className="max-w-sm"><SelectorOficina etiqueta={t('Oficina del crédito')} valor={oficina} cambiar={con(setOficina)} /></div>}
    {monto && !centavos && <Aviso tono="error">{t('Ingresa un monto mayor que cero.')}</Aviso>}
    <Button type="submit" size="lg" className="w-fit px-4" disabled={simulacion.isPending}>{simulacion.isPending ? t('Simulando…') : t('Simular')}</Button>
    <div aria-live="polite">{simulacion.data && <Exigencia datos={simulacion.data} />}</div>
    {simulacion.isError && <Aviso tono="error">{errorCredito(t, simulacion.error)}</Aviso>}
  </form>
}
