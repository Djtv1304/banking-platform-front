import { useState } from 'react'
import { Plus } from 'lucide-react'

import { hasAnyRole, useAuthStore } from '@/features/auth'
import type { AvisoComite, Comite, Integrante } from '@/features/organizacion/api/comites.contract'
import { AnularIntegranteDialog, ComiteDialog, IntegranteDialog, SalidaDialog, type GuardadoComite } from '@/features/organizacion/components/DialogosComites'
import { ExpedienteDialog } from '@/features/organizacion/components/ExpedienteDialog'
import { useComites } from '@/features/organizacion/hooks/useComites'
import { ESTADO_INTEGRANTE, mensajeAnulacionComite, NOMBRE_CALIDAD, NOMBRE_FUNCION, nombreParametro, plantillaAvisoComite } from '@/features/organizacion/lib/comites'
import { textoFecha } from '@/features/organizacion/lib/organigrama'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, ErrorApi, InsigniaEstado, TablaPaginada, type ColumnaTabla } from '@/shared/ui'

type Abierto = { tipo: 'comite' | 'integrante' } | { tipo: 'expediente' | 'salida' | 'anular'; integrante: Integrante } | null

/** Comités, comisiones y cargos de control, a la misma fecha que el resto de la página. */
export function SeccionComites({ fecha, esAdmin, onVerDesde }: { fecha: string; esAdmin: boolean; onVerDesde: (fecha: string) => void }) {
  const t = useTranslate()
  const idioma = useLanguage()
  const veExpediente = useAuthStore((s) => hasAnyRole(s.user?.roles ?? [], ['ADMIN', 'AUDITOR']))
  const [abierto, setAbierto] = useState<Abierto>(null)
  const [ultimo, setUltimo] = useState<(GuardadoComite & { fecha: string }) | null>(null)
  const consulta = useComites(fecha)
  const comites = consulta.data?.comites ?? []
  const integrantes = consulta.data?.integrantes ?? []
  // Lo que dejó la última escritura solo vale para la fecha en que se ve
  const reciente = ultimo?.fecha === fecha ? ultimo : null
  const nombreDe = (i: Integrante) => i.nombre ?? t('Sin nombre disponible')
  const dia = (iso: string | null) => iso ? textoFecha(iso, idioma) : '—'
  const guardado = ({ desde, ...resultado }: GuardadoComite) => {
    const destino = desde && desde > fecha ? desde : fecha
    if (destino !== fecha) onVerDesde(destino)
    setUltimo({ ...resultado, fecha: destino })
    setAbierto(null)
  }
  const dialogo = { onCerrar: () => setAbierto(null), onGuardado: guardado }

  const columnas: ColumnaTabla<Integrante>[] = [
    { id: 'nombre', titulo: t('Nombre'), celda: nombreDe },
    { id: 'comite', titulo: t('Comité'), celda: (i) => comites.find((c) => c.idComite === i.idComite)?.nombre ?? '—' },
    { id: 'funcion', titulo: t('Función'), celda: (i) => [t(NOMBRE_FUNCION[i.funcion]), t(NOMBRE_CALIDAD[i.calidad]), i.puesto && t(i.puesto), !i.conVoto && t('Solo voz')].filter(Boolean).join(' · ') },
    { id: 'desde', titulo: t('Desde'), celda: (i) => dia(i.desde) },
    { id: 'hasta', titulo: t('Hasta'), celda: (i) => dia(i.fechaCese ?? i.hasta) },
    { id: 'estado', titulo: t('Estado'), celda: (i) => <InsigniaEstado tono={ESTADO_INTEGRANTE[i.estado].tono}>{t(ESTADO_INTEGRANTE[i.estado].texto)}</InsigniaEstado> },
    ...(veExpediente ? [{
      id: 'acciones', titulo: t('Acciones'), celda: (i: Integrante) => <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" aria-label={t('Expediente de {nombre}', { nombre: nombreDe(i) })} onClick={() => setAbierto({ tipo: 'expediente', integrante: i })}>{t('Expediente')}</Button>
        {esAdmin && <>
        {i.fechaCese === null && <Button size="sm" variant="outline" aria-label={t('Registrar salida de {nombre}', { nombre: nombreDe(i) })} onClick={() => setAbierto({ tipo: 'salida', integrante: i })}>{t('Registrar salida')}</Button>}
        <Button size="sm" variant="outline" aria-label={t('Anular integrante {nombre}', { nombre: nombreDe(i) })} onClick={() => setAbierto({ tipo: 'anular', integrante: i })}>{t('Anular')}</Button>
        </>}
      </div>,
    }] : []),
  ]

  return (
    <section aria-labelledby="comites" className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-6 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="comites" className="text-lg font-semibold text-heading">{t('Comités y comisiones')}</h2>
        {esAdmin && <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={!consulta.isSuccess} onClick={() => setAbierto({ tipo: 'comite' })}><Plus aria-hidden />{t('Nuevo comité')}</Button>
          <Button size="sm" variant="outline" disabled={!comites.length} onClick={() => setAbierto({ tipo: 'integrante' })}><Plus aria-hidden />{t('Añadir integrante')}</Button>
        </div>}
      </div>
      <RechazoAnulacionIntegrante error={reciente?.rechazo} />
      <AvisosComites avisos={[...(reciente?.avisos ?? []), ...(consulta.data?.avisos ?? [])]} comites={comites} integrantes={integrantes} />
      <TablaPaginada
        etiqueta={t('Comités y comisiones')} columnas={columnas} filas={integrantes} claveFila={(i) => i.idIntegrante}
        estado={{ cargando: consulta.isPending, error: consulta.error, reintentar: () => void consulta.refetch(), vacio: { titulo: t('No hay integrantes en esta fecha.') } }}
      />

      {abierto?.tipo === 'comite' && <ComiteDialog {...dialogo} />}
      {abierto?.tipo === 'integrante' && consulta.data && <IntegranteDialog comites={consulta.data} {...dialogo} />}
      {abierto?.tipo === 'expediente' && <ExpedienteDialog tipo="integrantes" id={abierto.integrante.idIntegrante} nombre={nombreDe(abierto.integrante)} esAdmin={esAdmin} onCerrar={dialogo.onCerrar} />}
      {abierto?.tipo === 'salida' && <SalidaDialog integrante={abierto.integrante} nombre={nombreDe(abierto.integrante)} {...dialogo} />}
      {abierto?.tipo === 'anular' && <AnularIntegranteDialog integrante={abierto.integrante} nombre={nombreDe(abierto.integrante)} {...dialogo} />}
    </section>
  )
}

export function RechazoAnulacionIntegrante({ error }: { error?: unknown }) {
  const t = useTranslate()
  if (!error) return null
  const propio = mensajeAnulacionComite(error)
  return <ErrorApi error={error} mensaje={propio && t(propio)} />
}

/** Lo que el servidor avisa sin bloquear. Un código que la pantalla no conoce nunca se muestra solo. */
export function AvisosComites({ avisos, comites, integrantes }: { avisos: AvisoComite[]; comites: Comite[]; integrantes: Integrante[] }) {
  const t = useTranslate()
  const idioma = useLanguage()
  const lineas = avisos.map((aviso) => {
    const comite = comites.find((c) => c.idComite === aviso.idComite)?.nombre
    const plantilla = plantillaAvisoComite(aviso)
    if (!plantilla) return [comite, t('Aviso sin descripción en esta pantalla ({codigo}).', { codigo: aviso.codigo })].filter(Boolean).join(': ')
    const texto = (clave: string, valor: unknown) => {
      if (typeof valor === 'number') return valor
      const nombre = nombreParametro(clave, valor)
      if (nombre) return t(nombre)
      return /^\d{4}-\d{2}-\d{2}$/.test(String(valor)) ? textoFecha(String(valor), idioma) : String(valor)
    }
    const valores = Object.fromEntries(Object.entries(aviso.parametros).map(([clave, valor]) => [clave, texto(clave, valor)]))
    const nombre = integrantes.find((i) => i.idIntegrante === aviso.idIntegrante)?.nombre ?? t('Un integrante')
    return [comite, t(plantilla, { ...valores, nombre })].filter(Boolean).join(': ')
  })
  if (!lineas.length) return null
  return (
    <Aviso>
      <ul className="flex flex-col gap-1">{[...new Set(lineas)].map((linea) => <li key={linea}>{linea}</li>)}</ul>
    </Aviso>
  )
}
