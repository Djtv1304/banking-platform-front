import { useEffect, useRef, useState } from 'react'

import { ConfirmacionOperacion, type ConfirmacionOperacionProps, type OperacionPorConfirmar } from '@/features/confirmaciones'
import { Label, ThemeToggle } from '@/shared/ui'
import { LanguageMenu } from '@/shared/ui/language-menu'

// Solo desarrollo (ver router.tsx). Sus textos no van en el catálogo de idiomas porque ese sí entra en el build.
type Estado = ConfirmacionOperacionProps['estado']

const ESTADOS: Record<Estado, string> = {
  cargando: 'Cargando',
  pendiente: 'Pendiente',
  enviando: 'Enviando',
  confirmada: 'Confirmada',
  rechazada: 'Rechazada',
  resuelta: 'Ya resuelta al reabrir',
  vencida: 'Vencida',
  'no-completada': 'No completada',
  'no-encontrada': 'No encontrada o de otro cliente',
  error: 'Error con reintento',
}

const EJEMPLO: OperacionPorConfirmar = {
  referencia: 'OPI-00000012',
  monto: 1250.5,
  comision: 0.5,
  destino: 'A*** P*** · ******0602',
  fechaHora: '2026-12-29T10:15:00-05:00',
  vence: '2026-12-30T10:15:00-05:00',
}

export function VistaPreviaConfirmacionPage() {
  const [estado, setEstado] = useState<Estado>('pendiente')
  const espera = useRef<number>(undefined)
  useEffect(() => () => window.clearTimeout(espera.current), [])

  function elegir(siguiente: Estado) {
    window.clearTimeout(espera.current)
    setEstado(siguiente)
  }
  function pasar(intermedio: Estado, final: Estado) {
    elegir(intermedio)
    espera.current = window.setTimeout(() => setEstado(final), 1_000)
  }

  const props: ConfirmacionOperacionProps = estado === 'cargando' || estado === 'no-encontrada' ? { estado }
    : estado === 'error' ? { estado, alReintentar: () => pasar('cargando', 'pendiente') }
    : estado === 'pendiente' || estado === 'enviando'
      ? { estado, operacion: EJEMPLO, alConfirmar: () => pasar('enviando', 'confirmada'), alRechazar: () => pasar('enviando', 'rechazada') }
      : { estado, operacion: EJEMPLO }

  return (
    <main data-funcion-desarrollo="vista-previa-confirmacion" className="grid min-h-svh content-start gap-6 bg-shell p-4 sm:p-8">
      <aside className="mx-auto grid w-full max-w-lg gap-3 rounded-2xl border border-dashed border-link bg-card p-4">
        <div className="flex items-center justify-between gap-3">
          <strong className="text-heading">Vista previa con datos de ejemplo</strong>
          <span className="flex"><LanguageMenu compacto /><ThemeToggle /></span>
        </div>
        <Label htmlFor="vista-previa-estado">Estado que se muestra</Label>
        <select id="vista-previa-estado" value={estado} onChange={(evento) => elegir(evento.target.value as Estado)}
          className="h-10 w-full rounded-lg border border-border bg-field px-3 text-foreground focus-visible:outline-2 focus-visible:outline-ring">
          {Object.entries(ESTADOS).map(([valor, nombre]) => <option key={valor} value={valor}>{nombre}</option>)}
        </select>
      </aside>
      <ConfirmacionOperacion {...props} />
    </main>
  )
}
