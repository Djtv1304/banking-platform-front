import { useTranslate } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { useAuthStore } from '@/features/auth'
import { Link, useLocation, useParams } from 'react-router'
import { BuroCredito } from '@/features/credito/BuroCredito'
import { SolicitudesCredito } from '@/features/credito/SolicitudesCredito'
import { condicionesDesdeNavegacion } from '@/features/credito/simulacion'

export function SolicitudesClienteCredito() {
  const t = useTranslate()
  const { idCliente } = useParams()
  const ubicacion = useLocation()
  const usuario = useAuthStore(estado => estado.user)
  const [verBuro, setVerBuro] = useState(false)
  const alcance = [idCliente, usuario?.idUsuario, usuario?.idAgencia].join(':')
  const id = Number(idCliente)
  if (!idCliente || !/^[1-9]\d*$/.test(idCliente) || !Number.isSafeInteger(id) || id > 2147483647) {
    return <p role="alert">{t("Selecciona un cliente válido para consultar sus solicitudes.")}</p>
  }

  return <section className="grid gap-5">
    <h1 className="text-3xl font-bold text-heading">{t("Solicitudes de crédito")}</h1>
    <nav aria-label={t("Contexto del cliente")} className="flex flex-wrap gap-4">
      <Link className="text-link underline" to="/creditos/solicitudes" state={ubicacion.state}>{t("Buscar otro cliente")}</Link>
      <Link className="text-link underline" to={`/clientes-busqueda/${id}#ficha-situacion-financiera`}>{t("Ficha del cliente")}</Link>
    </nav>
    <SolicitudesCredito key={alcance} idCliente={id} condicionesIniciales={condicionesDesdeNavegacion(ubicacion.state)} />
    <details key={`buro-${alcance}`} onToggle={evento => setVerBuro(evento.currentTarget.open)} className="rounded-md border p-4">
      <summary className="cursor-pointer font-semibold">{t("Buró de crédito")}</summary>
      {verBuro && <BuroCredito idCliente={id} />}
    </details>
  </section>
}
