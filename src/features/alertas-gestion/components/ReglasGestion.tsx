import { useState } from 'react'
import { Pencil } from 'lucide-react'

import type { ReglaGestion } from '@/features/alertas-gestion/api/alertas-gestion.contract'
import { DialogoRegla } from '@/features/alertas-gestion/components/DialogoRegla'
import { useReglasGestion, useSolicitarCambioRegla } from '@/features/alertas-gestion/hooks/useAlertasGestion'
import { fechaHora, NOMBRE_TIPO, nombreRegla, significadoUmbral, valorConUnidad } from '@/features/alertas-gestion/lib/presentacion'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { AvisoRequiereAprobacion, Button, InsigniaEstado, TablaPaginada, type ColumnaTabla } from '@/shared/ui'

/** Reglas vigentes. Editar pide el cambio a otra persona: aquí nunca se muestra el valor pedido como vigente. */
export function ReglasGestion({ puedeEditar }: { puedeEditar: boolean }) {
  const t = useTranslate()
  const idioma = useLanguage()
  const reglas = useReglasGestion()
  const solicitud = useSolicitarCambioRegla()
  const [editando, setEditando] = useState<ReglaGestion | null>(null)
  const [idSolicitud, setIdSolicitud] = useState<number | null>(null)

  const columnas: ColumnaTabla<ReglaGestion>[] = [
    {
      id: 'regla',
      titulo: t('Regla'),
      celda: (regla) => (
        <div className="max-w-sm">
          <p className="font-medium">{nombreRegla(regla.codigo, regla.nombre, t)}</p>
          <p className="text-xs text-muted-foreground">{significadoUmbral(regla.codigo, t)}</p>
          {!regla.conFuente && <p className="mt-1 text-xs">{t('Todavía no hay pólizas registradas en el sistema: esta regla no se puede activar.')}</p>}
        </div>
      ),
    },
    { id: 'umbral', titulo: t('Umbral'), derecha: true, celda: (regla) => <span className="whitespace-nowrap">{valorConUnidad(regla.umbral, regla.unidad, idioma, t)}</span> },
    { id: 'frecuencia', titulo: t('Se revisa'), celda: (regla) => <span className="whitespace-nowrap">{t('Cada {minutos} min', { minutos: regla.frecuenciaMinutos })}</span> },
    {
      id: 'responsable',
      titulo: t('Responsable'),
      celda: (regla) =>
        regla.idUsuarioResponsable === null && regla.idCargoResponsable === null
          ? t('Sin responsable')
          : `${regla.nombreResponsable ?? t('Sin nombre disponible')} · ${t(NOMBRE_TIPO[regla.idCargoResponsable === null ? 'usuario' : 'cargo'])}`,
    },
    { id: 'activa', titulo: t('Estado'), celda: (regla) => <InsigniaEstado tono={regla.activa ? 'exito' : 'neutro'}>{regla.activa ? t('Activa') : t('Inactiva')}</InsigniaEstado> },
    { id: 'evaluacion', titulo: t('Última revisión'), celda: (regla) => (regla.ultimaEvaluacionUtc ? fechaHora(regla.ultimaEvaluacionUtc, idioma) : t('Todavía no')) },
    ...(puedeEditar
      ? [{
          id: 'acciones',
          titulo: t('Acciones'),
          celda: (regla: ReglaGestion) => (
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-label={t('Editar la regla {nombre}', { nombre: nombreRegla(regla.codigo, regla.nombre, t) })}
              onClick={() => {
                solicitud.limpiar()
                setIdSolicitud(null)
                setEditando(regla)
              }}
            >
              <Pencil aria-hidden className="size-4" />
              {t('Editar')}
            </Button>
          ),
        }]
      : []),
  ]

  return (
    <section aria-label={t('Reglas de las alertas')} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
      <p className="text-sm text-muted-foreground">
        {puedeEditar ? t('Todo cambio necesita la aprobación de otra persona.') : t('Solo administración puede pedir cambios en las reglas.')}
      </p>
      {idSolicitud !== null && <AvisoRequiereAprobacion idSolicitud={idSolicitud} />}
      <TablaPaginada
        etiqueta={t('Reglas de las alertas')}
        columnas={columnas}
        filas={reglas.data ?? []}
        claveFila={(regla) => regla.codigo}
        estado={{ cargando: reglas.isPending, error: reglas.error, reintentar: () => void reglas.refetch(), vacio: { titulo: t('No hay reglas configuradas.') } }}
        anchoMinimo="min-w-[960px]"
      />
      {editando && (
        <DialogoRegla
          regla={editando}
          procesando={solicitud.procesando}
          error={solicitud.error}
          onCerrar={() => setEditando(null)}
          onGuardar={(entrada) =>
            solicitud.enviar(editando.codigo, entrada, (id) => {
              setEditando(null)
              setIdSolicitud(id)
            })}
        />
      )}
    </section>
  )
}
