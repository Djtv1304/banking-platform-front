import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Eye } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { cn } from '@/shared/lib'
import { Aviso, Button, Cargando } from '@/shared/ui'
import { usePuedeFuncion, hasPermission, PERMISOS, usePermisos } from '@/features/auth'
import { TablaCatalogo } from '@/features/catalogos/components/TablaCatalogo'
import { TiposDocumentoCatalogo } from '@/features/catalogos/components/TiposDocumentoCatalogo'
import { useCatalogosAdministrables } from '@/features/catalogos/hooks/useCatalogos'
import { mensajeErrorCatalogo } from '@/features/catalogos/lib/mensajes'

/**
 * Catálogos con datos externos a la organización (países, canales, denominaciones…). Los de
 * productos (tasas, comisiones y recargos, seguros, amortización, redes y BIN) están en la
 * pestaña de cada producto; agencias y plan de cuentas tienen su propia pantalla. ADMIN edita y activa o desactiva; ASESOR consulta.
 * El catálogo elegido va en la URL (?catalogo=) para poder compartir el enlace.
 */
export function CatalogosPage() {
  const anterior = hasPermission(usePermisos(), PERMISOS.catalogosEditar)
  const editar = usePuedeFuncion('catalogos.editar', anterior)
  const crear = usePuedeFuncion('catalogos.crear', anterior)
  const eliminar = usePuedeFuncion('catalogos.eliminar', anterior)
  const esAdmin = editar || crear || eliminar
  const todos = useCatalogosAdministrables()
  const catalogos = { ...todos, data: todos.data.filter((c) => c.ambito !== 'productos') }
  const [parametros, setParametros] = useSearchParams()
  const clave = parametros.get('catalogo') ?? catalogos.data[0]?.clave ?? null
  const catalogo = catalogos.data.find((c) => c.clave === clave) ?? null
  const [confirmacion, setConfirmacion] = useState<string | null>(null)

  const elegir = (nueva: string) => {
    setConfirmacion(null)
    setParametros({ catalogo: nueva }, { replace: true })
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">Catálogos</h1>
          <p className="mt-2 text-base text-muted-foreground">
            Datos externos a la organización que usan los formularios de la app. Nada se borra: se desactiva.
          </p>
        </div>
        {!esAdmin && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Eye className="size-4" aria-hidden />
            Solo consulta
          </p>
        )}
      </header>

      {catalogos.isError ? (
        <Aviso tono="error">{mensajeErrorCatalogo(toApiError(catalogos.error))}</Aviso>
      ) : catalogos.isPending ? (
        <Cargando texto="Cargando catálogos…" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
          <nav aria-label="Catálogos" className="flex gap-2 overflow-x-auto lg:flex-col">
            <Button variant="ghost" type="button" onClick={() => elegir('tipos-documento')}>Tipos de documento</Button>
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
                {c.nombre}
              </button>
            ))}
          </nav>
          {confirmacion && (
            <div className="lg:col-start-2">
              <Aviso>{confirmacion}</Aviso>
            </div>
          )}
          {clave === 'tipos-documento' && <TiposDocumentoCatalogo crear={crear} editar={editar} />}
          {catalogo && (
            <TablaCatalogo
              key={catalogo.clave}
              catalogo={catalogo}
              esAdmin={esAdmin}
              onConfirmar={setConfirmacion}
            />
          )}
        </div>
      )}
    </div>
  )
}
