import { toApiError } from '@/shared/api'
import { detalleCampos } from '@/features/organizacion/lib/errores-campo'
import { useEffect, useState, type ComponentProps, type FormEventHandler, type ReactNode, type Ref } from 'react'
import { LoaderCircle, Save } from 'lucide-react'

import { useUsuarios } from '@/features/usuarios'
import { CampoAgencia, inputClassName } from '@/features/organizacion/components/CampoAgencia'
import { campo, mensajeOrganigrama } from '@/features/organizacion/lib/organigrama'
import type { Message } from '@/shared/i18n/catalog'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { crearBusquedaProgramada } from '@/shared/lib/busqueda-programada'
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, ErrorApi, Input } from '@/shared/ui'

export function Campo({ id, label, error, ayuda, children }: { id: string; label: string; error?: string; ayuda?: string; children: ReactNode }) {
  const tKnown = useTranslateKnown()
  return <CampoAgencia id={id} label={label} error={error ? tKnown(error) : undefined} ayuda={ayuda}>{children}</CampoAgencia>
}

export function Seleccion({ className = '', ...props }: ComponentProps<'select'>) {
  return <select {...props} className={`h-11 w-full rounded-xl border border-border bg-field px-3 text-base text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive disabled:opacity-50 dark:scheme-dark ${className}`} />
}

export function Fecha(props: ComponentProps<typeof Input>) {
  return <Input type="date" className={inputClassName} {...props} />
}

/** Persona activa de la cooperativa: el listado trae hasta 100, el resto se alcanza buscando. */
export function SelectorPersona({ id, label, valor, onCambiar, error, selectRef }: { id: string; label: string; valor: string; onCambiar: (valor: string) => void; error?: string; selectRef?: Ref<HTMLSelectElement> }) {
  const t = useTranslate()
  const [texto, setTexto] = useState('')
  const [q, setQ] = useState('')
  const [programador] = useState(() => crearBusquedaProgramada(setQ))
  useEffect(() => programador.cancelar, [programador])
  const [elegida, setElegida] = useState<{ valor: string; nombre: string } | null>(null)
  const consulta = useUsuarios({ page: '1', pageSize: '100', estado: 'Activo', ...(q ? { q } : {}) }, true)
  const opciones = (consulta.data?.items ?? []).map((u) => ({ valor: String(u.idUsuario), nombre: `${u.nombres} ${u.apellidos}`.trim() }))
  // La elegida sigue en la lista aunque una búsqueda nueva ya no la traiga
  if (elegida && elegida.valor === valor && !opciones.some((o) => o.valor === valor)) opciones.unshift(elegida)

  const ayuda = consulta.data && consulta.data.total > consulta.data.items.length ? t('Hay más personas: busca por nombre.') : undefined

  return (
    <Campo id={id} label={label} error={error} ayuda={ayuda}>
      <Input
        type="search" aria-label={t('Buscar en {campo}', { campo: label })} placeholder={t('Buscar por nombre o usuario')} className={inputClassName}
        maxLength={100} value={texto} onChange={(e) => { setTexto(e.target.value); programador.programar(e.target.value.trim()) }}
        // Enter busca; sin esto enviaría el formulario con la persona elegida antes
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); programador.aplicarAhora(texto.trim()) } }}
      />
      <Seleccion {...campo(id, error, ayuda)} ref={selectRef} value={valor} onChange={(e) => {
        setElegida(opciones.find((o) => o.valor === e.target.value) ?? null)
        onCambiar(e.target.value)
      }}>
        <option value="">{consulta.isPending ? t('Cargando personas…') : t('Elige una persona')}</option>
        {opciones.map((o) => <option key={o.valor} value={o.valor}>{o.nombre}</option>)}
      </Seleccion>
      {consulta.isError && <ErrorApi error={consulta.error} reintentar={() => void consulta.refetch()} />}
    </Campo>
  )
}

/** Diálogo con formulario: el envío en curso bloquea el cierre y el rechazo del servidor queda dentro. */
export function DialogoFormulario({ titulo, descripcion, onCerrar, onSubmit, guardando, error, mensajeDe = mensajeOrganigrama, children }: {
  titulo: string
  descripcion: string
  onCerrar: () => void
  onSubmit: FormEventHandler<HTMLFormElement>
  guardando: boolean
  error: unknown
  /** Texto propio de cada rechazo conocido; `undefined` deja el del servidor. */
  mensajeDe?: (error: unknown) => Message | undefined
  children: ReactNode
}) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  // Se abre sin `DialogTrigger`: el foco vuelve a mano a lo que lo tenía
  const [origen] = useState(() => (typeof document === 'undefined' ? null : document.activeElement as HTMLElement | null))
  const propio = error ? mensajeDe(error) : undefined
  const texto = error ? detalleCampos(toApiError(error), tKnown) ?? (propio && [t(propio), ...toApiError(error).bloqueos].join(' ')) : undefined
  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !guardando && onCerrar()}>
      <DialogContent showCloseButton={!guardando} onCloseAutoFocus={(e) => { e.preventDefault(); if (origen?.isConnected) origen.focus() }} className="max-h-[90svh] gap-5 overflow-y-auto p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">{titulo}</DialogTitle>
          <DialogDescription>{descripcion}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          {children}
          {error !== null && <ErrorApi error={error} mensaje={texto} />}
          <DialogFooter className="-mx-6 -mb-6 px-6">
            <Button type="button" variant="outline" size="lg" onClick={onCerrar} disabled={guardando}>{t('Cancelar')}</Button>
            <Button type="submit" size="lg" disabled={guardando} className="font-semibold">
              {guardando ? <LoaderCircle aria-hidden className="animate-spin" /> : <Save aria-hidden />}
              {guardando ? t('Guardando…') : t('Guardar')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
