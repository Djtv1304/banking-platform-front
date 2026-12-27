import { useTranslate, useLanguage } from '@/shared/i18n/use-translate'
import { Link } from 'react-router'

import { InsigniaEstado } from '@/shared/ui'
import type { EventoItem } from '@/features/auditoria/api/auditoria.contract'
import { nombreEvento, textoDescripcion, textoFechaLocal, tonoResultado, tonoSeveridad } from '@/features/auditoria/lib/presentacion'

/** Lista de eventos con enlace al detalle (por AuditoriaID, el identificador que acepta la API). */
export function TablaEventos({ eventos, titulo, conAgencia = false }: { eventos: EventoItem[]; titulo: string; conAgencia?: boolean }) {
  const t = useTranslate()
  const idioma = useLanguage()
  const columnas = conAgencia ? (['Fecha', 'Evento', 'Severidad', 'Usuario', 'Agencia', 'Resultado', 'Descripción'] as const) : (['Fecha', 'Evento', 'Severidad', 'Usuario', 'Resultado', 'Descripción'] as const)
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{titulo}</caption>
        <thead>
          <tr className="border-b border-border">
            {columnas.map((columna) => <th key={columna} scope="col" className="p-2">{t(columna)}</th>)}
          </tr>
        </thead>
        <tbody>
          {eventos.map((evento) => (
            <tr key={evento.id} className="border-b border-border align-top">
              <td className="p-2 whitespace-nowrap">
                <time dateTime={evento.fechaHoraUtc ?? undefined}>{evento.fechaHoraLocal ? t('{fecha} (hora de Ecuador)', { fecha: textoFechaLocal(evento.fechaHoraLocal).replace(' (hora de Ecuador)', '') }) : '—'}</time>
              </td>
              <td className="p-2">
                <Link to={`/auditoria/eventos/${evento.id}`} title={evento.codigoEvento ?? undefined} className="font-medium text-link underline">
                  {evento.codigoEvento ? nombreEvento(evento.codigoEvento, idioma) : t('Evento #{id}', { id: evento.id })}
                </Link>
                {evento.formatoAnterior && <span className="ml-2 text-xs text-muted-foreground">{t('(formato anterior)')}</span>}
              </td>
              <td className="p-2">
                {evento.severidad && <InsigniaEstado tono={tonoSeveridad(evento.severidad)}>{evento.severidad === 'Informativo' ? t('Informativo') : evento.severidad === 'Sensible' ? t('Sensible') : evento.severidad === 'Seguridad' ? t('Seguridad') : evento.severidad}</InsigniaEstado>}
              </td>
              <td className="p-2">{evento.nombreUsuario ?? (evento.usuario != null ? `ID ${evento.usuario}` : '—')}</td>
              {conAgencia && <td className="p-2">{evento.agencia ?? '—'}</td>}
              <td className="p-2">
                <InsigniaEstado tono={tonoResultado(evento.resultado)}>{evento.resultado === 'Exitoso' ? t('Exitoso') : evento.resultado === 'Fallido' ? t('Fallido') : evento.resultado ?? '—'}</InsigniaEstado>
              </td>
              <td className="p-2 wrap-break-word">{(idioma === 'en' ? evento.descripcion : textoDescripcion(evento.descripcion)) ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
