import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp } from 'lucide-react'

import { guardarAtajos, MAX_ATAJOS } from '@/features/auth'
import { moverAtajo, type QuickAction } from '@/features/dashboard/lib/atajos'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Button, Checkbox, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, ErrorApi } from '@/shared/ui'

interface PersonalizarAtajosDialogProps {
  idUsuario: string
  disponibles: readonly QuickAction[]
  clavesIniciales: readonly string[]
  alCerrar: () => void
}

export function PersonalizarAtajosDialog({
  idUsuario,
  disponibles,
  clavesIniciales,
  alCerrar,
}: PersonalizarAtajosDialogProps) {
  const t = useTranslate()
  const queryClient = useQueryClient()
  const disponiblesSet = new Set(disponibles.map((accion) => accion.clave))
  const [seleccionadas, setSeleccionadas] = useState<string[]>(() =>
    clavesIniciales.filter((clave, index, arr) => disponiblesSet.has(clave) && arr.indexOf(clave) === index).slice(0, MAX_ATAJOS),
  )

  const mutacion = useMutation({
    mutationFn: (claves: string[]) => guardarAtajos(claves),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['auth', 'atajos', idUsuario] })
      alCerrar()
    },
  })

  const porClave = new Map(disponibles.map((accion) => [accion.clave, accion]))
  const seleccionadasSet = new Set(seleccionadas)
  const accionesSeleccionadas = seleccionadas.map((clave) => porClave.get(clave)).filter((accion): accion is QuickAction => Boolean(accion))
  const accionesNoSeleccionadas = disponibles.filter((accion) => !seleccionadasSet.has(accion.clave))
  const limiteAlcanzado = seleccionadas.length >= MAX_ATAJOS

  function alternar(clave: string, marcado: boolean) {
    setSeleccionadas((actual) => {
      if (marcado) {
        if (actual.includes(clave) || actual.length >= MAX_ATAJOS) return actual
        return [...actual, clave]
      }
      return actual.filter((item) => item !== clave)
    })
  }

  return (
    <Dialog open onOpenChange={(abierto) => { if (!abierto && !mutacion.isPending) alCerrar() }}>
      <DialogContent showLanguageMenu className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('Personalizar accesos')}</DialogTitle>
          <DialogDescription>
            {t('Elige y ordena los accesos rápidos de tu pantalla de inicio.')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>{t('{seleccionados} de {maximo} seleccionados', { seleccionados: seleccionadas.length, maximo: MAX_ATAJOS })}</span>
            {seleccionadas.length === 0 && (
              <span>{t('Si no eliges ninguno, se mostrarán los 3 accesos predeterminados.')}</span>
            )}
          </div>

          <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {accionesSeleccionadas.map(({ clave, label, Icon }, indice) => {
              const nombre = t(label)
              return (
                <li
                  key={clave}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border bg-panel px-3 py-2"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-sm font-medium text-heading">
                    <Checkbox
                      checked
                      disabled={mutacion.isPending}
                      onCheckedChange={(checked) => alternar(clave, checked === true)}
                    />
                    <Icon className="size-4 shrink-0 text-link" aria-hidden="true" />
                    <span className="truncate">{nombre}</span>
                  </label>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      disabled={mutacion.isPending || indice === 0}
                      onClick={() => setSeleccionadas((actual) => moverAtajo(actual, indice, 'subir'))}
                      aria-label={t('Subir {nombre}', { nombre })}
                      title={t('Subir {nombre}', { nombre })}
                    >
                      <ArrowUp className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      disabled={mutacion.isPending || indice === accionesSeleccionadas.length - 1}
                      onClick={() => setSeleccionadas((actual) => moverAtajo(actual, indice, 'bajar'))}
                      aria-label={t('Bajar {nombre}', { nombre })}
                      title={t('Bajar {nombre}', { nombre })}
                    >
                      <ArrowDown className="size-3.5" />
                    </Button>
                  </div>
                </li>
              )
            })}

            {accionesNoSeleccionadas.map(({ clave, label, Icon }) => {
              const nombre = t(label)
              return (
                <li
                  key={clave}
                  className="flex items-center gap-2 rounded-xl border border-border/70 px-3 py-2"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-sm text-foreground">
                    <Checkbox
                      checked={false}
                      disabled={mutacion.isPending || limiteAlcanzado}
                      onCheckedChange={(checked) => alternar(clave, checked === true)}
                    />
                    <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="truncate">{nombre}</span>
                  </label>
                </li>
              )
            })}
          </ul>

          {mutacion.isError && <ErrorApi error={mutacion.error} />}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" disabled={mutacion.isPending} onClick={alCerrar}>
            {t('Cancelar')}
          </Button>
          <Button type="button" disabled={mutacion.isPending} onClick={() => mutacion.mutate(seleccionadas)}>
            {mutacion.isPending ? t('Guardando…') : t('Guardar')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
