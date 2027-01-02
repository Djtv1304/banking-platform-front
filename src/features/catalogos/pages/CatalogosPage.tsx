import { useId, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Eye } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { descriptorCatalogo } from '@/features/catalogos/lib/descriptor'
import { cn } from '@/shared/lib'
import { Aviso, Button, Cargando } from '@/shared/ui'
import { usePuedeFuncion, hasAnyRole, hasPermission, PERMISOS, useAuthStore, usePermisos } from '@/features/auth'
import { CATALOGOS_ROLES } from '@/features/catalogos/api/catalogos.contract'
import { GeografiaEcuador } from '@/features/catalogos/components/GeografiaEcuador'
import { CatalogosPropios } from '@/features/catalogos/components/CatalogosPropios'
import { CatalogosOficiales } from '@/features/catalogos/components/CatalogosOficiales'
import { HomologacionesCiiu } from '@/features/catalogos/components/HomologacionesCiiu'
import { HorariosCanal } from '@/features/catalogos/components/HorariosCanal'
import { ImportarCiiu } from '@/features/catalogos/components/ImportarCiiu'
import { ImportarGeografia } from '@/features/catalogos/components/ImportarGeografia'
import { TablaCatalogo, type ConfirmacionCatalogo } from '@/features/catalogos/components/TablaCatalogo'
import { presentarConfirmacion } from '@/features/catalogos/lib/confirmacion'
import { TiposPropios } from '@/features/catalogos/components/TiposPropios'
import { TiposDocumentoCatalogo } from '@/features/catalogos/components/TiposDocumentoCatalogo'
import { useActividadesEconomicas, useCatalogosAdministrables } from '@/features/catalogos/hooks/useCatalogos'
import { mensajeErrorCatalogoLocalizado } from '@/features/catalogos/lib/mensajes'

/**
 * Catálogos con datos externos a la organización (países, canales, denominaciones…). Los de
 * productos (tasas, comisiones y recargos, seguros, amortización, redes y BIN) están en la
 * pestaña de cada producto; agencias y plan de cuentas tienen su propia pantalla. ADMIN edita y activa o desactiva; ASESOR consulta.
 * El catálogo elegido va en la URL (?catalogo=) para poder compartir el enlace.
 */
export function CatalogosPage() {
  const t = useTranslate()
  const language = useLanguage()
  const tKnown = useTranslateKnown()
  const anterior = hasPermission(usePermisos(), PERMISOS.catalogosEditar)
  const editar = usePuedeFuncion('catalogos.editar', anterior)
  const crear = usePuedeFuncion('catalogos.crear', anterior)
  const eliminar = usePuedeFuncion('catalogos.eliminar', anterior)
  const esAdmin = editar || crear || eliminar
  const roles = useAuthStore((s) => s.user?.roles)
  const consultar = usePuedeFuncion('catalogos.consultar', hasAnyRole(roles ?? [], CATALOGOS_ROLES.consultar))
  const publicadorCiiu = useAuthStore((s) => s.user?.administradorPlataforma
    ? `${s.user.idUsuario}:${s.user.idOrganizacion ?? ''}`
    : null)
  // Los tipos de documento son comunes a todas las cooperativas
  const esPlataforma = !!useAuthStore((s) => s.user?.administradorPlataforma)
  const todos = useCatalogosAdministrables()
  // Productos y cajas tienen su propia pantalla: aquí solo los datos externos
  const catalogos = { ...todos, data: todos.data.filter((c) => c.ambito !== 'productos' && c.ambito !== 'cajas') }
  const [parametros, setParametros] = useSearchParams()
  const clave = parametros.get('catalogo') ?? catalogos.data[0]?.clave ?? null
  const division = parametros.get('division') ?? ''
  const catalogo = catalogos.data.find((c) => c.clave === clave) ?? null
  const [confirmacion, setConfirmacion] = useState<ConfirmacionCatalogo | null>(null)

  const elegir = (nueva: string) => {
    setConfirmacion(null)
    setParametros({ catalogo: nueva }, { replace: true })
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t('Catálogos')}</h1>
          <p className="mt-2 text-base text-muted-foreground">
            {tKnown('Datos externos a la organización que usan los formularios de la app. Lo que ya está en uso no se borra: se desactiva. Solo se puede eliminar un registro que nadie usa, y únicamente en los catálogos que lo permiten.')}
          </p>
        </div>
        {!esAdmin && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Eye className="size-4" aria-hidden />
            {t('Solo consulta')}
          </p>
        )}
      </header>

      {catalogos.isError ? (
        <Aviso tono="error">{mensajeErrorCatalogoLocalizado(toApiError(catalogos.error), tKnown)}</Aviso>
      ) : catalogos.isPending ? (
        <Cargando texto={t('Cargando catálogos…')} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
          <nav aria-label={t('Catálogos')} className="flex gap-2 overflow-x-auto lg:sticky lg:top-4 lg:flex-col lg:self-start">
            <Button variant="ghost" type="button" onClick={() => elegir('tipos-documento')}>{t('Tipos de documento')}</Button>
            {consultar && <Button variant="ghost" type="button" onClick={() => elegir('geografia-ecuador')}>{t('Cantones y parroquias')}</Button>}
            {consultar && <Button variant="ghost" type="button" onClick={() => elegir('propios')}>{t('Catálogos propios')}</Button>}
            {consultar && <Button variant="ghost" type="button" onClick={() => elegir('tipos-transaccion')}>{t('Tipos de transacción')}</Button>}
            {consultar && <Button variant="ghost" type="button" onClick={() => elegir('oficiales')}>{tKnown('Catálogos oficiales')}</Button>}
            {catalogos.data.map((c) => (
              <button
                key={c.clave}
                type="button"
                onClick={() => elegir(c.clave)}
                aria-current={c.clave === clave ? 'page' : undefined}
                className={cn(
                  'shrink-0 rounded-xl px-3 py-2 text-left text-sm whitespace-nowrap',
                  c.clave === clave ? 'bg-primary/15 font-semibold text-heading' : 'text-muted-foreground hover:bg-muted',
                )}
              >
                {descriptorCatalogo(language, c.clave, 'nombre', c.nombre)}
              </button>
            ))}
          </nav>
          {/* Una sola columna: el aviso de confirmación se apila sobre la tabla y no la empuja a otra fila */}
          <div className="flex min-w-0 flex-col gap-4">
            {confirmacion && <Aviso>{presentarConfirmacion(confirmacion, language)}</Aviso>}
            {clave === 'tipos-documento' && <TiposDocumentoCatalogo crear={crear && esPlataforma} editar={editar && esPlataforma} />}
            {clave === 'geografia-ecuador' && consultar && <GeografiaEcuador />}
            {clave === 'propios' && consultar && <CatalogosPropios puedeEditar={crear} />}
            {clave === 'tipos-transaccion' && consultar && <TiposPropios puedeCrear={crear} puedeEditar={editar} />}
            {clave === 'oficiales' && consultar && <CatalogosOficiales puedePublicar={crear && esPlataforma} />}
            {clave === 'geografia-ecuador' && crear && publicadorCiiu && <ImportarGeografia key={publicadorCiiu} />}
            {clave === 'actividades-economicas' && crear && publicadorCiiu && <ImportarCiiu key={publicadorCiiu} />}
            {clave === 'actividades-economicas' && consultar && (
              <SelectorHomologacionesCiiu key={division} division={division} puedeCrear={crear} />
            )}
            {clave === 'canales' && consultar && <HorariosCanal puedeEditar={editar} />}
            {catalogo && (
              <TablaCatalogo
                key={catalogo.clave}
                catalogo={catalogo}
                esAdmin={esAdmin}
                onConfirmar={setConfirmacion}
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function SelectorHomologacionesCiiu({ division, puedeCrear }: { division: string; puedeCrear: boolean }) {
  const t = useTranslate()
  const idSelector = useId()
  const [idActividad, setIdActividad] = useState<string>()
  const actividades = useActividadesEconomicas()
  if (actividades.isPending) return <Cargando texto={t('Cargando actividades…')} />
  if (actividades.isError) return <Aviso tono="error">{t('No se pudieron cargar las divisiones CIIU.')}</Aviso>

  const divisiones = actividades.data.filter((actividad) => /^\d{2}$/.test(actividad.codigoCiiu ?? ''))
  const seleccionada = idActividad === undefined
    ? divisiones.find((actividad) => actividad.codigoCiiu === division)
    : divisiones.find((actividad) => String(actividad.idActividadEconomica) === idActividad)
  return (
    <section className="grid gap-3 rounded-xl border bg-card p-4">
      <label htmlFor={idSelector} className="font-semibold text-heading">{t('Equivalencias CIIU')}</label>
      {divisiones.length === 0 ? (
        <Aviso>{t('No hay divisiones CIIU vigentes.')}</Aviso>
      ) : (
        <select
          id={idSelector}
          value={seleccionada?.idActividadEconomica ?? ''}
          onChange={(evento) => setIdActividad(evento.target.value)}
          className="w-full min-w-0 rounded-lg border bg-field px-3 py-2 text-sm text-heading"
        >
          <option value="">{t('Selecciona una división CIIU')}</option>
          {divisiones.map((actividad) => (
            <option key={actividad.idActividadEconomica} value={actividad.idActividadEconomica}>
              {actividad.codigoCiiu} · {actividad.descripcion}
            </option>
          ))}
        </select>
      )}
      {seleccionada && <HomologacionesCiiu actividad={seleccionada} puedeConsultar puedeCrear={puedeCrear} />}
    </section>
  )
}
