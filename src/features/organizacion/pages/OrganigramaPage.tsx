import { useRef, useState } from 'react'
import { Pencil, Plus, UserPlus } from 'lucide-react'

import { hasAnyRole, useAuthStore } from '@/features/auth'
import { revocarEncargo } from '@/features/organizacion/api/organigrama.api'
import type { Cargo, Encargo, Ocupante, Unidad } from '@/features/organizacion/api/organigrama.contract'
import { CargoDialog, CierreOcupacionDialog, EncargoDialog, OcupacionDialog, UnidadDialog } from '@/features/organizacion/components/DialogosOrganigrama'
import { Fecha } from '@/features/organizacion/components/FormularioOrganigrama'
import { useEncargos, useEscrituraOrganigrama, useOrganigrama } from '@/features/organizacion/hooks/useOrganigrama'
import { armarArbol, mensajeOrganigrama, textoFecha, type NodoUnidad } from '@/features/organizacion/lib/organigrama'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { fechaEcuador } from '@/shared/lib'
import { Aviso, AvisoRequiereAprobacion, Badge, Button, Cargando, DialogoConfirmacion, ErrorApi, InsigniaEstado, TablaPaginada, type ColumnaTabla, type TonoInsignia } from '@/shared/ui'

type Abierto =
  | { tipo: 'unidad'; unidad: Unidad | null }
  | { tipo: 'cargo'; cargo: Cargo | null; idUnidad?: number }
  | { tipo: 'ocupacion'; cargo: Cargo }
  | { tipo: 'cierre'; ocupante: Ocupante }
  | { tipo: 'encargo' }
  | null

const TONOS: Record<Encargo['estado'], TonoInsignia> = { Programado: 'info', Vigente: 'exito', Terminado: 'neutro', Revocado: 'peligro' }

export function OrganigramaPage() {
  const t = useTranslate()
  const esAdmin = useAuthStore((s) => hasAnyRole(s.user?.roles ?? [], ['ADMIN']))
  const [fecha, setFecha] = useState(() => fechaEcuador())
  // Al teclear el año llegan fechas como 0002-…: se consulta (y audita) solo con un año plausible
  const [escrita, setEscrita] = useState(fecha)
  const ver = (valor: string) => {
    setEscrita(valor)
    if (valor >= '2000') setFecha(valor)
  }
  const [abierto, setAbierto] = useState<Abierto>(null)
  const [solicitud, setSolicitud] = useState<number | null>(null)
  const organigrama = useOrganigrama(fecha)
  const unidades = organigrama.data?.unidades ?? []
  const cargos = organigrama.data?.cargos ?? []
  const { raices, sinUnidad } = armarArbol(unidades, cargos)
  const cerrar = () => setAbierto(null)
  const guardado = (desde?: string) => {
    if (desde && desde > fecha) ver(desde)
    setAbierto(null)
  }
  const dialogo = { onCerrar: cerrar, onGuardado: guardado }
  const acciones = esAdmin ? setAbierto : undefined

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] leading-tight font-bold tracking-tight text-heading sm:text-[40px]">{t('Organigrama')}</h1>
          <p className="mt-2 text-base text-muted-foreground">{t('Unidades, cargos, ocupantes y encargos temporales.')}</p>
        </div>
        {esAdmin && <div className="flex flex-wrap gap-2">
          <Button size="lg" disabled={!organigrama.isSuccess} onClick={() => setAbierto({ tipo: 'unidad', unidad: null })}><Plus aria-hidden />{t('Nueva unidad')}</Button>
          <Button size="lg" variant="outline" disabled={!unidades.length} onClick={() => setAbierto({ tipo: 'cargo', cargo: null })}><Plus aria-hidden />{t('Nuevo cargo')}</Button>
        </div>}
      </header>

      <section aria-labelledby="estructura" className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-6 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="estructura" className="text-lg font-semibold text-heading">{t('Estructura')}</h2>
          <label className="flex flex-col gap-1 text-sm text-muted-foreground">
            {t('Vigente al')}
            <Fecha value={escrita} onChange={(e) => ver(e.target.value)} onBlur={() => setEscrita(fecha)} />
          </label>
        </div>
        {organigrama.isPending ? <Cargando texto={t('Cargando organigrama…')} />
          : organigrama.isError ? <ErrorApi error={organigrama.error} reintentar={() => void organigrama.refetch()} />
            : <>
              {!raices.length && <Aviso>{t('Aún no hay unidades registradas.')}</Aviso>}
              <Unidades nodos={raices} cargos={cargos} acciones={acciones} />
              {sinUnidad.length > 0 && <div>
                <h3 className="font-semibold text-heading">{t('Cargos de unidades inactivas')}</h3>
                <Cargos cargos={sinUnidad} todos={cargos} acciones={acciones} />
              </div>}
            </>}
      </section>

      <Encargos esAdmin={esAdmin} solicitud={solicitud} onNuevo={() => { setSolicitud(null); setAbierto({ tipo: 'encargo' }) }} />

      {abierto?.tipo === 'unidad' && <UnidadDialog unidad={abierto.unidad} unidades={unidades} {...dialogo} />}
      {abierto?.tipo === 'cargo' && <CargoDialog cargo={abierto.cargo} idUnidad={abierto.idUnidad} unidades={unidades} cargos={cargos} {...dialogo} />}
      {abierto?.tipo === 'ocupacion' && <OcupacionDialog cargo={abierto.cargo} {...dialogo} />}
      {abierto?.tipo === 'cierre' && <CierreOcupacionDialog ocupante={abierto.ocupante} {...dialogo} />}
      {abierto?.tipo === 'encargo' && <EncargoDialog onCerrar={cerrar} onSolicitado={(id) => { setSolicitud(id); cerrar() }} />}
    </div>
  )
}

type Acciones = ((abierto: Abierto) => void) | undefined

function Unidades({ nodos, cargos, acciones }: { nodos: NodoUnidad[]; cargos: Cargo[]; acciones: Acciones }) {
  const t = useTranslate()
  if (!nodos.length) return null
  return (
    <ul className="flex flex-col gap-3">
      {nodos.map(({ unidad, cargos: propios, hijas }) => (
        <li key={unidad.idUnidad} className="rounded-2xl border border-border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-heading">{unidad.nombre} <span className="text-sm font-normal text-muted-foreground">{unidad.codigo}</span></h3>
            {acciones && <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" aria-label={t('Agregar cargo en {unidad}', { unidad: unidad.nombre })} onClick={() => acciones({ tipo: 'cargo', cargo: null, idUnidad: unidad.idUnidad })}><Plus aria-hidden />{t('Cargo')}</Button>
              <Button size="sm" variant="outline" aria-label={t('Editar unidad {codigo}', { codigo: unidad.codigo })} onClick={() => acciones({ tipo: 'unidad', unidad })}><Pencil aria-hidden />{t('Editar')}</Button>
            </div>}
          </div>
          <Cargos cargos={propios} todos={cargos} acciones={acciones} />
          {hijas.length > 0 && <div className="mt-3 border-l-2 border-border pl-4"><Unidades nodos={hijas} cargos={cargos} acciones={acciones} /></div>}
        </li>
      ))}
    </ul>
  )
}

function Cargos({ cargos, todos, acciones }: { cargos: Cargo[]; todos: Cargo[]; acciones: Acciones }) {
  const t = useTranslate()
  const idioma = useLanguage()
  const rango = (desde: string, hasta: string | null) => hasta
    ? t('Del {desde} al {hasta}', { desde: textoFecha(desde, idioma), hasta: textoFecha(hasta, idioma) })
    : t('Desde el {desde}', { desde: textoFecha(desde, idioma) })
  if (!cargos.length) return <p className="mt-2 text-sm text-muted-foreground">{t('Sin cargos vigentes en esta fecha.')}</p>
  return (
    <ul className="mt-2 flex flex-col gap-2">
      {cargos.map((cargo) => (
        <li key={cargo.idCargo} className="rounded-xl bg-panel p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex flex-wrap items-center gap-2 font-medium text-heading">
              {cargo.nombre} <span className="text-sm font-normal text-muted-foreground">{cargo.codigo}</span>
              {cargo.esCritico && <Badge variant="outline">{t('Puesto crítico')}</Badge>}
            </p>
            {acciones && <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" aria-label={t('Asignar persona a {cargo}', { cargo: cargo.nombre })} onClick={() => acciones({ tipo: 'ocupacion', cargo })}><UserPlus aria-hidden />{t('Asignar')}</Button>
              <Button size="sm" variant="outline" aria-label={t('Editar cargo {codigo}', { codigo: cargo.codigo })} onClick={() => acciones({ tipo: 'cargo', cargo })}><Pencil aria-hidden />{t('Editar')}</Button>
            </div>}
          </div>
          <p className="text-sm text-muted-foreground">
            {rango(cargo.vigenciaDesde, cargo.vigenciaHasta)}
            {cargo.idCargoSubrogante !== null && ` · ${t('Subroga: {cargo}', { cargo: todos.find((c) => c.idCargo === cargo.idCargoSubrogante)?.nombre ?? t('Cargo no vigente en la fecha consultada') })}`}
          </p>
          {cargo.ocupantes.length === 0 ? <p className="mt-1 text-sm">{t('Sin ocupante')}</p> : <ul className="mt-1 flex flex-col gap-1">
            {cargo.ocupantes.map((ocupante) => (
              <li key={ocupante.idOcupacion} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{ocupante.nombre} · {rango(ocupante.desde, ocupante.hasta)}</span>
                {acciones && <Button size="sm" variant="ghost" aria-label={t('Cerrar ocupación de {nombre}', { nombre: ocupante.nombre })} onClick={() => acciones({ tipo: 'cierre', ocupante })}>{t('Cerrar ocupación')}</Button>}
              </li>
            ))}
          </ul>}
        </li>
      ))}
    </ul>
  )
}

function Encargos({ esAdmin, solicitud, onNuevo }: { esAdmin: boolean; solicitud: number | null; onNuevo: () => void }) {
  const t = useTranslate()
  const idioma = useLanguage()
  const encargos = useEncargos()
  const [porRevocar, setPorRevocar] = useState<Encargo | null>(null)
  const revocar = useEscrituraOrganigrama(revocarEncargo)
  const origen = useRef<HTMLElement | null>(null)
  const nuevo = useRef<HTMLButtonElement>(null)
  const propio = revocar.error ? mensajeOrganigrama(revocar.error) : undefined
  const columnas: ColumnaTabla<Encargo>[] = [
    { id: 'titular', titulo: t('Titular ausente'), celda: (e) => e.delegante },
    { id: 'reemplazo', titulo: t('Reemplazo'), celda: (e) => e.sustituto },
    { id: 'desde', titulo: t('Desde'), celda: (e) => textoFecha(e.desde, idioma) },
    { id: 'hasta', titulo: t('Hasta'), celda: (e) => textoFecha(e.hasta, idioma) },
    { id: 'motivo', titulo: t('Motivo'), celda: (e) => e.motivo },
    { id: 'estado', titulo: t('Estado'), celda: (e) => <InsigniaEstado tono={TONOS[e.estado]}>{t(e.estado)}</InsigniaEstado> },
    ...(esAdmin ? [{
      id: 'acciones', titulo: t('Acciones'), celda: (e: Encargo) => (e.estado === 'Programado' || e.estado === 'Vigente') &&
        <Button size="sm" variant="outline" aria-label={t('Revocar encargo de {nombre}', { nombre: e.sustituto })} onClick={(evento) => { origen.current = evento.currentTarget; revocar.reset(); setPorRevocar(e) }}>{t('Revocar')}</Button>,
    }] : []),
  ]
  return (
    <section aria-labelledby="encargos" className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="encargos" className="text-lg font-semibold text-heading">{t('Encargos temporales')}</h2>
        {esAdmin && <Button ref={nuevo} variant="outline" onClick={onNuevo}><Plus aria-hidden />{t('Nuevo encargo')}</Button>}
      </div>
      <p className="text-sm text-muted-foreground">{t('Un encargo nuevo aparece aquí cuando otro administrador lo aprueba.')}</p>
      {solicitud !== null && <AvisoRequiereAprobacion idSolicitud={solicitud} />}
      {revocar.isError && <ErrorApi error={revocar.error} mensaje={propio && t(propio)} />}
      <TablaPaginada
        etiqueta={t('Encargos temporales')} columnas={columnas} filas={encargos.data ?? []} claveFila={(e) => e.idEncargo}
        estado={{ cargando: encargos.isPending, error: encargos.error, reintentar: () => void encargos.refetch(), vacio: { titulo: t('No hay encargos registrados.') } }}
      />
      <DialogoConfirmacion
        abierto={porRevocar !== null}
        onAbiertoChange={(abierto) => !abierto && setPorRevocar(null)}
        titulo={t('Revocar encargo')}
        descripcion={porRevocar ? t('{sustituto} dejará de reemplazar a {delegante} de inmediato.', { sustituto: porRevocar.sustituto, delegante: porRevocar.delegante }) : ''}
        textoConfirmar={t('Revocar')}
        destructiva
        procesando={revocar.isPending}
        // Si el encargo quedó revocado su botón ya no está
        onRestaurarFoco={() => (origen.current?.isConnected ? origen.current : nuevo.current)?.focus()}
        onConfirmar={() => { if (porRevocar) revocar.mutate(porRevocar.idEncargo, { onSettled: () => setPorRevocar(null) }) }}
      />
    </section>
  )
}
