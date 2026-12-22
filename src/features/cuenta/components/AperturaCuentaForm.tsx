import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { CircleAlert, Landmark, WalletCards } from 'lucide-react'

import { apiClient, toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, Input } from '@/shared/ui'
import { CLIENTES_ENDPOINTS } from '@/features/clientes/api/clientes.contract'
import { useAuthStore } from '@/features/auth'
import { obtenerFicha } from '@/features/organizacion/api/productos.api'
import { useAgencias, useProductos, type Agencia, type Producto } from '@/features/catalogos'
import {
  a11y,
  BuscarCliente,
  FieldError,
  FormSection,
  nombreCliente,
  opcionClassName,
  useClientePorIdentificacion,
  type Cliente,
} from '@/features/tarjetas'
import type { CuentaAbierta as Cuenta, CuentaCreate } from '@/features/cuenta/api/apertura.contract'
import { consultarHabilitacion } from '@/features/cuenta/api/apertura.api'
import { ConfirmarAperturaDialog } from '@/features/cuenta/components/ConfirmarAperturaDialog'
import { CuentaAbierta } from '@/features/cuenta/components/CuentaAbierta'
import { useAbrirCuenta } from '@/features/cuenta/hooks/useAperturaCuenta'
import { campoErrorApertura, mensajeErrorApertura, type CampoApertura } from '@/features/cuenta/lib/apertura'
import { esDeCertificados, etiquetaAgencia, formatearMonto } from '@/features/cuenta/lib/formato'
import {
  aCuentaCreate,
  aperturaVacia,
  aperturaCuentaSchema,
  type AperturaCuentaData,
  type AperturaCuentaInput,
} from '@/features/cuenta/schemas/apertura-cuenta.schema'

/** A-01 · Busca al cliente y, si está activo, abre su cuenta de ahorro o corriente */
export function AperturaCuentaForm() {
  const t = useTranslate()
  const [identificacion, setIdentificacion] = useState<string>()
  const [abierta, setAbierta] = useState<Cuenta | null>(null)

  const consultaCliente = useClientePorIdentificacion(identificacion)
  const cliente: Cliente | null = consultaCliente.data ?? null

  const buscarCliente = (valor: string) => {
    if (valor !== identificacion) setIdentificacion(valor)
  }

  const nuevaApertura = () => {
    setAbierta(null)
    setIdentificacion(undefined)
  }

  if (abierta && cliente) {
    return <CuentaAbierta cuenta={abierta} nombreCliente={nombreCliente(cliente)} onNueva={nuevaApertura} />
  }

  return (
    <section className="flex flex-col gap-10 rounded-3xl border border-border bg-card p-6 not-dark:shadow-xl not-dark:shadow-brand-ink/5 sm:p-10">
      <FormSection numero={1} title={t("Cliente")} description={t("Busca al cliente que abre la cuenta. Debe estar activo.")}>
        <BuscarCliente
          buscada={identificacion}
          cliente={cliente}
          buscando={consultaCliente.isFetching}
          error={consultaCliente.error}
          onBuscar={buscarCliente}
          avisoInactivo={t("El cliente no está activo: no se le puede abrir una cuenta. Revisa su situación en su ficha.")}
        />
      </FormSection>

      {/* Un cliente no activo bloquea el resto: el backend lo rechazaría con CLIENTE_NO_ACTIVO */}
      {cliente?.estado === 'Activo' && (
        <DatosApertura key={cliente.idCliente} cliente={cliente} onAbierta={setAbierta} onCancelar={nuevaApertura} />
      )}
    </section>
  )
}

interface DatosAperturaProps {
  cliente: Cliente
  onAbierta: (cuenta: Cuenta) => void
  onCancelar: () => void
}

/** Espera los catálogos: la agencia del usuario se preselecciona al crear el formulario */
function DatosApertura(props: DatosAperturaProps) {
  const t = useTranslate()
  const id = props.cliente.idCliente
  const habilitacion = useQuery({
    queryKey: ['clientes', 'habilitacion', id],
    queryFn: () => consultarHabilitacion(id),
  })
  const productos = useProductos('Cuenta', undefined, props.cliente.idCliente)
  const agencias = useAgencias()
  const idAgenciaUsuario = useAuthStore((state) => state.user?.idAgencia ?? null)

  if (habilitacion.isPending) return <Cargando texto={t("Verificando la habilitación del cliente…")} />
  if (habilitacion.isError) return <Aviso tono="error">{t("No pudimos verificar la habilitación del cliente.")}</Aviso>
  if (!habilitacion.data.habilitado) {
    return <Aviso tono="error">
      {t("El cliente no está habilitado para abrir una cuenta.")}
      <ul className="list-disc pl-5">
        {habilitacion.data.motivos.filter(motivo => motivo !== 'ARCHIVOS_NO_EXIGIDOS').map(motivo => (
          <li key={motivo}>{motivoHabilitacion(motivo, t)}</li>
        ))}
      </ul>
    </Aviso>
  }
  if (productos.isLoading || agencias.isLoading) return <Cargando texto={t("Cargando productos y agencias…")} />
  if (productos.isError) return <Aviso tono="error">{t("No pudimos cargar los productos de cuenta. Inténtalo más tarde.")}</Aviso>
  if (agencias.isError) return <Aviso tono="error">{t("No pudimos cargar las agencias. Inténtalo más tarde.")}</Aviso>

  const conVariantes = productos.data.filter((producto) => producto.subproductos.length > 0)
  const activas = agencias.data.filter((agencia) => agencia.estado === 'A')
  if (!conVariantes.length) return <Aviso>{t("No hay productos de cuenta disponibles para abrir.")}</Aviso>
  if (!activas.length) return <Aviso>{t("No hay agencias activas donde abrir la cuenta.")}</Aviso>

  const agencia = activas.find(item => item.idAgencia === idAgenciaUsuario)
  if (!agencia) return <Aviso>{t("Selecciona una agencia activa para abrir la cuenta.")}</Aviso>
  return <FormularioApertura {...props} productos={conVariantes} agencia={agencia} />
}

function motivoHabilitacion(codigo: string, t: ReturnType<typeof useTranslate>) {
  switch (codigo) {
    case 'CLIENTE_NO_ACTIVO': return t("El cliente debe estar activo.")
    case 'CONSENTIMIENTO_NO_VIGENTE': return t("Falta un consentimiento vigente.")
    case 'RIESGO_NO_APROBADO_VIGENTE': return t("Falta una evaluación de riesgo aprobada y vigente.")
    default: return codigo.startsWith('ARCHIVO_OBLIGATORIO_FALTANTE:')
      ? t("Falta el archivo obligatorio {archivo}.", { archivo: codigo.split(":")[1] })
      : t("Revisa los requisitos de habilitación en la ficha del cliente.")
  }
}

interface FormularioAperturaProps extends DatosAperturaProps {
  productos: Producto[]
  agencia: Agencia
}

function FormularioApertura({ cliente, productos, agencia, onAbierta, onCancelar }: FormularioAperturaProps) {
  const language = useLanguage()
  const t = useTranslate()
  const [firmante, setFirmante] = useState('')
  const [referencia, setReferencia] = useState('')
  const esEmpresa = cliente.tipoCliente === 'Juridico'
  const representacion = useQuery({
    queryKey: ['cuentas', 'representacion-apertura', cliente.idCliente],
    enabled: esEmpresa,
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<{
        idVersion: number; fechaFin: string | null; minimoFirmantes: number;
        nombres: Record<string, string>; obligatorios: number[];
        representantes: { idCliente: number }[];
      }[]>(`${CLIENTES_ENDPOINTS.detalle(cliente.idCliente)}/relaciones/representacion`, { signal })
      return data.find(version => version.fechaFin === null) ?? null
    },
  })
  const vigente = representacion.data
  const bloqueada = esEmpresa && (!representacion.isSuccess || Boolean(
    vigente && (vigente.minimoFirmantes !== 1 || !firmante || !referencia.trim()),
  ))
  const subproductos = productos.flatMap((producto) => producto.subproductos.map((sub) => ({ ...sub, producto })))
  const buscarSubproducto = (id: string) => subproductos.find((sub) => String(sub.idSubProducto) === id)

  const {
    control,
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<AperturaCuentaInput, unknown, AperturaCuentaData>({
    resolver: zodResolver(aperturaCuentaSchema),
    defaultValues: subproductos.length === 1 ? { ...aperturaVacia, idSubProducto: String(subproductos[0].idSubProducto) } : aperturaVacia,
  })
  const idSubProducto = useWatch({ control, name: 'idSubProducto' })
  const elegido = buscarSubproducto(idSubProducto)
  const certificado = elegido ? esDeCertificados(elegido.producto) : false
  const ficha = useQuery({
    queryKey: ['productos', 'ficha', elegido?.idSubProducto],
    queryFn: () => obtenerFicha(Number(idSubProducto)),
    enabled: elegido !== undefined,
  })
  const condiciones = ficha.data?.condiciones

  const abrir = useAbrirCuenta()
  const [porConfirmar, setPorConfirmar] = useState<AperturaCuentaData | null>(null)
  const [acreditacionConfirmada, setAcreditacionConfirmada] = useState<CuentaCreate['acreditacion']>()
  /** Adónde va el foco cuando el diálogo se cierra por un error del servidor */
  const focoTrasError = useRef<CampoApertura | 'aviso' | null>(null)
  const avisoError = useRef<HTMLParagraphElement>(null)

  const revisar = (valor: AperturaCuentaData) => {
    if (!condiciones || bloqueada) return
    abrir.reset()
    setAcreditacionConfirmada(vigente ? {
      idVersion: vigente.idVersion, idFirmante: Number(firmante), referencia: referencia.trim(),
    } : undefined)
    setPorConfirmar(valor)
  }

  const confirmar = () => {
    if (!porConfirmar) return
    focoTrasError.current = null
    abrir.mutate({
      ...aCuentaCreate(porConfirmar, cliente.idCliente),
      ...(acreditacionConfirmada ? { acreditacion: acreditacionConfirmada } : {}),
    }, {
      onSuccess: onAbierta,
      onError: (error) => {
        const apiError = toApiError(error)
        const campo = campoErrorApertura(apiError)
        if (campo) setError(campo, { message: mensajeErrorApertura(apiError) })
        focoTrasError.current = campo ?? 'aviso'
        setPorConfirmar(null)
      },
    })
  }

  const alCerrarDialogo = (event: Event) => {
    const destino = focoTrasError.current
    if (!destino) return
    event.preventDefault()
    focoTrasError.current = null
    if (destino === 'aviso') avisoError.current?.focus()
    else setFocus(destino)
  }

  const localize = useTranslateKnown()
  const apiError = abrir.isError ? toApiError(abrir.error) : null
  // Los errores de un campo se muestran junto a él; el resto, en el aviso general
  const errorGeneral = apiError && !campoErrorApertura(apiError) ? mensajeErrorApertura(apiError, localize) : null

  const resumen = porConfirmar && elegido && [
    { label: t("Cliente"), valor: `${nombreCliente(cliente)} · ${cliente.identificacion}` },
    { label: t("Producto"), valor: `${elegido.producto.nombreProducto} · ${elegido.nombreSubProducto}` },
    { label: t("Agencia"), valor: etiquetaAgencia(agencia) },
    { label: t("Estado inicial"), valor: certificado ? t('Pendiente del primer aporte') : t('Pendiente de depósito') },
  ]

  return (
    <form onSubmit={handleSubmit(revisar)} noValidate className="flex flex-col gap-10">
      <FormSection numero={2} title={t("Producto")} description={subproductos.length > 1 ? t("Elige el producto y su variante.") : undefined}>
        {subproductos.length === 1 && elegido ? <p className="font-medium">{elegido.producto.nombreProducto} · {elegido.nombreSubProducto}</p> : <div
          role="radiogroup"
          aria-label={t("Producto de cuenta")}
          className="flex flex-col gap-2"
          {...a11y('idSubProducto', errors.idSubProducto?.message)}
        >
          {subproductos.map((sub) => (
            <label key={sub.idSubProducto} className={opcionClassName}>
              <input type="radio" value={String(sub.idSubProducto)} className="peer sr-only" {...register('idSubProducto')} />
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground peer-checked:bg-primary peer-checked:text-primary-foreground">
                <Landmark className="size-[18px]" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium text-heading">
                  {sub.producto.nombreProducto} · {sub.nombreSubProducto}
                </span>
                <span className="text-sm text-muted-foreground">
                  {esDeCertificados(sub.producto)
                    ? t("Certificados de aportación")
                    : sub.producto.tipoCuenta === 'Ahorro' ? t("Cuenta de ahorro") : sub.producto.tipoCuenta === 'Corriente' ? t("Cuenta corriente") : sub.producto.tipoCuenta}
                </span>
              </span>
            </label>
          ))}
        </div>}
        <FieldError id="idSubProducto" error={errors.idSubProducto?.message && (apiError && campoErrorApertura(apiError) === "idSubProducto" ? mensajeErrorApertura(apiError, localize) : localize(errors.idSubProducto.message))} />
        {elegido && ficha.isPending && <Cargando texto={t("Cargando las condiciones vigentes…")} />}
        {elegido && ficha.isError && <Aviso tono="error">{t("No pudimos consultar las condiciones vigentes.")}</Aviso>}
        {elegido && ficha.isSuccess && !condiciones && <Aviso>{t("El subproducto no tiene condiciones vigentes.")}</Aviso>}
        {condiciones && (
          <div className="rounded-xl border border-border p-4">
            <h3 className="font-semibold text-heading">{t("Condiciones vigentes")}</h3>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              <div><dt>{certificado ? t("Primer aporte mínimo") : t("Depósito mínimo")}</dt><dd>{formatearMonto(condiciones.montoAperturaMinimo, language)}</dd></div>
              {!certificado && <><div><dt>{t("Saldo mínimo")}</dt><dd>{formatearMonto(condiciones.saldoMinimo, language)}</dd></div>
              <div><dt>{t("Interés anual")}</dt><dd>{condiciones.tasaInteresAnual}%</dd></div>
              <div><dt>{t("Mantenimiento")}</dt><dd>{formatearMonto(condiciones.costoMantenimiento, language)}</dd></div></>}
              <div><dt>{t("Vigente desde")}</dt><dd>{condiciones.vigenciaDesde}</dd></div>
              {condiciones.vigenciaHasta && <div><dt>{t("Vigente hasta")}</dt><dd>{condiciones.vigenciaHasta}</dd></div>}
            </dl>
          </div>
        )}
      </FormSection>

      <FormSection numero={3} title={certificado ? t("Apertura del certificado") : t("Apertura")} description={certificado ? t("El certificado se abre en tu agencia activa y queda pendiente del primer aporte.") : t("La cuenta se abre en tu agencia activa y queda pendiente del primer depósito.")}>
        <p className="font-medium text-heading">{etiquetaAgencia(agencia)}</p>
        {esEmpresa && representacion.isPending && <Cargando texto={t("Consultando la representación vigente.")} />}
        {esEmpresa && representacion.isError && <Aviso tono="error">{t("No pudimos consultar la representación.")} <Button type="button" onClick={() => void representacion.refetch()}>{t("Reintentar")}</Button></Aviso>}
        {vigente && vigente.minimoFirmantes > 1 && <Aviso>{t("Esta apertura requiere firmas conjuntas. El flujo actual todavía no permite verificarlas.")}</Aviso>}
        {vigente?.minimoFirmantes === 1 && <div className="grid gap-4">
          <label className="grid gap-1">{t("Firmante de esta apertura")}
            <select value={firmante} onChange={e => setFirmante(e.target.value)} required className="rounded-md border bg-field p-2">
              <option value="">{t("Selecciona un representante")}</option>
              {vigente.representantes.filter(p => !vigente.obligatorios.length || vigente.obligatorios.includes(p.idCliente)).map(p => (
                <option key={p.idCliente} value={p.idCliente}>{vigente.nombres[p.idCliente] ?? t("Ficha {id}", { id: p.idCliente })}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">{t("Referencia de la firma verificada para esta apertura")}
            <Input value={referencia} onChange={e => setReferencia(e.target.value)} maxLength={250} required />
          </label>
        </div>}
      </FormSection>

      {errorGeneral && (
        <p
          ref={avisoError}
          tabIndex={-1}
          role="alert"
          className="flex items-center gap-2 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive outline-none"
        >
          <CircleAlert className="size-4 shrink-0" />
          {errorGeneral}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 border-t border-border pt-6 sm:flex-row sm:justify-between">
        <Button type="button" variant="outline" onClick={onCancelar} className="h-[52px] rounded-xl px-6 text-base">
          {t("Cancelar")}
        </Button>
        <Button type="submit" disabled={bloqueada || (!!elegido && !condiciones)} className="h-[52px] rounded-xl px-8 text-base font-semibold hover:bg-primary/90">
          <WalletCards />
          {certificado ? t("Revisar y abrir certificado") : t("Revisar y abrir cuenta")}
        </Button>
      </div>

      <ConfirmarAperturaDialog
        certificado={certificado}
        abierto={!!resumen}
        resumen={resumen || []}
        enviando={abrir.isPending}
        onConfirmar={confirmar}
        onCancelar={() => setPorConfirmar(null)}
        onCloseAutoFocus={alCerrarDialogo}
      />
    </form>
  )
}
