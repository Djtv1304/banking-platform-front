import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useTranslate } from '@/shared/i18n/use-translate'
import { Button, ErrorApi, InsigniaEstado, Input, Label } from '@/shared/ui'
import { crearAbsorcion, listarAbsorciones } from '@/features/absorciones/api/absorciones.api'
import { Asistente } from '@/features/absorciones/components/Asistente'

/** PAR-I09 · Absorber otra entidad con sus datos */
export function AbsorcionesPage() {
  const t = useTranslate()
  const cliente = useQueryClient()
  const [nueva, setNueva] = useState({ codigoOrigen: '', nombreOrigen: '', fechaCorte: '' })
  const [seleccionada, setSeleccionada] = useState<number | null>(null)
  const absorciones = useQuery({ queryKey: ['absorciones'], queryFn: listarAbsorciones })
  const elegida = absorciones.data?.find((a) => a.idAbsorcion === seleccionada)

  const crear = useMutation({
    mutationFn: () => crearAbsorcion(nueva),
    onSuccess: (creada) => {
      setSeleccionada(creada.idAbsorcion)
      setNueva({ codigoOrigen: '', nombreOrigen: '', fechaCorte: '' })
    },
    onSettled: () => void cliente.invalidateQueries({ queryKey: ['absorciones'] }),
  })

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    crear.mutate()
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t('Absorción de entidades')}</h1>
        <p className="text-muted-foreground">{t('Carga los datos de otra entidad, revisa el cuadre y confírmalo con la aprobación de otra persona.')}</p>
      </div>

      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-xl font-semibold text-heading">{t('Absorciones registradas')}</h2>
        {absorciones.isError && <ErrorApi error={absorciones.error} reintentar={() => void absorciones.refetch()} />}
        <ul className="flex flex-col gap-2">
          {absorciones.data?.map((a) => (
            <li key={a.idAbsorcion} className="flex flex-wrap items-center gap-3">
              <Button variant={seleccionada === a.idAbsorcion ? 'default' : 'outline'} onClick={() => setSeleccionada(a.idAbsorcion)}>
                {a.codigoOrigen} · {a.nombreOrigen}
              </Button>
              <InsigniaEstado tono={a.estado === 'CONFIRMADA' ? 'exito' : 'advertencia'}>{a.estado}</InsigniaEstado>
              <span className="text-sm text-muted-foreground">{t('Corte al {fecha}', { fecha: a.fechaCorte })}</span>
            </li>
          ))}
        </ul>
        <form onSubmit={enviar} className="grid gap-3 sm:grid-cols-4">
          <div className="flex flex-col gap-1">
            <Label htmlFor="abs-codigo">{t('Código de la entidad')}</Label>
            <Input id="abs-codigo" required maxLength={20} pattern="[A-Z0-9_]+" value={nueva.codigoOrigen}
              onChange={(e) => setNueva((p) => ({ ...p, codigoOrigen: e.target.value.toUpperCase() }))} />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="abs-nombre">{t('Nombre de la entidad')}</Label>
            <Input id="abs-nombre" required maxLength={150} value={nueva.nombreOrigen}
              onChange={(e) => setNueva((p) => ({ ...p, nombreOrigen: e.target.value }))} />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="abs-fecha">{t('Fecha de corte')}</Label>
            <Input id="abs-fecha" type="date" required value={nueva.fechaCorte}
              onChange={(e) => setNueva((p) => ({ ...p, fechaCorte: e.target.value }))} />
          </div>
          <Button type="submit" className="w-fit self-end" disabled={crear.isPending}>{t('Registrar absorción')}</Button>
        </form>
        {crear.isError && <ErrorApi error={crear.error} />}
      </section>

      {elegida && <Asistente key={elegida.idAbsorcion} absorcion={elegida} />}
    </div>
  )
}
