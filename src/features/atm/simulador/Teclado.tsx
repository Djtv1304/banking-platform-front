import { useAtmText } from '@/features/atm/lib/use-atm-text'
import { Delete } from 'lucide-react'

const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const
const tecla = 'h-14 rounded-xl border border-slate-600 bg-slate-700 text-xl font-semibold text-white hover:bg-slate-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:opacity-50'

/** Teclado numérico en pantalla. También acepta los dígitos, Retroceso y Enter del teclado físico. */
export function Teclado({ onDigito, onBorrar, onAceptar, deshabilitado, etiquetaAceptar }: {
  onDigito: (d: string) => void
  onBorrar: () => void
  onAceptar: () => void
  deshabilitado?: boolean
  etiquetaAceptar?: string
}) {
  const { t } = useAtmText()
  return (
    <div
      role="group"
      aria-label={t('Teclado numérico')}
      className="grid w-full max-w-xs grid-cols-3 gap-2"
      onKeyDown={(e) => {
        if (deshabilitado) return
        if (/^\d$/.test(e.key)) onDigito(e.key)
        else if (e.key === 'Backspace') onBorrar()
      }}
    >
      {TECLAS.map((d) => (
        <button key={d} type="button" className={tecla} disabled={deshabilitado} onClick={() => onDigito(d)}>{d}</button>
      ))}
      <button type="button" className={`${tecla} flex items-center justify-center`} aria-label={t('Borrar último dígito')} disabled={deshabilitado} onClick={onBorrar}>
        <Delete className="size-6" aria-hidden />
      </button>
      <button type="button" className={tecla} disabled={deshabilitado} onClick={() => onDigito('0')}>0</button>
      <button type="button" className="h-14 rounded-xl bg-emerald-600 text-base font-semibold text-white hover:bg-emerald-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:opacity-50" disabled={deshabilitado} onClick={onAceptar}>
        {etiquetaAceptar ?? t('Aceptar')}
      </button>
    </div>
  )
}
