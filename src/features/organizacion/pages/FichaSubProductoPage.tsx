import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Printer } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { PestanaHistorial } from '@/features/auditoria'
import { hasPermission, PERMISOS, usePermisos } from '@/features/auth'
import { Aviso, Button, Cargando } from '@/shared/ui'
import { ETIQUETA_TIPO_TASA, type TipoTasa } from '@/features/catalogos'
import { CuentasSubproducto } from '@/features/contabilidad'
import { obtenerCupos } from '@/features/organizacion/api/productos.api'
import { AvisoCanalSinCupo } from '@/features/organizacion/components/AvisoCanalSinCupo'
import { rutaCuposCanal } from '@/features/organizacion/lib/cupos-canal'
import { useFichaSubProducto, useImprimirFicha } from '@/features/organizacion/hooks/useProductosAdmin'
import { dinero as formatoDinero, fechaProducto, ETIQUETA_TIPO, mensajeErrorProducto, porcentaje, rutaProducto } from '@/features/organizacion/lib/producto-form'

function Bloque({ titulo, vacio, children }: { titulo: string; vacio: boolean; children: ReactNode }) {
  const t = useTranslate()
  return (
    <section className="flex flex-col gap-2 break-inside-avoid">
      <h2 className="text-base font-semibold text-heading">{titulo}</h2>
      {vacio ? <p className="text-sm text-muted-foreground">{t("Sin definir.")}</p> : <ul className="flex flex-col gap-1 text-sm text-heading">{children}</ul>}
    </section>
  )
}

/** Ficha imprimible del subproducto: lo que el asesor lee al cliente (E3-02) */
export function FichaSubProductoPage() {
  const t = useTranslate()
  const tConocido = useTranslateKnown()
  const language = useLanguage()
  const dinero = (valor: Parameters<typeof formatoDinero>[0]) => formatoDinero(valor, language)
  const { idSubProducto } = useParams()
  const ficha = useFichaSubProducto(Number(idSubProducto))
  const imprimir = useImprimirFicha(Number(idSubProducto))
  const canales = useQuery({ queryKey: ['productos', 'cupos', Number(idSubProducto)], queryFn: () => obtenerCupos(Number(idSubProducto)), enabled: ficha.data !== undefined && ficha.data.producto.tipoProducto !== 'Credito' })
  const puedeImprimir = hasPermission(usePermisos(), PERMISOS.productosExportar)

  if (ficha.isError) return <Aviso tono="error" error={ficha.error}>{mensajeErrorProducto(toApiError(ficha.error), tConocido)}</Aviso>
  if (ficha.isPending) return <Cargando texto={t("Cargando ficha…")} />
  const { producto, condiciones, fecha, subproducto: sub, elegibilidad: e, cupos, restricciones, tasas, comisiones, seguros, sistemasAmortizacion } = ficha.data
  const delProducto = (heredado: boolean) => heredado ? t(' · del producto') : ''
  const edad =
    e.edadMinima == null && e.edadMaxima == null
      ? t("Sin límite de edad")
      : t('{min} a {max} años', { min: e.edadMinima ?? 0, max: e.edadMaxima ?? t('sin máximo') })
  // De dónde sale la edad mínima que rige (la más alta)
  const origen = [
    e.edadMinimaSubproducto != null && t('subproducto {edad}', { edad: e.edadMinimaSubproducto }),
    e.edadMinimaRed != null && t('red {edad}', { edad: e.edadMinimaRed }),
    e.edadMinimaPolitica != null && t('política de crédito {edad}', { edad: e.edadMinimaPolitica }),
  ].filter(Boolean)

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 print:max-w-none print:bg-white print:[&_*]:text-black print:[&_*]:bg-white">
      <div className="flex items-center justify-between gap-3 print:hidden">
        <Link to={rutaProducto(producto.idProducto)} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-heading">
          <ArrowLeft className="size-4" aria-hidden />
          {producto.nombreProducto}
        </Link>
        {puedeImprimir && <Button variant="outline" disabled={imprimir.isPending} onClick={() => imprimir.mutate()}>
          <Printer />
          {t('Imprimir')}
        </Button>}
      </div>
      {imprimir.error && <Aviso tono="error" error={imprimir.error}>{mensajeErrorProducto(toApiError(imprimir.error), tConocido)}</Aviso>}
      <header>
        <p className="text-sm text-muted-foreground">
          {tConocido(ETIQUETA_TIPO[producto.tipoProducto])} · {producto.nombreProducto}
        </p>
        <h1 className="text-[32px] leading-tight font-bold text-heading">{sub.nombreSubProducto}</h1>
        <p className="text-sm text-muted-foreground">
          {sub.codigoSubProducto} · {t(sub.estadoCatalogo ?? (sub.estado === 'A' ? 'Activo' : 'Suspendido'))} · {edad}
          {origen.length > 0 && t(' (mínima: {origen})', { origen: origen.join(', ') })}
        </p>
        {producto.descripcion && <p className="mt-2 text-base text-heading">{producto.descripcion}</p>}
      </header>

      <div className="grid gap-6 rounded-3xl border border-border bg-card p-6 sm:grid-cols-2">
        <Bloque titulo={fecha ? t('Condiciones vigentes al {fecha}', { fecha: fechaProducto(language, fecha) }) : t('Condiciones vigentes')} vacio={!condiciones}>
          {condiciones && <>
            <li>{t("Apertura:")} {dinero(condiciones.montoAperturaMinimo)}</li>
            <li>{t("Saldo mínimo:")} {dinero(condiciones.saldoMinimo)}</li>
            <li>{t("Interés anual:")} {condiciones.tasaInteresAnual} % {condiciones.periodicidadInteres}</li>
            <li>{t("Mantenimiento:")} {dinero(condiciones.costoMantenimiento)} {condiciones.periodicidadCosto}</li>
            {condiciones.mesesInactividad != null && <li>{t('Inactividad: {meses} meses', { meses: condiciones.mesesInactividad })}</li>}
            <li>{t('Vigencia: {desde} a {hasta}', { desde: fechaProducto(language, condiciones.vigenciaDesde), hasta: condiciones.vigenciaHasta ? fechaProducto(language, condiciones.vigenciaHasta) : t('sin fecha final') })}</li>
          </>}
        </Bloque>
        <Bloque titulo={t('Elegibilidad')} vacio={false}>
          <li>{t("Tipo de cliente:")} {e.tipoClientePermitido === 'Juridico' ? t('Jurídico') : t(e.tipoClientePermitido ?? 'Ambos')}</li>
          <li>{t("Edad:")} {edad}</li>
          <li>{e.requiereTutor ? t("Requiere tutor verificable") : t("No requiere tutor")}</li>
          {e.maximoPorCliente != null && <li>{t("Máximo por cliente:")} {e.maximoPorCliente}</li>}
        </Bloque>
        <Bloque titulo={t('Tasas de interés')} vacio={tasas.length === 0}>
          {tasas.map((tasa) => (
            <li key={tasa.idTasaInteres}>
              {porcentaje(tasa.tasaNominalAnual, language)} · {ETIQUETA_TIPO_TASA[tasa.tipoTasa as TipoTasa] ? tConocido(ETIQUETA_TIPO_TASA[tasa.tipoTasa as TipoTasa]) : tasa.tipoTasa} · {t('{min} a {max}', { min: dinero(tasa.montoMinimo), max: dinero(tasa.montoMaximo) })}
              {tasa.plazoMaximoMeses ? t(' · hasta {meses} meses', { meses: tasa.plazoMaximoMeses }) : ''}
              {delProducto(tasa.delProducto)}
            </li>
          ))}
        </Bloque>
        <Bloque titulo={t('Comisiones y recargos')} vacio={comisiones.length === 0}>
          {comisiones.map((c) => (
            <li key={c.idComision}>
              {c.descripcion} · {c.tipoCalculo === 'Porcentaje' ? `${c.valor} %` : dinero(c.valor)} · {c.nombreCanal}
              {delProducto(c.delProducto)}
            </li>
          ))}
        </Bloque>
        <Bloque titulo={t('Seguros')} vacio={seguros.length === 0}>
          {seguros.map((s) => (
            <li key={s.idSeguro}>
              {s.nombre} · {s.tipoCalculo === 'Porcentaje' ? `${s.valor} %` : dinero(s.valor)}
              {s.esObligatorio ? t(" · obligatorio") : ''}
              {delProducto(s.delProducto)}
            </li>
          ))}
        </Bloque>
        {producto.tipoProducto === 'Credito' ? (
          <Bloque titulo={t('Tablas de amortización')} vacio={sistemasAmortizacion.length === 0}>
            {sistemasAmortizacion.map((s) => (
              <li key={s}>{s === 'FRANCES' ? t("Francés (cuota fija)") : s === 'ALEMAN' ? t("Alemán (capital fijo)") : s}</li>
            ))}
          </Bloque>
        ) : (
          <>
          <Bloque titulo={t('Cupos por canal')} vacio={cupos.length === 0}>
            {cupos.map((c) => (
              <li key={c.idCanal}>
                {t('{canal}: {diario} al día, {mensual} al mes, hasta {monto} por transacción y {cantidad} por día', { canal: c.nombreCanal, diario: dinero(c.cupoDiarioMaximo), mensual: dinero(c.cupoMensualMaximo), monto: dinero(c.montoMaxTransaccion), cantidad: c.maxTransaccionesDia ?? "" })}
              </li>
            ))}
          </Bloque>
          <div className="flex flex-col gap-2 print:hidden">
            {canales.data && <AvisoCanalSinCupo canales={canales.data} idSubProducto={sub.idSubProducto} />}
            <Link to={rutaCuposCanal(sub.idSubProducto)} className="text-sm text-link underline">{t("Configurar cupos por canal")}</Link>
          </div>
          </>
        )}
        {restricciones && (
          <Bloque titulo={t('Restricciones')} vacio={restricciones.saldoMinimo == null && restricciones.diasSinRetiros == null}>
            {restricciones.saldoMinimo != null && <li>{t('Saldo mínimo de {saldo}', { saldo: dinero(restricciones.saldoMinimo) })}</li>}
            {restricciones.diasSinRetiros != null && <li>{t('Sin retiros durante {dias} días desde la apertura', { dias: restricciones.diasSinRetiros })}</li>}
          </Bloque>
        )}
        <CuentasSubproducto idSubProducto={sub.idSubProducto} />
      </div>
      {/* La ficha se imprime para el cliente: el historial de auditoría queda fuera del papel */}
      <div className="print:hidden">
        <PestanaHistorial tipo="ProductosFinancieros.SubProducto" id={sub.idSubProducto} />
      </div>
    </div>
  )
}
