import { useTranslate } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { LoaderCircle, MapPin, Plus, Star } from 'lucide-react'
import { Badge, Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui'
import type { Message } from '@/shared/i18n/catalog'
import { ErrorCliente } from '@/features/clientes/components/ErrorCliente'
import { useMensajeErrorCliente } from '@/features/clientes/hooks/useMensajeErrorCliente'
import { useTiposDireccion } from '@/features/catalogos'
import type { DireccionGestion, DireccionNueva } from '@/features/clientes/api/direcciones.contract'
import { useDirecciones } from '@/features/clientes/hooks/useDirecciones'
import { accionesDireccion, cambiosDireccion } from '@/features/clientes/lib/direcciones'
import { DireccionForm } from '@/features/clientes/components/DireccionForm'
import { AvisoOcultamiento, PanelRevelacion } from '@/features/clientes/components/CampoEnmascarado'
import { usePuedeVerSensible, useRevelacion } from '@/features/clientes/hooks/useRevelacion'

interface Props { idCliente: number; soloLectura?: boolean }
type Confirmacion = { accion: 'principal' | 'baja'; direccion: DireccionGestion }
/** E5-05 · Las direcciones llegan enmascaradas; completas se piden todas juntas con MFA */
const CAMPOS_DIRECCIONES = ['direcciones'] as const

export function GestionDirecciones({ idCliente, soloLectura = false }: Props) {
  const t = useTranslate()
  const mensajeError = useMensajeErrorCliente()
  const { consulta, alta, edicion, baja, pendiente } = useDirecciones(idCliente)
  const { data: tipos } = useTiposDireccion()
  const nombreTipo = (codigo: string) => tipos.find((tipo) => tipo.codigo === codigo)?.nombre ?? codigo
  const [formulario, setFormulario] = useState<DireccionGestion | 'nueva' | null>(null)
  const [confirmacion, setConfirmacion] = useState<Confirmacion | null>(null)
  const [error, setError] = useState<{ causa: unknown; mensajeAlternativo: Message } | null>(null)
  const [mensaje, setMensaje] = useState<Message | null>(null)
  const puedeVerSensible = usePuedeVerSensible()
  const revelacion = useRevelacion(idCliente, CAMPOS_DIRECCIONES)
  const completas = revelacion.estado.fase === 'visible' ? revelacion.estado.datos?.direcciones ?? [] : []
  const visible = (direccion: DireccionGestion) => completas.find((d) => d.idDireccion === direccion.idDireccion) ?? direccion
  const activas = (consulta.data ?? []).filter((d) => d.estado === 'Activo').sort((a, b) => Number(b.esPrincipal) - Number(a.esPrincipal))
  const inactivas = (consulta.data ?? []).filter((d) => d.estado !== 'Activo')
  const bloqueado = pendiente || consulta.isFetching || consulta.isError || soloLectura
  const abrir = (direccion: DireccionGestion | 'nueva') => { setError(null); setMensaje(null); setFormulario(direccion) }

  async function guardar(body: DireccionNueva) {
    setError(null)
    try {
      if (formulario === 'nueva') await alta.mutateAsync(body)
      else if (formulario) {
        const cambios = cambiosDireccion(formulario, body)
        if (!Object.keys(cambios).length) { setFormulario(null); setMensaje("No había cambios para guardar."); return }
        await edicion.mutateAsync({ id: formulario.idDireccion, body: cambios })
      }
      setFormulario(null)
      setMensaje("Dirección guardada correctamente.")
    } catch (causa) {
      setError({ causa, mensajeAlternativo: 'No se pudo guardar la dirección. Tu borrador se conserva.' })
    }
  }

  async function confirmar() {
    if (!confirmacion) return
    setError(null)
    try {
      if (confirmacion.accion === 'principal') {
        await edicion.mutateAsync({ id: confirmacion.direccion.idDireccion, body: { esPrincipal: true } })
        setMensaje("La dirección principal se actualizó correctamente.")
      } else {
        await baja.mutateAsync(confirmacion.direccion.idDireccion)
        setMensaje("Dirección eliminada del listado activo.")
      }
      setConfirmacion(null)
    } catch (causa) {
      setError({ causa, mensajeAlternativo: 'No se pudo completar la operación. Inténtalo nuevamente.' })
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t(activas.length === 1 ? '{cantidad} dirección activa' : '{cantidad} direcciones activas', { cantidad: activas.length })}</p>
        {!soloLectura && <Button type="button" disabled={bloqueado || !consulta.data} onClick={() => abrir('nueva')}><Plus className="size-4" />{t("Agregar dirección")}</Button>}
      </div>
      {mensaje && <p role="status" className="rounded-xl border border-border bg-muted p-3 text-sm text-heading">{t(mensaje)}</p>}
      {soloLectura && <p className="text-sm text-muted-foreground">{t("Direcciones disponibles solo para consulta.")}</p>}
      {puedeVerSensible && (consulta.data?.length ?? 0) > 0 && revelacion.estado.fase === 'cerrado' &&
        <Button type="button" size="sm" variant="outline" className="self-start" onClick={revelacion.abrir}
          aria-label={t("Mostrar valor completo: {etiqueta}", { etiqueta: t("las direcciones") })}>{t("Mostrar valor completo")}</Button>}
      <PanelRevelacion id={`revelar-direcciones-${idCliente}`} etiqueta="las direcciones" control={revelacion} />
      {revelacion.estado.fase === 'visible' && <div className="flex flex-wrap items-center gap-3">
        <AvisoOcultamiento />
        <Button type="button" size="sm" variant="outline" onClick={revelacion.ocultar} aria-label={t("Ocultar las direcciones")}>{t("Ocultar")}</Button>
      </div>}
      {consulta.isPending && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />{t('Cargando direcciones…')}</p>}
      {consulta.isError && <ErrorCliente error={consulta.error} reintentar={consulta.isFetching ? undefined : () => void consulta.refetch()} />}
      {!consulta.isPending && !consulta.isError && activas.length === 0 && <p className="text-sm text-muted-foreground">{t("El cliente no tiene direcciones activas.")}</p>}
      <ul className="flex flex-col gap-3">
        {activas.map((direccion) => <DireccionCard key={direccion.idDireccion} direccion={visible(direccion)} nombreTipo={nombreTipo(direccion.tipoDireccion)} bloqueado={bloqueado}
          onEditar={soloLectura ? undefined : () => abrir(direccion)}
          onAccion={soloLectura ? undefined : (accion) => { setError(null); setMensaje(null); setConfirmacion({ accion, direccion }) }} />)}
      </ul>
      {inactivas.length > 0 && <details className="rounded-xl border border-border p-4">
        <summary className="cursor-pointer text-sm font-semibold text-heading">{t('Direcciones retiradas')} ({inactivas.length})</summary>
        <ul className="mt-4 flex flex-col gap-3">{inactivas.map((direccion) => <DireccionCard key={direccion.idDireccion} direccion={visible(direccion)} nombreTipo={nombreTipo(direccion.tipoDireccion)} bloqueado />)}</ul>
      </details>}
      <Dialog open={formulario !== null} onOpenChange={(open) => { if (!open && !pendiente) setFormulario(null) }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl" showCloseButton={!pendiente}>
          <DialogHeader>
            <DialogTitle>{formulario === 'nueva' ? t("Agregar dirección") : t("Editar dirección")}</DialogTitle>
            <DialogDescription>{t("Completa los datos de ubicación del cliente. Los campos marcados como opcionales pueden quedar vacíos.")}</DialogDescription>
          </DialogHeader>
          {formulario && <DireccionForm key={formulario === 'nueva' ? 'nueva' : formulario.idDireccion} direccion={formulario === 'nueva' ? undefined : formulario}
            pendiente={pendiente} error={error ? mensajeError(error.causa, error.mensajeAlternativo) : null} causa={error?.causa} onGuardar={guardar} onCancelar={() => setFormulario(null)} />}
        </DialogContent>
      </Dialog>
      <Dialog open={confirmacion !== null} onOpenChange={(open) => { if (!open && !pendiente) setConfirmacion(null) }}>
        <DialogContent showCloseButton={!pendiente}>
          <DialogHeader>
            <DialogTitle>{confirmacion?.accion === 'principal' ? t("Cambiar dirección principal") : t("Eliminar dirección")}</DialogTitle>
            <DialogDescription>{confirmacion?.accion === 'principal' ? t("Esta dirección será la principal. La anterior seguirá activa, pero dejará de ser principal.") : t("La dirección dejará de aparecer entre las activas. Su registro se conservará.")}</DialogDescription>
          </DialogHeader>
          <p className="break-words font-medium text-heading">{confirmacion?.direccion.calleDireccion}</p>
          {error && <ErrorCliente error={error.causa} mensajeAlternativo={error.mensajeAlternativo} />}
          <div className="flex flex-wrap justify-end gap-3">
            <Button type="button" variant="outline" size="form" disabled={pendiente} onClick={() => setConfirmacion(null)}>{t("Cancelar")}</Button>
            <Button type="button" size="form" disabled={pendiente} variant={confirmacion?.accion === 'baja' ? 'destructive' : 'default'} onClick={() => void confirmar()}>
              {pendiente && <LoaderCircle className="size-4 animate-spin" />}{pendiente ? t('Procesando…') : confirmacion?.accion === 'baja' ? t("Eliminar dirección") : t("Confirmar")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function DireccionCard({ direccion, nombreTipo, bloqueado, onEditar, onAccion }: {
  direccion: DireccionGestion; nombreTipo: string; bloqueado: boolean; onEditar?: () => void; onAccion?: (accion: 'principal' | 'baja') => void
}) {
  const t = useTranslate()
  const acciones = accionesDireccion(direccion)
  return <li className="flex gap-4 rounded-xl border border-border bg-field px-4 py-3">
    <MapPin aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <p className="flex flex-wrap items-center gap-2 font-semibold text-heading">{nombreTipo}
        {direccion.esPrincipal && direccion.estado === 'Activo' && <Badge><Star className="size-3" />{t("Principal")}</Badge>}
        {direccion.estado === 'Inactivo' && <Badge variant="outline">{t("Inactiva")}</Badge>}
        {direccion.estado === 'Eliminado' && <Badge variant="outline">{t("Retirada")}</Badge>}
      </p>
      <p className="break-words text-sm text-foreground">{direccion.calleDireccion}</p>
      {direccion.sector && <p className="text-sm text-muted-foreground">{t('Sector')}: {direccion.sector}</p>}
      <p className="break-words text-sm text-muted-foreground">{t('Referencia')}: {direccion.referenciaUbicacion}</p>
      {direccion.codigoPostal && <p className="text-sm text-muted-foreground">{t('Código postal')}: {direccion.codigoPostal}</p>}
      {onEditar && <div className="flex flex-wrap gap-2 pt-1">
        {acciones.editar && <Button type="button" variant="outline" size="sm" disabled={bloqueado} onClick={onEditar} aria-label={t('Editar dirección {direccion}', { direccion: direccion.calleDireccion })}>{t("Editar")}</Button>}
        {acciones.principal && <Button type="button" variant="outline" size="sm" disabled={bloqueado} onClick={() => onAccion?.('principal')} aria-label={t('Hacer principal la dirección {direccion}', { direccion: direccion.calleDireccion })}>{t("Hacer principal")}</Button>}
        {acciones.baja && <Button type="button" variant="ghost" size="sm" disabled={bloqueado} onClick={() => onAccion?.('baja')} aria-label={t('Eliminar dirección {direccion}', { direccion: direccion.calleDireccion })}>{t("Eliminar dirección")}</Button>}
      </div>}
      {onEditar && direccion.esPrincipal && <p className="text-xs text-muted-foreground">{t("Para eliminarla, elige primero otra dirección principal.")}</p>}
    </div>
  </li>
}
