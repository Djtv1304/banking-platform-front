import { type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'

import { useAuthStore, usePuedeFuncion } from '@/features/auth'
import { apiClient } from '@/shared/api'
import { Button, ErrorApi, Input, Label } from '@/shared/ui'

const asignacion = z.object({ anio: z.number().int(), solicitudes: z.number().int(), asignado: z.string() })

export function AprobacionEstados({ fechaContable }: { fechaContable: string }) {
  const contador = useAuthStore(state => state.user?.roles.includes('CONTADOR') ?? false)
  const puedeRegistrar = usePuedeFuncion('contabilidad.cierreMensual.solicitar', contador)
  if (!contador || !puedeRegistrar) return null
  return <FormularioAprobacionEstados fechaContable={fechaContable} />
}

function FormularioAprobacionEstados({ fechaContable }: { fechaContable: string }) {
  const consulta = useQueryClient()
  const registrar = useMutation({
    mutationFn: (datos: { anioEjercicio: number; fechaAprobacion: string }) =>
      apiClient.post('/api/v1/contabilidad/aprobacion-estados', datos),
  })
  const distribuir = useMutation({
    mutationFn: async () => {
      const { data } = await apiClient.post<unknown>('/api/v1/contabilidad/redenciones-aportes/asignacion')
      return asignacion.parse(data)
    },
    onSuccess: () => consulta.invalidateQueries({ queryKey: ['cuentas', 'certificados'] }),
  })

  const ejercicioAnterior = Number(fechaContable.slice(0, 4)) - 1
  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const valores = new FormData(evento.currentTarget)
    registrar.mutate({
      anioEjercicio: Number(valores.get('ejercicio')),
      fechaAprobacion: String(valores.get('fecha')),
    })
  }

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5">
      <h2 className="font-semibold text-heading">Redenciones de certificados de aportación</h2>
      <form className="space-y-3" onSubmit={guardar}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="ejercicio-asamblea">Ejercicio aprobado por la asamblea</Label>
            <Input id="ejercicio-asamblea" name="ejercicio" type="number" min="2000"
              max={ejercicioAnterior} defaultValue={ejercicioAnterior} required />
          </div>
          <div>
            <Label htmlFor="fecha-asamblea">Fecha de aprobación</Label>
            <Input id="fecha-asamblea" name="fecha" type="date" max={fechaContable} required />
          </div>
        </div>
        <Button type="submit" disabled={registrar.isPending}>Registrar aprobación de estados</Button>
        {registrar.isSuccess && <p role="status">Aprobación de estados registrada.</p>}
        {registrar.isError && <ErrorApi error={registrar.error} />}
      </form>
      <Button variant="outline" disabled={distribuir.isPending} onClick={() => distribuir.mutate()}>
        Distribuir el tope anual
      </Button>
      {distribuir.data && <p role="status">{distribuir.data.solicitudes} redenciones procesadas · USD {distribuir.data.asignado} asignados.</p>}
      {distribuir.isError && <ErrorApi error={distribuir.error} />}
    </section>
  )
}
