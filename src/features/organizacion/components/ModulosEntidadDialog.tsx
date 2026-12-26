import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { LoaderCircle, Save } from 'lucide-react'

import { refreshSession } from '@/features/auth'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Button, Cargando, Checkbox, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, ErrorApi, Label } from '@/shared/ui'
import {
  PLATAFORMA_ENTIDADES_KEY,
  alternarModulo,
  guardarModulosEntidad,
  listarModulos,
  obtenerModulosEntidad,
} from '@/features/organizacion/api/plataforma-entidades'

export function ModulosEntidadDialog({ idEntidad, onCerrar, onGuardados, onRestaurarFoco }: {
  idEntidad: number
  onCerrar: () => void
  onGuardados: () => void
  onRestaurarFoco: () => void
}) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const clave = [...PLATAFORMA_ENTIDADES_KEY, idEntidad, 'modulos']
  const catalogo = useQuery({ queryKey: ['plataforma', 'modulos'], queryFn: ({ signal }) => listarModulos(signal), retry: false })
  const contratados = useQuery({ queryKey: clave, queryFn: ({ signal }) => obtenerModulosEntidad(idEntidad, signal), retry: false, gcTime: 0 })
  /** null = sin cambios */
  const [cambios, setCambios] = useState<ReadonlySet<string> | null>(null)
  const guardar = useMutation({
    mutationFn: (modulos: string[]) => guardarModulosEntidad(idEntidad, modulos),
    onSuccess: () => {
      // Puede ser la entidad de esta sesión: su menú cambia con /me
      void refreshSession()
      onGuardados()
    },
  })
  const seleccion = cambios ?? new Set(contratados.data)
  const listo = catalogo.data && contratados.data
  const error = catalogo.error ?? contratados.error
  const nombre = (codigo: string) => localize(catalogo.data?.find((m) => m.codigo === codigo)?.nombre ?? codigo)

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !guardar.isPending && onCerrar()}>
      <DialogContent showCloseButton={!guardar.isPending} onCloseAutoFocus={(event) => { event.preventDefault(); onRestaurarFoco() }} className="max-h-[90svh] gap-5 overflow-y-auto p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">{t('Módulos de la entidad {id}', { id: idEntidad })}</DialogTitle>
          <DialogDescription>{t('Los módulos base siempre están incluidos. Marcar un módulo incluye los que necesita.')}</DialogDescription>
        </DialogHeader>
        {!listo && (error
          ? <ErrorApi error={error} reintentar={() => { void catalogo.refetch(); void contratados.refetch() }} />
          : <Cargando texto={t('Cargando información…')} />)}
        {listo && (
          <ul className="grid gap-3">
            {catalogo.data.map((modulo) => (
              <li key={modulo.codigo} className="flex items-start gap-3">
                <Checkbox
                  id={`modulo-${modulo.codigo}`}
                  checked={modulo.base || seleccion.has(modulo.codigo)}
                  disabled={modulo.base || guardar.isPending}
                  onCheckedChange={(marcado) => setCambios(alternarModulo(catalogo.data, seleccion, modulo.codigo, marcado === true))}
                />
                <div className="grid gap-1">
                  <Label htmlFor={`modulo-${modulo.codigo}`}>{localize(modulo.nombre)}</Label>
                  {modulo.base
                    ? <p className="text-xs text-muted-foreground">{t('Módulo base')}</p>
                    : modulo.dependencias.length > 0 && <p className="text-xs text-muted-foreground">{t('Necesita: {lista}', { lista: modulo.dependencias.map(nombre).join(', ') })}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
        {guardar.isError && <ErrorApi error={guardar.error} />}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={guardar.isPending} onClick={onCerrar}>{t('Cancelar')}</Button>
          <Button
            type="button"
            disabled={!listo || guardar.isPending}
            onClick={() => guardar.mutate(catalogo.data!.filter((m) => m.base || seleccion.has(m.codigo)).map((m) => m.codigo))}
          >
            {guardar.isPending ? <LoaderCircle aria-hidden className="animate-spin" /> : <Save aria-hidden />}
            {t('Guardar')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
