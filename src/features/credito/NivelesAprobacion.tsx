import { useEffect, useId, useState, type ReactNode } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'

import { useAuthStore } from '@/features/auth'
import { useAgencias } from '@/features/catalogos'
import { consultarConfiguracion, filasVigentes, simularNivel, type Fila, type NivelExigido, type OperacionNivel } from '@/features/credito/configuracion.api'
import { CRITERIOS } from '@/features/credito/configuracion.campos'
import { filasInalcanzables } from '@/features/credito/niveles'
import { errorCredito, motivoNivel, organoCredito } from '@/features/credito/presentacion'
import { nombreCompleto, ROLES_GESTION_USUARIOS, useUsuario, useUsuarios } from '@/features/usuarios'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { crearBusquedaProgramada } from '@/shared/lib/busqueda-programada'
import { centavosDeTexto } from '@/shared/lib/monto'
import { Aviso, Button, Input, MontoInput } from '@/shared/ui'

const control = 'min-h-9 w-full rounded-md border bg-background px-3 py-2 text-sm'

const OPERACIONES: Record<OperacionNivel, string> = {
  OTORGAMIENTO: 'Otorgamiento',
  NOVACION: 'Novación',
  REFINANCIAMIENTO: 'Refinanciamiento',
  REESTRUCTURACION: 'Reestructuración',
  CONTINGENTE: 'Contingente',
}
const CON_ORIGINAL: ReadonlySet<OperacionNivel> = new Set(['NOVACION', 'REFINANCIAMIENTO', 'REESTRUCTURACION'])

const useVeUsuarios = () => useAuthStore(s => s.user?.roles.some(rol => (ROLES_GESTION_USUARIOS as readonly string[]).includes(rol)) ?? false)

/** Nombre de quien figura como aprobador; sin acceso a usuarios queda su número. */
export function NombreAprobador({ id }: { id: number }) {
  const t = useTranslate()
  const { data } = useUsuario(id, useVeUsuarios())
  return <>{data ? nombreCompleto(data) : t('Usuario #{id}', { id })}</>
}

export function SelectorAprobador({ etiqueta, valor, cambiar }: { etiqueta: string; valor: string; cambiar: (valor: string) => void }) {
  const t = useTranslate()
  const campo = useId()
  const [texto, setTexto] = useState('')
  const [q, setQ] = useState('')
  const [programador] = useState(() => crearBusquedaProgramada(setQ))
  useEffect(() => programador.cancelar, [programador])
  const lista = useUsuarios({ page: '1', pageSize: '100', estado: 'Activo', ...(q ? { q } : {}) }, true)
  const guardado = useUsuario(valor ? Number(valor) : null, true)
  const personas = (lista.data?.items ?? []).map(u => ({ valor: String(u.idUsuario), nombre: nombreCompleto(u) }))
  // La persona elegida sigue visible aunque la búsqueda ya no la traiga
  if (valor && !personas.some(p => p.valor === valor)) {
    personas.unshift({ valor, nombre: guardado.data ? nombreCompleto(guardado.data) : t('Usuario #{id}', { id: valor }) })
  }
  return <div className="grid min-w-0 content-start gap-1">
    <label htmlFor={campo}>{etiqueta}</label>
    <Input type="search" maxLength={100} value={texto} aria-label={t('Buscar en {campo}', { campo: etiqueta })}
      placeholder={t('Buscar por nombre o usuario')}
      onChange={e => { setTexto(e.target.value); programador.programar(e.target.value.trim()) }}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); programador.aplicarAhora(texto.trim()) } }} />
    <select id={campo} required className={control} value={valor} onChange={e => cambiar(e.target.value)}>
      <option value="">{lista.isPending ? t('Cargando personas…') : t('Elige una persona')}</option>
      {personas.map(p => <option key={p.valor} value={p.valor}>{p.nombre}</option>)}
    </select>
    {lista.isError && <p role="alert" className="text-sm text-destructive">{errorCredito(t, lista.error)}</p>}
    {lista.data && lista.data.total > lista.data.items.length && <p className="text-xs text-muted-foreground">{t('Hay más personas: busca por nombre.')}</p>}
  </div>
}

export function SelectorOficina({ etiqueta, valor, cambiar }: { etiqueta: string; valor: string; cambiar: (valor: string) => void }) {
  const t = useTranslate()
  const agencias = useAgencias()
  const opciones = (agencias.data ?? []).filter(a => a.estado === 'A' || a.idAgencia === valor)
  return <label className="grid content-start gap-1">{etiqueta}
    <select required className={control} value={valor} onChange={e => cambiar(e.target.value)}>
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
  return <form className="grid min-w-0 gap-4 rounded-xl border bg-card p-4" onSubmit={e => {
    e.preventDefault()
    if (!centavos || simulacion.isPending) return
    simulacion.mutate({
      monto: (centavos / 100).toFixed(2), idTipoCredito: alcance, fecha: dia, operacion, criterios,
      originalConsejo: CON_ORIGINAL.has(operacion) && originalConsejo, idAgencia: porOficina ? oficina : null,
    })
  }}>
    <h2 className="text-lg font-semibold">{t('Simular con la configuración aprobada')}</h2>
    <p className="text-sm text-muted-foreground">{t('Indica el caso y el sistema responde qué nivel, firmas y órgano exige. No consulta datos de ningún cliente.')}</p>
    <div className="grid min-w-0 gap-3 sm:grid-cols-3">
      <label className="grid min-w-0 content-start gap-1">{t('Monto del crédito (USD)')}<MontoInput required value={monto} onChange={con(setMonto)} /></label>
      <label className="grid content-start gap-1">{t('Operación')}
        <select className={control} value={operacion} onChange={e => con(setOperacion)(e.target.value as OperacionNivel)}>
          {Object.entries(OPERACIONES).map(([codigo, nombre]) => <option key={codigo} value={codigo}>{localize(nombre)}</option>)}
        </select>
      </label>
      <label className="grid content-start gap-1">{t('Configuración vigente al')}<Input type="date" required value={dia} onChange={e => con(setDia)(e.target.value)} /></label>
    </div>
    {CON_ORIGINAL.has(operacion) && <label className="flex items-center gap-2">
      <input type="checkbox" checked={originalConsejo} onChange={e => con(setOriginal)(e.target.checked)} />{t('El Consejo de Administración aprobó el crédito original')}
    </label>}
    <fieldset className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      <legend className="mb-1">{t('Criterios del caso')}</legend>
      {Object.entries(CRITERIOS).map(([codigo, nombre]) => <label key={codigo} className="flex items-center gap-2">
        <input type="checkbox" checked={criterios.includes(codigo)}
          onChange={e => con(setCriterios)(e.target.checked ? [...criterios, codigo] : criterios.filter(c => c !== codigo))} />{localize(nombre)}
      </label>)}
    </fieldset>
    {porOficina && <div className="max-w-sm"><SelectorOficina etiqueta={t('Oficina del crédito')} valor={oficina} cambiar={con(setOficina)} /></div>}
    {monto && !centavos && <Aviso tono="error">{t('Ingresa un monto mayor que cero.')}</Aviso>}
    <Button type="submit" variant="outline" className="w-fit" disabled={simulacion.isPending}>{simulacion.isPending ? t('Simulando…') : t('Simular')}</Button>
    <div aria-live="polite">{simulacion.data && <Exigencia datos={simulacion.data} />}</div>
    {simulacion.isError && <Aviso tono="error">{errorCredito(t, simulacion.error)}</Aviso>}
  </form>
}
