import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ArrowLeft, Gauge } from 'lucide-react'

import { formatRol, hasAnyRole, obtenerContextoAgencias, useAuthStore } from '@/features/auth'
import { useCanales } from '@/features/catalogos'
import { etiquetaTipo, TIPOS_TRANSACCION } from '@/shared/lib/tipos-transaccion'
import { listarGruposLimite, listarLimites } from '@/features/parametros/api/limites.api'
import { LIMITES_ROLES, type Limite } from '@/features/parametros/api/limites.contract'
import { LimiteDialog, type Opcion } from '@/features/parametros/components/LimiteDialog'
import { AcumuladoRetiros } from '@/features/parametros/components/AcumuladoRetiros'
import { useAgenciasParametro } from '@/features/parametros/hooks/useAgenciasParametro'
import { etiquetaAlcance } from '@/features/parametros/lib/alcance'
import { admiteCambio, estadoVigencia, etiquetaGrupo, mensajeErrorLimite, yaRige, type EstadoVigencia } from '@/features/parametros/lib/limites'
import { hoyEcuador } from '@/features/parametros/lib/validacion'
import { toApiError } from '@/shared/api'
import { Aviso, AvisoRequiereAprobacion, Button, Cargando, InsigniaEstado, type TonoInsignia } from '@/shared/ui'
import { useTranslate, useTranslateKnown, useLanguage } from '@/shared/i18n/use-translate'
import { formatCurrency } from '@/shared/i18n/formats'

const TONOS: Record<EstadoVigencia, TonoInsignia> = { Vigente: 'exito', Programado: 'info', Finalizado: 'neutro', Inactivo: 'neutro' }

/**
 * E1-11 · Límites operativos por tipo de transacción, canal y alcance: monto que pide aprobación, máximo por
 * operación y máximo diario, con su vigencia. Consultan ADMIN, SUPERVISOR y ASESOR; ADMIN desde la Matriz solicita
 * altas y cambios, que otra persona aprueba (PAR-EDITAR).
 */
export function LimitesOperacionPage() {
  const t = useTranslate()
  const known = useTranslateKnown()
  const language = useLanguage()
  const dinero = (monto: number | null) => (monto == null ? '—' : formatCurrency(language, monto, 'USD'))
  const roles = useAuthStore((s) => s.user?.roles ?? [])
  const contexto = useQuery({ queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal) })
  const { agencias, alcanceGlobal } = useAgenciasParametro()
  const canales = useCanales()
  const [agencia, setAgencia] = useState('')
  const [dialogo, setDialogo] = useState<{ limite?: Limite } | null>(null)
  const [solicitud, setSolicitud] = useState<number | null>(null)
  const hoy = hoyEcuador()
  const lista = useQuery({
    queryKey: ['parametros', 'limites', agencia],
    queryFn: ({ signal }) => listarLimites(agencia || null, signal),
    retry: false,
  })

  const grupos = useQuery({ queryKey: ['parametros', 'limites', 'grupos'], queryFn: ({ signal }) => listarGruposLimite(signal), retry: false })

  const esAdmin = hasAnyRole(roles, LIMITES_ROLES.editar)
  const puedeEditar = esAdmin && contexto.data?.agenciaEsMatriz === true
  const opcionesTipo = TIPOS_TRANSACCION.map((tipo) => ({ valor: tipo, texto: known(etiquetaTipo(tipo)) }))
  const opcionesCanal = useMemo<Opcion[]>(() => canales.data.map((c) => ({ valor: String(c.idCanal), texto: c.nombreCanal })), [canales.data])
  const opcionesAgencia = useMemo<Opcion[]>(() => agencias.map((a) => ({ valor: a.idAgencia, texto: `${a.idAgencia} · ${a.codigo}` })), [agencias])
  const nombreCanal = (idCanal: number | null) => idCanal === null ? t('Todos los canales') : opcionesCanal.find((c) => c.valor === String(idCanal))?.texto ?? t('Canal {id}', { id: idCanal })
  const gruposConfigurados = useMemo(() => grupos.data ?? [], [grupos.data])
  const grupo = (id: number) => etiquetaGrupo(id, gruposConfigurados, (rol) => known(formatRol(rol)), t('Grupo {id}', { id }))
  const opcionesGrupo = gruposConfigurados.map((g) => ({ valor: String(g.grupoId), texto: grupo(g.grupoId) }))
  const alcance = (l: Limite) => l.idCanal === null
    ? l.idClienteLimite == null ? t('Por cuenta') : t('Cliente {id}', { id: l.idClienteLimite })
    : [etiquetaAlcance(l.idAgencia, agencias, t('Agencia'), t('Matriz')), l.grupoId === null ? null : grupo(l.grupoId)].filter(Boolean).join(' · ')
  const describir = (l: Limite) => `${known(etiquetaTipo(l.codigoTipoTransaccion))} · ${nombreCanal(l.idCanal)} · ${alcance(l)}`

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <Button asChild variant="ghost" className="-ml-2.5 w-fit text-muted-foreground"><Link to="/parametros"><ArrowLeft aria-hidden /> {t('Volver a parámetros')}</Link></Button>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-[40px] font-bold tracking-tight text-heading"><Gauge aria-hidden />{t("Límites operativos")}</h1>
          <p className="mt-2 max-w-3xl text-muted-foreground">
            {t('Montos por tipo de transacción, canal y alcance. Al operar se aplica el límite vigente más específico: el de la agencia, luego el del grupo y por último el global.')}
          </p>
        </div>
        {puedeEditar && <Button onClick={() => setDialogo({})}>{t("Nuevo límite")}</Button>}
      </header>
      {esAdmin && contexto.isSuccess && !puedeEditar && <Aviso>{t("Para solicitar altas o cambios de límites, trabaja desde la Matriz.")}</Aviso>}
      {solicitud !== null && <AvisoRequiereAprobacion idSolicitud={solicitud} />}
      <section aria-label={t("Límites")} className="rounded-3xl border border-border bg-card p-6">
        {alcanceGlobal && (
          <label className="mb-5 flex w-fit flex-col gap-2 text-sm">
            {t('Agencia')}
            <select className="rounded-lg border border-border bg-field px-3 py-2 text-sm" value={agencia} onChange={(e) => setAgencia(e.target.value)}>
              <option value="">{t("Todas")}</option>
              {opcionesAgencia.map((a) => <option key={a.valor} value={a.valor}>{a.texto}</option>)}
            </select>
          </label>
        )}
        {lista.isPending ? (
          <Cargando texto={t("Cargando los límites…")} />
        ) : lista.isError ? (
          <Aviso tono="error">
            {mensajeErrorLimite(lista.error, true, known)}
            <Button variant="outline" size="sm" className="w-fit" disabled={lista.isFetching} onClick={() => void lista.refetch()}>{t("Reintentar")}</Button>
          </Aviso>
        ) : lista.data.length === 0 ? (
          <Aviso>{t("No hay límites operativos registrados para este alcance.")}</Aviso>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <caption className="sr-only">{t("Límites operativos")}</caption>
              <thead className="border-b border-border text-muted-foreground">
                <tr>
                  {['Operación', 'Canal', 'Alcance', 'Pide aprobación desde', 'Máximo por operación', 'Máximo diario', 'Vigencia', 'Estado'].map((columna) => (
                    <th key={columna} scope="col" className="p-3 font-medium">{known(columna)}</th>
                  ))}
                  <th scope="col" className="p-3"><span className="sr-only">{t("Acciones")}</span></th>
                </tr>
              </thead>
              <tbody>
                {lista.data.map((l) => {
                  const estado = estadoVigencia(l, hoy)
                  return (
                    <tr key={l.idLimiteOperacion} className="border-b border-border/60">
                      <td className="p-3 font-medium">{known(etiquetaTipo(l.codigoTipoTransaccion))}</td>
                      <td className="p-3">{nombreCanal(l.idCanal)}</td>
                      <td className="p-3">{alcance(l)}</td>
                      <td className="p-3 tabular-nums">{dinero(l.montoRequiereAprobacion)}</td>
                      <td className="p-3 tabular-nums">{dinero(l.montoMaximoOperacion)}</td>
                      <td className="p-3 tabular-nums">{dinero(l.montoMaximoDiario)}</td>
                      <td className="p-3 whitespace-nowrap">{l.vigenciaDesde} – {l.vigenciaHasta ?? t('sin fin')}</td>
                      <td className="p-3"><InsigniaEstado tono={TONOS[estado]}>{t(estado)}</InsigniaEstado></td>
                      <td className="p-3">
                        {puedeEditar && admiteCambio(l, hoy) && (
                          <Button variant="outline" size="sm" aria-label={`${yaRige(l, hoy) ? t("Programar cambio") : t("Corregir")}: ${describir(l)}`} onClick={() => setDialogo({ limite: l })}>
                            {yaRige(l, hoy) ? t("Programar cambio") : t("Corregir")}
                          </Button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {puedeEditar && <AcumuladoRetiros hoy={hoy} />}
      {dialogo && (
        <LimiteDialog
          abierto
          limite={dialogo.limite}
          descripcion={dialogo.limite && describir(dialogo.limite)}
          hoy={hoy}
          tipos={opcionesTipo}
          canales={opcionesCanal}
          errorCanales={canales.isError ? t('No pudimos consultar los canales: {error}', { error: toApiError(canales.error).message }) : undefined}
          agencias={opcionesAgencia}
          grupos={opcionesGrupo}
          errorGrupos={grupos.isError ? t('No pudimos consultar los grupos: {error}', { error: mensajeErrorLimite(grupos.error, true, known) }) : undefined}
          onCerrar={() => setDialogo(null)}
          onSolicitado={setSolicitud}
        />
      )}
    </div>
  )
}
