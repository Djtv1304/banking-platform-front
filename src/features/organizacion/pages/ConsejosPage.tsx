import { useState } from 'react'
import { Plus } from 'lucide-react'

import { hasAnyRole, useAuthStore } from '@/features/auth'
import { DIGNIDADES, type AvisoGobierno, type Miembro, type Organo } from '@/features/organizacion/api/gobierno.contract'
import { AnularDialog, CeseDialog, CeseSecretarioDialog, DesignarDialog, MiembroDialog, OrganoDialog, RegistroDialog, type Guardado } from '@/features/organizacion/components/DialogosGobierno'
import { ExpedienteDialog } from '@/features/organizacion/components/ExpedienteDialog'
import { Fecha } from '@/features/organizacion/components/FormularioOrganigrama'
import { SeccionComites } from '@/features/organizacion/components/SeccionComites'
import { useGobierno } from '@/features/organizacion/hooks/useGobierno'
import { cargosDe, claveMiembro, dignidadesDe, ESTADO, mensajeAnulacion, NOMBRE_CARGO, plantillaAviso, puedeAnotarRegistro } from '@/features/organizacion/lib/gobierno'
import { textoFecha } from '@/features/organizacion/lib/organigrama'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { fechaEcuador } from '@/shared/lib'
import { Aviso, Button, ErrorApi, InsigniaEstado, TablaPaginada, type ColumnaTabla } from '@/shared/ui'

type Abierto = { tipo: 'organo' | 'miembro' } | { tipo: 'expediente' | 'registro' | 'designar' | 'cese' | 'anular'; miembro: Miembro } | null

export function ConsejosPage() {
  const t = useTranslate()
  const idioma = useLanguage()
  const esAdmin = useAuthStore((s) => hasAnyRole(s.user?.roles ?? [], ['ADMIN']))
  const veExpediente = useAuthStore((s) => hasAnyRole(s.user?.roles ?? [], ['ADMIN', 'AUDITOR']))
  const [fecha, setFecha] = useState(() => fechaEcuador())
  // Al teclear el año llegan fechas como 0002-…: se consulta (y audita) solo con un año plausible
  const [escrita, setEscrita] = useState(fecha)
  const [ultimo, setUltimo] = useState<Guardado | null>(null)
  const [abierto, setAbierto] = useState<Abierto>(null)
  const ver = (valor: string) => {
    setEscrita(valor)
    setUltimo(null)
    if (valor >= '2000') setFecha(valor)
  }
  const gobierno = useGobierno(fecha)
  const organos = gobierno.data?.organos ?? []
  const miembros = gobierno.data?.miembros ?? []
  const organoDe = (m: Miembro) => organos.find((o) => o.idOrgano === m.idOrgano)
  const cerrar = () => setAbierto(null)
  const guardado = (resultado: Guardado) => {
    if (resultado.desde && (resultado.historico || resultado.desde > fecha)) ver(resultado.desde)
    setUltimo(resultado)
    setAbierto(null)
  }
  const dialogo = { onCerrar: cerrar, onGuardado: guardado }
  const dia = (iso: string | null) => iso ? textoFecha(iso, idioma) : '—'

  const columnas: ColumnaTabla<Miembro>[] = [
    { id: 'nombre', titulo: t('Nombre'), celda: (m) => m.nombre },
    { id: 'organo', titulo: t('Órgano'), celda: (m) => organoDe(m)?.nombre ?? '—' },
    { id: 'cargo', titulo: t('Cargo'), celda: (m) => [t(NOMBRE_CARGO[m.cargo]), m.calidad && m.cargo !== 'Gerente' && m.cargo !== 'GerenteSubrogante' && t(m.calidad), m.cargo !== 'Secretario' && m.dignidad && t(m.dignidad)].filter(Boolean).join(' · ') },
    { id: 'registro', titulo: t('Fecha de registro'), celda: (m) => dia(m.fechaRegistro) },
    { id: 'fin', titulo: t('Fin de período'), celda: (m) => dia(m.fechaFin) },
    { id: 'estado', titulo: t('Estado'), celda: (m) => <InsigniaEstado tono={ESTADO[m.estado].tono}>{t(ESTADO[m.estado].texto)}</InsigniaEstado> },
    ...(veExpediente ? [{
      id: 'acciones', titulo: t('Acciones'), celda: (m: Miembro) => <div className="flex flex-wrap gap-2">
        {m.idMiembro !== null && <Button size="sm" variant="outline" aria-label={t('Expediente de {nombre}', { nombre: m.nombre })} onClick={() => setAbierto({ tipo: 'expediente', miembro: m })}>{t('Expediente')}</Button>}
        {esAdmin && <>
        {puedeAnotarRegistro(m) && <Button size="sm" variant="outline" aria-label={t('Anotar registro de {nombre}', { nombre: m.nombre })} onClick={() => setAbierto({ tipo: 'registro', miembro: m })}>{t('Anotar registro')}</Button>}
        {dignidadesDe(m, organoDe(m)).length > 0 && <Button size="sm" variant="outline" aria-label={t('Designar a {nombre}', { nombre: m.nombre })} onClick={() => setAbierto({ tipo: 'designar', miembro: m })}>{t('Designar')}</Button>}
        {m.fechaCese === null && <Button size="sm" variant="outline" aria-label={t('Registrar cese de {nombre}', { nombre: m.nombre })} onClick={() => setAbierto({ tipo: 'cese', miembro: m })}>{t('Registrar cese')}</Button>}
        {m.idMiembro !== null && <Button size="sm" variant="outline" aria-label={t('Anular registro de {nombre}', { nombre: m.nombre })} onClick={() => setAbierto({ tipo: 'anular', miembro: m })}>{t('Anular')}</Button>}
        </>}
      </div>,
    }] : []),
  ]

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] leading-tight font-bold tracking-tight text-heading sm:text-[40px]">{t('Consejos y representantes')}</h1>
          <p className="mt-2 text-base text-muted-foreground">{t('Miembros de los órganos de gobierno, sus períodos y sus puestos.')}</p>
        </div>
        {esAdmin && <div className="flex flex-wrap gap-2">
          <Button size="lg" disabled={!gobierno.isSuccess} onClick={() => setAbierto({ tipo: 'organo' })}><Plus aria-hidden />{t('Nuevo órgano')}</Button>
          <Button size="lg" variant="outline" disabled={!organos.some((o) => cargosDe(o).length)} onClick={() => setAbierto({ tipo: 'miembro' })}><Plus aria-hidden />{t('Registrar miembro')}</Button>
        </div>}
      </header>

      <section aria-labelledby="miembros" className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-6 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="miembros" className="text-lg font-semibold text-heading">{t('Miembros')}</h2>
          <label className="flex flex-col gap-1 text-sm text-muted-foreground">
            {t('Vigente al')}
            <Fecha value={escrita} onChange={(e) => ver(e.target.value)} onBlur={() => setEscrita(fecha)} />
          </label>
        </div>
        <RechazoAnulacion error={ultimo?.rechazo} />
        <AvisosGobierno avisos={[...(ultimo?.avisos ?? []), ...(gobierno.data?.avisos ?? [])]} asume={ultimo?.asume} organos={organos} miembros={miembros} />
        <TablaPaginada
          etiqueta={t('Consejos y representantes')} columnas={columnas} filas={miembros} claveFila={claveMiembro}
          estado={{ cargando: gobierno.isPending, error: gobierno.error, reintentar: () => void gobierno.refetch(), vacio: { titulo: t('No hay miembros en esta fecha.') } }}
        />
      </section>

      <SeccionComites fecha={fecha} esAdmin={esAdmin} onVerDesde={ver} />

      {abierto?.tipo === 'organo' && <OrganoDialog {...dialogo} />}
      {abierto?.tipo === 'miembro' && gobierno.data && <MiembroDialog gobierno={gobierno.data} {...dialogo} />}
      {abierto && 'miembro' in abierto && <DialogoFila abierto={abierto} organo={organoDe(abierto.miembro)} esAdmin={esAdmin} {...dialogo} />}
    </div>
  )
}

function DialogoFila({ abierto: { tipo, miembro }, organo, esAdmin, ...dialogo }: {
  abierto: Extract<Abierto, { miembro: Miembro }>
  organo: Organo | undefined
  esAdmin: boolean
  onCerrar: () => void
  onGuardado: (guardado: Guardado) => void
}) {
  const { idMiembro, idDignidad } = miembro
  if (idMiembro === null) return idDignidad !== null && <CeseSecretarioDialog miembro={miembro} idDignidad={idDignidad} {...dialogo} />
  if (tipo === 'expediente') return <ExpedienteDialog tipo="miembros" id={idMiembro} nombre={miembro.nombre} esAdmin={esAdmin} onCerrar={dialogo.onCerrar} />
  if (tipo === 'registro') return <RegistroDialog miembro={miembro} idMiembro={idMiembro} {...dialogo} />
  if (tipo === 'designar') return <DesignarDialog miembro={miembro} idMiembro={idMiembro} puestos={dignidadesDe(miembro, organo)} {...dialogo} />
  if (tipo === 'anular') return <AnularDialog miembro={miembro} idMiembro={idMiembro} {...dialogo} />
  return <CeseDialog miembro={miembro} idMiembro={idMiembro} {...dialogo} />
}

export function RechazoAnulacion({ error }: { error?: unknown }) {
  const t = useTranslate()
  if (!error) return null
  const propio = mensajeAnulacion(error)
  return <ErrorApi error={error} mensaje={propio && t(propio)} />
}

/** Lo que el servidor avisa sin bloquear. Un código que la pantalla no conoce nunca se muestra solo. */
export function AvisosGobierno({ avisos, asume, organos, miembros }: { avisos: AvisoGobierno[]; asume?: Miembro | null; organos: Organo[]; miembros: Miembro[] }) {
  const t = useTranslate()
  const idioma = useLanguage()
  const textoParametro = (valor: number | string) => {
    if (typeof valor === 'number') return valor
    const dignidad = DIGNIDADES.find((d) => d === valor)
    if (dignidad) return t(dignidad)
    return /^\d{4}-\d{2}-\d{2}$/.test(valor) ? textoFecha(valor, idioma) : valor
  }
  const lineas = avisos.map((aviso) => {
    const plantilla = plantillaAviso(aviso)
    if (!plantilla) return t('Aviso sin descripción en esta pantalla ({codigo}).', { codigo: aviso.codigo })
    const valores = Object.fromEntries(Object.entries(aviso.parametros).map(([clave, valor]) => [clave, textoParametro(valor)]))
    const nombre = miembros.find((m) => m.idMiembro !== null && m.idMiembro === aviso.idMiembro)?.nombre ?? t('Un miembro')
    const organo = organos.find((o) => o.idOrgano === aviso.idOrgano)?.nombre
    return [organo, t(plantilla, { ...valores, nombre })].filter(Boolean).join(': ')
  })
  if (asume) lineas.unshift(asume.fechaFin ? t('{nombre} asume el cargo hasta el {fecha}.', { nombre: asume.nombre, fecha: textoFecha(asume.fechaFin, idioma) }) : t('{nombre} asume el cargo.', { nombre: asume.nombre }))
  if (!lineas.length) return null
  return (
    <Aviso>
      {/* El aviso de un cese llega también al releer el listado */}
      <ul className="flex flex-col gap-1">{[...new Set(lineas)].map((linea) => <li key={linea}>{linea}</li>)}</ul>
    </Aviso>
  )
}
