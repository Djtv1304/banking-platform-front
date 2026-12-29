import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoaderCircle, Save } from 'lucide-react'

import { toApiError } from '@/shared/api'
import type { Message } from '@/shared/i18n/catalog'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, Cargando, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, ErrorApi } from '@/shared/ui'
import {
  agregarAdministradorEntidad,
  obtenerAdministradoresEntidad,
  primerAdministradorSchema,
  type PrimerAdministrador,
} from '@/features/organizacion/api/plataforma-entidades'
import { CamposAdministrador } from '@/features/organizacion/components/CamposAdministrador'

const ERRORES = {
  ADMINISTRADORES_COMPLETOS: 'La entidad ya tiene dos administradores. Desde el tercero, un administrador de la cooperativa lo solicita y otro lo aprueba.',
  YA_ES_ADMINISTRADOR: 'Ese usuario ya es administrador.',
  USUARIO_DUPLICADO: 'Ya existe un usuario con ese username, email o cédula.',
  USUARIO_NO_HABILITADO: 'El usuario está inactivo o bloqueado; reactívelo antes.',
  SIN_PERMISO: 'No puede concederse el rol a sí mismo.',
  PRIMER_ADMIN_NO_DISPONIBLE: 'No se pudo crear el administrador. Intente de nuevo.',
} as const satisfies Record<string, Message>

/** La plataforma completa los dos administradores de una entidad; con dos ya no interviene */
export function AdministradoresEntidadDialog({ idEntidad, onCerrar, onRestaurarFoco }: {
  idEntidad: number
  onCerrar: () => void
  onRestaurarFoco: () => void
}) {
  const t = useTranslate()
  const cliente = useQueryClient()
  const clave = ['plataforma', 'administradores', idEntidad] as const
  const estado = useQuery({ queryKey: clave, queryFn: ({ signal }) => obtenerAdministradoresEntidad(idEntidad, signal), retry: false })
  const { register, handleSubmit, reset, formState: { errors } } = useForm<PrimerAdministrador>({
    resolver: zodResolver(primerAdministradorSchema),
    defaultValues: { username: '', nombres: '', apellidos: '', email: '', cedula: '' },
  })
  const agregar = useMutation({
    mutationFn: (datos: PrimerAdministrador) => agregarAdministradorEntidad(idEntidad, datos),
    onSuccess: () => reset(),
    onSettled: () => cliente.invalidateQueries({ queryKey: clave }),
  })
  const codigo = agregar.isError ? toApiError(agregar.error).code : null
  const falta = estado.data !== undefined && estado.data.vigentes < estado.data.requeridos

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !agregar.isPending && onCerrar()}>
      <DialogContent showCloseButton={!agregar.isPending} onCloseAutoFocus={(event) => { event.preventDefault(); onRestaurarFoco() }} className="max-h-[90vh] gap-5 overflow-y-auto p-6 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">{t('Administradores de la entidad {id}', { id: idEntidad })}</DialogTitle>
          <DialogDescription>{t('La plataforma crea los dos primeros administradores de cada cooperativa.')}</DialogDescription>
        </DialogHeader>
        {estado.isPending && <Cargando texto={t('Cargando administradores…')} />}
        {estado.isError && <ErrorApi error={estado.error} />}
        {estado.data && <Aviso>{t('Administradores registrados: {vigentes} de {requeridos}.', { vigentes: estado.data.vigentes, requeridos: estado.data.requeridos })}</Aviso>}
        {agregar.isSuccess && <Aviso>{t('Administrador registrado: {usuario}.', { usuario: agregar.data.administrador.username })}</Aviso>}
        {agregar.isError && <ErrorApi error={agregar.error} mensaje={codigo && codigo in ERRORES ? t(ERRORES[codigo as keyof typeof ERRORES]) : undefined} />}
        {falta && (
          <form noValidate className="flex flex-col gap-5" onSubmit={(event) => void handleSubmit((datos) => agregar.mutate(datos))(event)}>
            <CamposAdministrador titulo={t('Administrador que falta')} prefijo="agregar" registrar={(campo) => register(campo)} errores={errors} soloLectura={agregar.isPending} />
            <DialogFooter>
              <Button type="button" variant="outline" disabled={agregar.isPending} onClick={onCerrar}>{t('Cancelar')}</Button>
              <Button type="submit" disabled={agregar.isPending}>
                {agregar.isPending ? <LoaderCircle aria-hidden className="animate-spin" /> : <Save aria-hidden />}
                {t('Agregar administrador')}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
