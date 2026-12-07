import { useTranslateKnown } from '@/shared/i18n/use-translate'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import { LanguageMenu } from '@/shared/ui/language-menu'
import { useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Ban, History, LockOpen, Pencil, PauseCircle, PowerOff, RotateCcw, Trash2 } from 'lucide-react'

import {
  AvisoRequiereAprobacion, Button, Dialog, DialogContent, DialogDescription, DialogHeader,
  DialogoConfirmacion, DialogTitle,
} from '@/shared/ui'
import type { Cliente } from '@/features/clientes/api/clientes.contract'
import {
  cambiarEstadoCliente,
  editarCliente,
  historialClienteKey,
  type ClienteUpdate,
  type EstadoDestino,
  type ResultadoCambioEstado,
  type ResultadoEdicion,
} from '@/features/clientes/api/gestion-clientes'
import { EditarClienteForm } from '@/features/clientes/components/EditarClienteForm'
import { EstadoClienteForm } from '@/features/clientes/components/EstadoClienteForm'
import { HistorialCliente } from '@/features/clientes/components/HistorialCliente'
import { useAccionesCliente } from '@/features/clientes/hooks/useAccionesCliente'
import { accionEstado, estadosPermitidos } from '@/features/clientes/lib/gestion-clientes'

/*
 * E5-04 / E5-07 · Acciones de la ficha como botones visibles (antes vivían en un menú "Acciones"):
 * editar datos, ver historial y un botón por cada cambio de estado permitido (bloquear,
 * desbloquear, inactivar, suspender, reactivar y eliminar). Las pestañas abren los mismos
 * diálogos con `abrir` (ref).
 */

type Panel = 'edicion' | 'estado' | 'historial'

export interface AccionesClienteHandle {
  abrir: (panel: Panel, destino?: EstadoDestino) => void
}

const ICONOS: Record<EstadoDestino, typeof Ban> = {
  Activo: RotateCcw, Inactivo: PowerOff, Suspendido: PauseCircle, Bloqueado: Ban, Eliminado: Trash2,
}

export function GestionCliente({ cliente, children, ref }: {
  cliente: Cliente; children: ReactNode; ref?: Ref<AccionesClienteHandle>
}) {
  const t = useTranslateKnown()
  const permitidos = useAccionesCliente(cliente)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [destino, setDestino] = useState<EstadoDestino | undefined>()
  const [aviso, setAviso] = useState('')
  const [solicitud, setSolicitud] = useState<number | null>(null)
  const [hayBorrador, setHayBorrador] = useState(false)
  const [confirmarCierre, setConfirmarCierre] = useState(false)
  const disparador = useRef<HTMLElement | null>(null)
  const cache = useQueryClient()
  async function actualizado(datos: Cliente) {
    const key = ['clientes', 'detalle', cliente.idCliente]
    await cache.cancelQueries({ queryKey: key })
    cache.setQueryData(key, datos)
    await Promise.all([
      cache.invalidateQueries({ queryKey: ['clientes', 'busqueda'] }),
      cache.invalidateQueries({ queryKey: historialClienteKey(cliente.idCliente) }),
      cache.invalidateQueries({ queryKey: ['clientes', 'habilitacion', cliente.idCliente] }),
    ])
  }
  async function editado(resultado: ResultadoEdicion) {
    if (resultado.tipo === 'cliente') {
      await actualizado(resultado.cliente)
      setAviso('Datos guardados.')
    } else {
      // 202: el cliente no cambia hasta que otra persona apruebe la solicitud.
      setSolicitud(resultado.idSolicitud)
    }
  }
  async function estadoCambiado(resultado: ResultadoCambioEstado) {
    if (resultado.tipo === 'cliente') {
      await actualizado(resultado.cliente)
      setAviso('Estado actualizado.')
      setPanel(null)
    } else {
      // 202: el cliente no cambia hasta que otra persona apruebe la solicitud.
      setSolicitud(resultado.idSolicitud)
    }
  }
  const edicion = useMutation({ mutationFn: (cambios: ClienteUpdate) => editarCliente(cliente.idCliente, cambios), onSuccess: editado })
  const estado = useMutation({
    mutationFn: ({ destino, motivo }: { destino: EstadoDestino; motivo: string }) => cambiarEstadoCliente(cliente.idCliente, destino, motivo),
    onSuccess: estadoCambiado,
  })
  const ocupado = edicion.isPending || estado.isPending
  const opcionesEstado = permitidos.estado ? estadosPermitidos(cliente.estado) : []
  const disponible = (p: Panel) => (p === 'edicion' ? permitidos.edicion : p === 'estado' ? opcionesEstado.length > 0 : permitidos.historial)
  const activa = panel !== null && disponible(panel) ? panel : null

  function abrir(nuevo: Panel, destinoInicial?: EstadoDestino) {
    if (!disponible(nuevo)) return
    disparador.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setAviso('')
    setSolicitud(null)
    setHayBorrador(false)
    setConfirmarCierre(false)
    edicion.reset()
    estado.reset()
    setDestino(destinoInicial)
    setPanel(nuevo)
  }
  useImperativeHandle(ref, () => ({ abrir }))

  const cerrar = () => {
    setConfirmarCierre(false)
    setHayBorrador(false)
    setPanel(null)
  }
  const solicitarCierre = () => {
    if (ocupado) return
    if (hayBorrador) setConfirmarCierre(true)
    else cerrar()
  }
  const titulo = activa === 'edicion'
    ? 'Editar datos del cliente'
    : activa === 'historial'
      ? 'Historial del cliente'
      : destino ? accionEstado(cliente.estado, destino).etiqueta : 'Cambiar estado del cliente'

  const resultado = <>
    {aviso && <p role="status" className="text-sm text-link">{t(aviso)}</p>}
    {solicitud !== null && <AvisoRequiereAprobacion idSolicitud={solicitud} />}
  </>

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        {children}
        <div className="flex flex-wrap gap-2">
          {permitidos.edicion && <Button type="button" variant="outline" onClick={() => abrir('edicion')}>
            <Pencil aria-hidden /> {t('Editar datos')}
          </Button>}
          {permitidos.historial && <Button type="button" variant="outline" onClick={() => abrir('historial')}>
            <History aria-hidden /> {t('Ver historial')}
          </Button>}
        </div>
      </header>

      {opcionesEstado.length > 0 && (
        <section aria-label={t('Cambiar estado del cliente')}
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3">
          <p className="mr-2 text-sm text-muted-foreground">
            {t('Estado actual:')} <span className="font-semibold text-heading">{t(cliente.estado)}</span>
          </p>
          {opcionesEstado.map((opcion) => {
            const { etiqueta, destructiva } = accionEstado(cliente.estado, opcion)
            const Icono = cliente.estado === 'Bloqueado' && opcion === 'Activo' ? LockOpen : ICONOS[opcion]
            return (
              <Button key={opcion} type="button" size="sm" variant={destructiva ? 'destructive' : 'outline'}
                onClick={() => abrir('estado', opcion)}>
                <Icono aria-hidden /> {t(etiqueta)}
              </Button>
            )
          })}
        </section>
      )}

      {permitidos.edicionBloqueada && <p className="text-sm text-muted-foreground">{t('El cliente está bloqueado: sus datos no se pueden editar hasta desbloquearlo.')}</p>}
      {cliente.motivoEstado && (
        <p className="text-sm text-muted-foreground">
          {t('Estado:')} <span className="font-semibold text-heading">{t(cliente.estado)}</span> · {t('Motivo:')} {cliente.motivoEstado}
        </p>
      )}
      {!activa && resultado}
      <Dialog open={activa !== null} onOpenChange={abierto => { if (!abierto) solicitarCierre() }}>
        {activa && <DialogContent showCloseButton={!ocupado}
          className={`flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 ${activa === 'historial' ? 'sm:max-w-5xl' : 'sm:max-w-3xl'}`}
          onInteractOutside={evento => evento.preventDefault()}
          onCloseAutoFocus={evento => { evento.preventDefault(); disparador.current?.focus() }}>
          <DialogHeader className="shrink-0 border-b border-border px-5 py-4 pr-14 sm:px-6 sm:pr-14">
            <DialogTitle>{activa === 'edicion' ? t(titulo) : <span lang="es">{titulo}</span>}</DialogTitle>
            <DialogDescription>{t('Ficha del cliente #{id}').replace('{id}', String(cliente.idCliente))}</DialogDescription>
            {activa === 'edicion' && <div className="self-start"><LanguageMenu /></div>}
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-5 sm:px-6">
            {resultado}
            {activa === 'edicion' && <EditarClienteForm cliente={cliente} ocupado={ocupado} error={edicion.error}
              onBorrador={setHayBorrador}
              guardar={async (cambios) => { setAviso(''); setSolicitud(null); await edicion.mutateAsync(cambios) }} />}
            {activa === 'estado' && <TranslationScope.Provider value="es"><div lang="es"><EstadoClienteForm key={destino ?? 'libre'} estadoActual={cliente.estado}
              opciones={opcionesEstado} ocupado={ocupado} error={estado.error} onBorrador={setHayBorrador}
              valoresIniciales={destino ? { destino } : undefined}
              guardar={async (nuevo, motivo) => { setAviso(''); setSolicitud(null); await estado.mutateAsync({ destino: nuevo, motivo }) }} /></div></TranslationScope.Provider>}
            {activa === 'historial' && <TranslationScope.Provider value="es"><div lang="es"><HistorialCliente id={cliente.idCliente} /></div></TranslationScope.Provider>}
          </div>
        </DialogContent>}
      </Dialog>
      {activa && <DialogoConfirmacion abierto={confirmarCierre} onAbiertoChange={setConfirmarCierre}
        titulo={t('¿Descartar cambios?')} descripcion={t('Los cambios sin guardar se perderán al cerrar.')}
        textoConfirmar={t('Descartar cambios')} destructiva onConfirmar={cerrar} />}
    </div>
  )
}
