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
  reenviarInvitacionAdministrador,
  primerAdministradorSchema,
  type PrimerAdministrador,
} from '@/features/organizacion/api/plataforma-entidades'
import { CamposAdministrador } from '@/features/organizacion/components/CamposAdministrador'

const ERRORES = {
  YA_ES_ADMINISTRADOR: 'Ese usuario ya es administrador.',
  USUARIO_DUPLICADO: 'Ya existe un usuario con ese username, email o cédula.',
  USUARIO_NO_HABILITADO: 'El usuario no está activo ni invitado; revise su estado antes.',
  MEMBRESIA_INACTIVA: 'La membresía del usuario no está activa en el proveedor de identidad.',
  SOLICITUD_DE_ROLES_EN_CURSO: 'Hay un cambio aprobado sobre este usuario que aún se está aplicando. Complételo o ciérrelo antes.',
  INVITACION_NO_APLICA: 'Ese usuario no es un administrador pendiente de ingresar.',
  SIN_PERMISO: 'No puede concederse el rol a sí mismo.',
  PRIMER_ADMIN_NO_DISPONIBLE: 'No se pudo crear el administrador. Intente de nuevo.',
} as const satisfies Record<string, Message>

/** La plataforma crea administradores en cualquier entidad y reenvía invitaciones */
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
  const reenviar = useMutation({
    mutationFn: (idUsuario: number) => reenviarInvitacionAdministrador(idEntidad, idUsuario),
    onSettled: () => cliente.invalidateQueries({ queryKey: clave }),
  })
  const fallo = agregar.error ?? reenviar.error
  const codigo = fallo ? toApiError(fallo).code : null
  const ocupado = agregar.isPending || reenviar.isPending

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !ocupado && onCerrar()}>
      <DialogContent showCloseButton={!ocupado} onCloseAutoFocus={(event) => { event.preventDefault(); onRestaurarFoco() }} className="max-h-[90vh] gap-5 overflow-y-auto p-6 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">{t('Administradores de la entidad {id}', { id: idEntidad })}</DialogTitle>
          <DialogDescription>{t('La plataforma puede crear administradores en cualquier cooperativa.')}</DialogDescription>
        </DialogHeader>
        {estado.isPending && <Cargando texto={t('Cargando administradores…')} />}
        {estado.isError && <ErrorApi error={estado.error} />}
        {estado.data && <Aviso>{t('Administradores registrados: {vigentes}. Mínimo requerido: {requeridos}.', { vigentes: estado.data.vigentes, requeridos: estado.data.requeridos })}</Aviso>}
        {estado.data && estado.data.sinIngresar.length > 0 && (
          <ul className="flex flex-col gap-2 text-sm">
            {estado.data.sinIngresar.map((persona) => (
              <li key={persona.idUsuario} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
                <span className="min-w-0 break-words">
                  <span className="font-medium text-heading">{persona.username}</span> · {persona.email}
                  <span className="block text-muted-foreground">{persona.invitacionVigente ? t('Invitación vigente, aún no ingresa') : t('Sin invitación vigente')}</span>
                </span>
                <Button type="button" variant="outline" size="sm" disabled={ocupado} onClick={() => { agregar.reset(); reenviar.mutate(persona.idUsuario) }}>
                  {t('Reenviar invitación')}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {reenviar.isSuccess && <Aviso>{t('Invitación reenviada a {usuario}.', { usuario: reenviar.data.administrador.username })}</Aviso>}
        {agregar.isSuccess && <Aviso>{t('Administrador registrado: {usuario}.', { usuario: agregar.data.administrador.username })}</Aviso>}
        {fallo && <ErrorApi error={fallo} mensaje={codigo && codigo in ERRORES ? t(ERRORES[codigo as keyof typeof ERRORES]) : undefined} />}
        {estado.data && (
          <form noValidate className="flex flex-col gap-5" onSubmit={(event) => void handleSubmit((datos) => { reenviar.reset(); agregar.mutate(datos) })(event)}>
            <CamposAdministrador titulo={t('Nuevo administrador')} prefijo="agregar" registrar={(campo) => register(campo)} errores={errors} soloLectura={ocupado} />
            <DialogFooter>
              <Button type="button" variant="outline" disabled={ocupado} onClick={onCerrar}>{t('Cancelar')}</Button>
              <Button type="submit" disabled={ocupado}>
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
