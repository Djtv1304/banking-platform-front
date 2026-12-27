import { useAtmText, localError } from '@/features/atm/lib/use-atm-text'
import { useState, type FormEvent } from 'react'

import { Aviso, Button } from '@/shared/ui'
import { useAgencias, useCanales } from '@/features/catalogos'
import { mensajeErrorAtm } from '@/features/atm/api/atm.api'
import { TIPOS_TERMINAL, type Terminal } from '@/features/atm/api/atm.contract'
import { useCrearTerminal, useEditarTerminal } from '@/features/atm/hooks/useAtm'
import { armarAlta, armarEdicion, type FormularioAlta } from '@/features/atm/lib/formularios'

const campo = 'h-10 rounded-xl border border-border bg-field px-3 text-sm'
const etiqueta = 'flex flex-col gap-1 text-sm'

/** Alta de un ATM o, con `terminal`, edición de sus datos descriptivos */
export function FormularioTerminal({ terminal, onListo }: { terminal?: Terminal; onListo: () => void }) {
  const { t, label } = useAtmText()
  const agencias = useAgencias()
  const canales = useCanales()
  const crear = useCrearTerminal()
  const editar = useEditarTerminal()
  const [f, setF] = useState<FormularioAlta>({
    codigoATM: terminal?.codigoATM ?? '',
    codigoAdquirente: terminal?.codigoAdquirente ?? '',
    tipoTerminal: 'ATM',
    idCanal: '',
    fechaInstalacion: '',
    idAgencia: '',
    ubicacion: terminal?.ubicacion ?? '',
    numeroSerieATM: terminal?.numeroSerieATM ?? '',
  })
  // El canal ATM queda elegido sin preguntar; se puede cambiar para kioscos o POS
  const canal = f.idCanal || String(canales.data.find((c) => c.codigoCanal === 'ATM')?.idCanal ?? '')
  const alta = terminal ? null : armarAlta({ ...f, idCanal: canal })
  const edicion = terminal ? armarEdicion(f) : null
  const cambio = terminal ? editar : crear
  const poner = (nombre: keyof FormularioAlta) => (e: { target: { value: string } }) => setF((actual) => ({ ...actual, [nombre]: e.target.value }))

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    if (terminal && edicion) editar.mutate({ id: terminal.idATM, cuerpo: edicion }, { onSuccess: onListo })
    else if (alta) crear.mutate(alta, { onSuccess: onListo })
  }

  return (
    <form onSubmit={enviar} className="flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card p-4">
      {!terminal && (
        <>
          <label className={etiqueta}>{t('Código del ATM (8 caracteres)')}
            <input value={f.codigoATM} maxLength={8} onChange={poner('codigoATM')} className={campo} />
          </label>
          <label className={etiqueta}>{t('Tipo')}
            <select value={f.tipoTerminal} onChange={poner('tipoTerminal')} className={campo}>
              {TIPOS_TERMINAL.map((t) => <option key={t} value={t}>{t === 'Kiosco' ? label('Kiosco') : t}</option>)}
            </select>
          </label>
          <label className={etiqueta}>{t('Canal')}
            <select value={canal} onChange={poner('idCanal')} className={campo}>
              <option value="">{t('Elige un canal')}</option>
              {canales.data.map((c) => <option key={c.idCanal} value={c.idCanal}>{c.nombreCanal}</option>)}
            </select>
          </label>
          <label className={etiqueta}>{t('Agencia')}
            <select value={f.idAgencia} onChange={poner('idAgencia')} className={campo}>
              <option value="">{t('Sin agencia')}</option>
              {agencias.data.map((a) => <option key={a.idAgencia} value={a.idAgencia}>{a.nombre}</option>)}
            </select>
          </label>
          <label className={etiqueta}>{t('Fecha de instalación')}
            <input type="date" value={f.fechaInstalacion} onChange={poner('fechaInstalacion')} className={campo} />
          </label>
        </>
      )}
      <label className={etiqueta}>{t('Código adquirente (11 dígitos o 5 caracteres)')}
        <input value={f.codigoAdquirente} maxLength={11} onChange={poner('codigoAdquirente')} className={campo} />
      </label>
      <label className={etiqueta}>{t('Ubicación')}
        <input value={f.ubicacion} maxLength={200} onChange={poner('ubicacion')} className={campo} />
      </label>
      <label className={etiqueta}>{t('Número de serie')}
        <input value={f.numeroSerieATM} maxLength={50} onChange={poner('numeroSerieATM')} className={campo} />
      </label>
      <Button type="submit" disabled={!(alta ?? edicion) || cambio.isPending}>
        {cambio.isPending ? t('Guardando…') : terminal ? t('Guardar cambios') : t('Crear ATM')}
      </Button>
      <Button type="button" variant="outline" onClick={onListo}>{t('Cancelar')}</Button>
      {cambio.isError && <Aviso tono="error" className="w-full">{localError(cambio.error, t('guardar el ATM'), mensajeErrorAtm, t)}</Aviso>}
    </form>
  )
}
