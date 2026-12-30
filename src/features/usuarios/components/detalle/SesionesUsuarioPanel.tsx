import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { apiClient } from '@/shared/api'
import { Aviso, Button, Cargando, DialogoConfirmacion } from '@/shared/ui'
import { useAuthStore } from '@/features/auth'
import { Bloque } from '@/features/usuarios/components/detalle/Bloques'

const ruta = '/api/v1/seguridad/sesiones'
const sesionesSchema = z.array(z.object({
  huella: z.string().regex(/^[a-f0-9]{64}$/),
  inicioUtc: z.iso.datetime({ offset: true }),
  expiraUtc: z.iso.datetime({ offset: true }),
}))
const fecha = new Intl.DateTimeFormat('es-EC', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Guayaquil',
})

export function SesionesUsuarioPanel({ idUsuario, onCerrada }: {
  idUsuario: number
  onCerrada: (mensaje: string) => void
}) {
  const actor = useAuthStore((state) => state.user?.idUsuario)
  const organizacion = useAuthStore((state) => state.user?.idOrganizacion)
  const [elegida, setElegida] = useState<string | null>(null)
  const sesiones = useQuery({
    queryKey: ['sesiones-administrativas', organizacion, actor, idUsuario],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<unknown>(ruta, { params: { idUsuario }, signal })
      return sesionesSchema.parse(data)
    },
    gcTime: 0,
  })
  const cierre = useMutation({
    mutationFn: (huella: string) => apiClient.delete(`${ruta}/${huella}`, { params: { idUsuario } }),
    onSuccess: () => onCerrada('Cerramos la sesión seleccionada.'),
    onSettled: () => {
      setElegida(null)
      void sesiones.refetch()
    },
  })

  return (
    <Bloque id="sesiones-usuario" titulo="Sesiones abiertas">
      {sesiones.isPending && <Cargando texto="Consultando las sesiones…" />}
      {sesiones.isError && (
        <Aviso tono="error" error={sesiones.error}>
          No pudimos consultar las sesiones.
          <Button size="sm" variant="outline" onClick={() => void sesiones.refetch()}>
            Reintentar
          </Button>
        </Aviso>
      )}
      {cierre.isError && <Aviso tono="error" error={cierre.error}>No pudimos cerrar la sesión. Revisa el listado y vuelve a intentarlo.</Aviso>}
      {sesiones.isSuccess && sesiones.data.length === 0 && <Aviso>Este usuario no tiene sesiones abiertas.</Aviso>}
      {sesiones.isSuccess && sesiones.data.length > 0 && (
        <ul className="divide-y divide-border">
          {sesiones.data.map((sesion) => (
            <li key={sesion.huella} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="text-sm">
                <p>Inicio: {fecha.format(new Date(sesion.inicioUtc))}</p>
                <p className="text-muted-foreground">Expiración: {fecha.format(new Date(sesion.expiraUtc))}</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => setElegida(sesion.huella)}>
                Cerrar sesión
              </Button>
            </li>
          ))}
        </ul>
      )}
      <DialogoConfirmacion
        abierto={elegida !== null}
        onAbiertoChange={(abierto) => { if (!abierto) setElegida(null) }}
        titulo="Cerrar esta sesión"
        descripcion="El usuario deberá volver a iniciar sesión para continuar."
        textoConfirmar="Cerrar sesión"
        destructiva
        procesando={cierre.isPending}
        onConfirmar={() => { if (elegida) cierre.mutate(elegida) }}
      />
    </Bloque>
  )
}
