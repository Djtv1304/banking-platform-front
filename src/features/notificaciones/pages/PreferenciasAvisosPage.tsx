import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { Message } from '@/shared/i18n/catalog'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { formatearCentavos } from '@/shared/lib/monto'
import {
  Aviso,
  Button,
  Cargando,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  ErrorApi,
  Input,
  InsigniaEstado,
  Label,
  MontoInput,
} from '@/shared/ui'
import { guardarPreferencias, obtenerPreferencias, registrarSuscripcion, simularAviso } from '@/features/notificaciones/api/plantillas.api'
import { MEDIOS, OTORGANTES, type AccionSuscripcion, type Medio, type Otorgante, type Preferencias, type TipoEnvio } from '@/features/notificaciones/api/plantillas.contract'
import { CANALES } from '@/features/notificaciones/api/notificaciones.contract'
import { SelectorCliente } from '@/features/notificaciones/components/SelectorCliente'
import {
  ACCION_HECHA,
  cambiadasPorOtra,
  exigeRespaldo,
  leerMonto,
  NOMBRE_ACCION,
  NOMBRE_MEDIO,
  NOMBRE_OTORGANTE,
  NOMBRE_TIPO,
  validarPreferencias,
  type FormularioPreferencias,
} from '@/features/notificaciones/lib/plantillas'
import { fechaHora, NOMBRE_CANAL, textoMotivo } from '@/features/notificaciones/lib/presentacion'

const SELECT = 'h-9 rounded-xl border border-border bg-field px-3 text-sm text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50'
const TARJETA = 'flex flex-col gap-4 rounded-2xl border border-border bg-card p-5'
const clave = (idCliente: number) => ['notificaciones', 'preferencias', idCliente] as const

/** NOT-I02 · Lo que cada cliente decide recibir. Los avisos de seguridad y de movimientos salen siempre. */
export function PreferenciasAvisosPage() {
  const t = useTranslate()
  const [idCliente, setIdCliente] = useState<number | null>(null)
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t('Preferencias de avisos')}</h1>
        <p className="text-muted-foreground">{t('Registra lo que el cliente pide sobre recordatorios y promociones. Los avisos de seguridad, movimientos y cobros se envían siempre.')}</p>
      </div>
      <section className={TARJETA}>
        <div className="flex max-w-md flex-col gap-1.5">
          <Label htmlFor="pref-cliente">{t('Cliente')}</Label>
          <SelectorCliente id="pref-cliente" onChange={(id) => setIdCliente(id ? Number(id) : null)} />
        </div>
      </section>
      {idCliente !== null && <PreferenciasCliente key={idCliente} idCliente={idCliente} />}
    </div>
  )
}

export function PreferenciasCliente({ idCliente }: { idCliente: number }) {
  const t = useTranslate()
  // Al cargar las actuales, el formulario se arma de nuevo con ellas
  const [carga, setCarga] = useState(0)
  const consulta = useQuery({
    queryKey: clave(idCliente),
    queryFn: () => obtenerPreferencias(idCliente),
    gcTime: 0,
    // Cada lectura deja constancia: no se repite al volver a la ventana
    refetchOnWindowFocus: false,
  })
  if (consulta.isPending) return <Cargando texto={t('Cargando preferencias…')} />
  if (consulta.isError) return <ErrorApi error={consulta.error} reintentar={() => void consulta.refetch()} />
  return (
    <>
      <Canales
        key={carga}
        datos={consulta.data}
        cargando={consulta.isFetching}
        onCargar={() => void consulta.refetch().then((r) => { if (r.isSuccess) setCarga((n) => n + 1) })}
      />
      <Suscripciones datos={consulta.data} />
      <Simulador datos={consulta.data} />
    </>
  )
}

export function ErrorAlGuardar({ error, cargando, onCargar }: { error: unknown; cargando: boolean; onCargar: () => void }) {
  const t = useTranslate()
  if (!cambiadasPorOtra(error)) return <ErrorApi error={error} />
  return (
    <>
      <ErrorApi error={error} mensaje={t('Otra persona cambió estas preferencias mientras las editabas. No se guardó nada: carga las actuales y repite tu cambio.')} />
      <Button type="button" variant="outline" className="self-start" disabled={cargando} onClick={onCargar}>{t('Cargar las actuales')}</Button>
    </>
  )
}

function Canales({ datos, cargando, onCargar }: { datos: Preferencias; cargando: boolean; onCargar: () => void }) {
  const t = useTranslate()
  const cliente = useQueryClient()
  const [form, setForm] = useState<FormularioPreferencias>(() => ({
    canales: datos.canales,
    horaDesde: datos.horaDesde?.slice(0, 5) ?? '',
    horaHasta: datos.horaHasta?.slice(0, 5) ?? '',
    montoMinimo: datos.montoMinimo === null ? '' : formatearCentavos(Math.round(datos.montoMinimo * 100)),
  }))
  // La que se leyó con este formulario: registrar una baja renueva `datos`, pero no lo que se ve aquí
  const [version, setVersion] = useState(datos.version)
  const [error, setError] = useState<Message | null>(null)
  const guardar = useMutation({
    mutationFn: (edicion: Parameters<typeof guardarPreferencias>[1]) => guardarPreferencias(datos.idCliente, edicion),
    onSuccess: (nuevas) => {
      setVersion(nuevas.version)
      cliente.setQueryData(clave(datos.idCliente), nuevas)
    },
  })
  const cambiar = (cambio: Partial<FormularioPreferencias>) => {
    setForm((actual) => ({ ...actual, ...cambio }))
    setError(null)
    guardar.reset()
  }
  const enviar = () => {
    const resultado = validarPreferencias(form, version)
    if ('error' in resultado) return setError(resultado.error)
    guardar.mutate(resultado.datos)
  }
  return (
    <form noValidate className={TARJETA} onSubmit={(e) => { e.preventDefault(); enviar() }}>
      <h2 className="text-lg font-semibold text-heading">{t('Recordatorios y promociones de {cliente}', { cliente: datos.cliente })}</h2>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t('Canales por los que acepta recibirlos')}</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          {CANALES.map((canal) => (
            <div key={canal} className="flex items-center gap-2">
              <Checkbox
                id={`pref-${canal}`}
                checked={form.canales.includes(canal)}
                onCheckedChange={(marcado) => cambiar({ canales: CANALES.filter((c) => (c === canal ? marcado === true : form.canales.includes(c))) })}
              />
              <Label htmlFor={`pref-${canal}`}>{t(NOMBRE_CANAL[canal])}</Label>
            </div>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pref-desde">{t('Desde las (opcional)')}</Label>
          <Input id="pref-desde" type="time" value={form.horaDesde} onChange={(e) => cambiar({ horaDesde: e.target.value })} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pref-hasta">{t('Hasta las (opcional)')}</Label>
          <Input id="pref-hasta" type="time" value={form.horaHasta} onChange={(e) => cambiar({ horaHasta: e.target.value })} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pref-monto">{t('Avisar solo desde (dólares, opcional)')}</Label>
          <MontoInput id="pref-monto" value={form.montoMinimo} onChange={(montoMinimo) => cambiar({ montoMinimo })} />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t('Horas de Ecuador. Un recordatorio fuera de ese horario espera a que empiece; uno por un monto menor no se envía. Las promociones salen solo de lunes a viernes; sin horas elegidas, de 08:00 a 20:00.')}</p>
      {error && <Aviso tono="error">{t(error)}</Aviso>}
      {guardar.isError && <ErrorAlGuardar error={guardar.error} cargando={cargando} onCargar={onCargar} />}
      {guardar.isSuccess && <Aviso>{t('Preferencias guardadas.')}</Aviso>}
      <Button type="submit" className="self-start" disabled={guardar.isPending}>{t('Guardar preferencias')}</Button>
    </form>
  )
}

function Suscripciones({ datos }: { datos: Preferencias }) {
  const t = useTranslate()
  const conocido = useTranslateKnown()
  const idioma = useLanguage()
  const [accion, setAccion] = useState<{ tipo: TipoEnvio; accion: AccionSuscripcion } | null>(null)
  return (
    <section className={TARJETA}>
      <h2 className="text-lg font-semibold text-heading">{t('Autorizaciones y bajas')}</h2>
      <ul className="flex flex-col gap-3">
        {datos.suscripciones.map((s) => (
          <li key={s.tipo} className="flex flex-col gap-3 rounded-xl border border-border p-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-heading">{t(NOMBRE_TIPO[s.tipo])}</h3>
              <InsigniaEstado tono={s.activa ? 'exito' : 'neutro'}>{s.activa ? t('Los recibe') : t('No los recibe')}</InsigniaEstado>
            </div>
            {s.tipo === 'COMERCIAL' && s.ultimaAccion === 'ALTA' && <p>{t('El cliente autorizó, pero falta que lo confirme.')}</p>}
            {s.tipo === 'COMERCIAL' && s.ultimaAccion === null && <p>{t('Sin autorización del cliente no se envía ninguna promoción.')}</p>}
            <div className="flex flex-wrap gap-2">
              {s.acciones.map((a) => (
                <Button key={a} type="button" size="sm" variant="outline" aria-label={`${t(NOMBRE_ACCION[a])}: ${t(NOMBRE_TIPO[s.tipo])}`} onClick={() => setAccion({ tipo: s.tipo, accion: a })}>{t(NOMBRE_ACCION[a])}</Button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <h3 className="text-base font-semibold text-heading">{t('Historial de autorizaciones y bajas')}</h3>
      {datos.historial.length === 0 ? <p role="status" className="text-sm">{t('Sin registros todavía.')}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t('Historial de autorizaciones y bajas')}</caption>
            <thead>
              <tr className="border-b border-border">
                {(['Fecha', 'Tipo de aviso', 'Acción', 'Medio', 'Respaldo', 'Versión del texto', 'Quién autorizó'] as const).map((titulo) => <th key={titulo} scope="col" className="p-2">{t(titulo)}</th>)}
              </tr>
            </thead>
            <tbody>
              {datos.historial.map((h, i) => (
                <tr key={i} className="border-b border-border">
                  <td className="p-2 whitespace-nowrap">{fechaHora(h.registradoUtc, idioma)}</td>
                  <td className="p-2">{t(NOMBRE_TIPO[h.tipo])}</td>
                  <td className="p-2">{t(ACCION_HECHA[h.accion])}</td>
                  <td className="p-2">{t(NOMBRE_MEDIO[h.medio])}</td>
                  <td className="p-2 wrap-break-word">{h.referencia ?? '—'}</td>
                  <td className="p-2 wrap-break-word">{h.versionTexto ?? '—'}</td>
                  <td className="p-2">{h.otorgante ? t(NOMBRE_OTORGANTE[h.otorgante]) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <h3 className="text-base font-semibold text-heading">{t('Avisos que siempre se envían')}</h3>
      <p className="text-sm text-muted-foreground">{t('Son de seguridad, movimientos y cobros: ni las preferencias ni una baja los detienen.')}</p>
      <ul className="grid list-disc gap-1 pl-5 text-sm sm:grid-cols-2">
        {datos.obligatorios.map((o) => <li key={o.evento}>{conocido(o.nombre)}</li>)}
      </ul>
      <Dialog open={accion !== null} onOpenChange={(abierto) => { if (!abierto) setAccion(null) }}>
        <DialogContent className="gap-5 p-6 sm:max-w-lg">
          {accion && <RegistrarAccion {...accion} idCliente={datos.idCliente} onListo={() => setAccion(null)} />}
        </DialogContent>
      </Dialog>
    </section>
  )
}

function RegistrarAccion({ tipo, accion, idCliente, onListo }: { tipo: TipoEnvio; accion: AccionSuscripcion; idCliente: number; onListo: () => void }) {
  const t = useTranslate()
  const cliente = useQueryClient()
  const [medio, setMedio] = useState<Medio>('OFICINA')
  const [referencia, setReferencia] = useState('')
  const [version, setVersion] = useState('')
  const [otorgante, setOtorgante] = useState<Otorgante | ''>('')
  const [intento, setIntento] = useState(false)
  const obligatoria = exigeRespaldo(tipo, accion)
  // Al confirmar rige la versión que ya aceptó
  const pideVersion = obligatoria && accion === 'ALTA'
  const falta = intento && obligatoria && !referencia.trim()
  const faltaVersion = intento && pideVersion && !version.trim()
  const faltaOtorgante = intento && obligatoria && !otorgante
  const registrar = useMutation({
    mutationFn: () => registrarSuscripcion(idCliente, { tipo, accion, medio, referencia: referencia.trim() || null, versionTexto: pideVersion ? version.trim() : null, otorgante: obligatoria && otorgante ? otorgante : null }),
    onSuccess: (nuevas) => { cliente.setQueryData(clave(idCliente), nuevas); onListo() },
  })
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        setIntento(true)
        if (obligatoria && (!referencia.trim() || !otorgante || (pideVersion && !version.trim()))) return
        registrar.mutate()
      }}
    >
      <DialogHeader>
        <DialogTitle className="text-lg font-semibold text-heading">{t(NOMBRE_ACCION[accion])}</DialogTitle>
        <DialogDescription>{t(NOMBRE_TIPO[tipo])}. {t('Queda registrado con la fecha y no se puede borrar.')}</DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="pref-medio">{t('Medio por el que lo pidió')}</Label>
        <select id="pref-medio" className={SELECT} value={medio} onChange={(e) => setMedio(MEDIOS.find((m) => m === e.target.value) ?? 'OFICINA')}>
          {MEDIOS.map((m) => <option key={m} value={m}>{t(NOMBRE_MEDIO[m])}</option>)}
        </select>
      </div>
      {obligatoria && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pref-otorgante">{t('Quién autoriza (obligatorio)')}</Label>
          <select
            id="pref-otorgante"
            className={SELECT}
            value={otorgante}
            aria-invalid={faltaOtorgante}
            aria-describedby={faltaOtorgante ? 'pref-otorgante-error' : 'pref-otorgante-ayuda'}
            onChange={(e) => setOtorgante(OTORGANTES.find((o) => o === e.target.value) ?? '')}
          >
            <option value="">{t('Selecciona una opción')}</option>
            {OTORGANTES.map((o) => <option key={o} value={o}>{t(NOMBRE_OTORGANTE[o])}</option>)}
          </select>
          <p id="pref-otorgante-ayuda" className="text-xs text-muted-foreground">{t('Por un menor de 15 años autoriza su tutor; por una empresa, su representante legal.')}</p>
          {faltaOtorgante && <p id="pref-otorgante-error" role="alert" className="text-xs text-destructive">{t('Indica quién autoriza.')}</p>}
        </div>
      )}
      {pideVersion && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pref-version">{t('Versión del texto que aceptó (obligatorio)')}</Label>
          <Input
            id="pref-version"
            autoComplete="off"
            maxLength={80}
            value={version}
            aria-invalid={faltaVersion}
            aria-describedby={faltaVersion ? 'pref-version-error' : 'pref-version-ayuda'}
            onChange={(e) => setVersion(e.target.value)}
          />
          <p id="pref-version-ayuda" className="text-xs text-muted-foreground">{t('La que aparece en el formulario o en el guion de la llamada.')}</p>
          {faltaVersion && <p id="pref-version-error" role="alert" className="text-xs text-destructive">{t('Indica la versión del texto que aceptó el cliente.')}</p>}
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="pref-referencia">{obligatoria ? t('Respaldo (obligatorio)') : t('Respaldo (opcional)')}</Label>
        <Input
          id="pref-referencia"
          autoComplete="off"
          maxLength={100}
          value={referencia}
          aria-invalid={falta}
          aria-describedby={falta ? 'pref-referencia-error' : 'pref-referencia-ayuda'}
          onChange={(e) => { setReferencia(e.target.value) }}
        />
        <p id="pref-referencia-ayuda" className="text-xs text-muted-foreground">{t('Número de formulario, de llamada o de caso. No escribas datos personales.')}</p>
        {falta && <p id="pref-referencia-error" role="alert" className="text-xs text-destructive">{t('Indica el respaldo de la autorización.')}</p>}
      </div>
      {registrar.isError && <ErrorApi error={registrar.error} />}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" disabled={registrar.isPending} onClick={onListo}>{t('Cancelar')}</Button>
        <Button type="submit" disabled={registrar.isPending}>{t('Registrar')}</Button>
      </div>
    </form>
  )
}

/** Los eventos que el cliente sí decide; los obligatorios llegan con sus preferencias. */
const OPCIONALES = [
  ['CUOTA_POR_VENCER', 'Recordatorio de cuota'],
  ['DOCUMENTO_VENCIDO', 'Documento vencido'],
  ['TARJETA_VENCIDA', 'Tarjeta vencida'],
  ['CAMPANA_COMERCIAL', 'Promoción o campaña'],
] as const satisfies readonly (readonly [string, Message])[]

function Simulador({ datos }: { datos: Preferencias }) {
  const t = useTranslate()
  const conocido = useTranslateKnown()
  const idioma = useLanguage()
  const [evento, setEvento] = useState<string>(OPCIONALES[0][0])
  const [monto, setMonto] = useState('')
  const [invalido, setInvalido] = useState(false)
  const probar = useMutation({ mutationFn: (valor: number | null) => simularAviso(datos.idCliente, evento, valor) })
  // Tras cambiar una preferencia, el resultado anterior ya no vale
  const [vistos, setVistos] = useState(datos)
  if (vistos !== datos) { setVistos(datos); probar.reset() }
  const limpiar = () => { probar.reset(); setInvalido(false) }
  return (
    <form
      noValidate
      className={TARJETA}
      onSubmit={(e) => {
        e.preventDefault()
        const valor = leerMonto(monto)
        if (valor === undefined) return setInvalido(true)
        probar.mutate(valor)
      }}
    >
      <h2 className="text-lg font-semibold text-heading">{t('Comprobar un aviso')}</h2>
      <p className="text-sm text-muted-foreground">{t('Muestra si este cliente recibiría el aviso ahora con lo guardado. No envía nada.')}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="sim-evento">{t('Evento')}</Label>
          <select id="sim-evento" className={SELECT} value={evento} onChange={(e) => { setEvento(e.target.value); limpiar() }}>
            {OPCIONALES.map(([codigo, nombre]) => <option key={codigo} value={codigo}>{t(nombre)}</option>)}
            {datos.obligatorios.map((o) => <option key={o.evento} value={o.evento}>{conocido(o.nombre)}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="sim-monto">{t('Monto del aviso (opcional)')}</Label>
          <MontoInput id="sim-monto" value={monto} onChange={(valor) => { setMonto(valor); limpiar() }} />
        </div>
      </div>
      {invalido && <Aviso tono="error">{t('Escribe un monto mayor que cero o deja el campo vacío.')}</Aviso>}
      {probar.isError && <ErrorApi error={probar.error} />}
      {probar.data && (
        <Aviso>
          <p><strong>{probar.data.proximoUtc ? t('Se envía más tarde: {fecha}.', { fecha: fechaHora(probar.data.proximoUtc, idioma) }) : probar.data.seEnvia ? t('Se envía.') : t('No se envía.')}</strong></p>
          {probar.data.motivo && <p>{textoMotivo(probar.data.motivo, t)}</p>}
          {probar.data.obligatorio && <p>{t('Aviso obligatorio: el cliente no puede desactivarlo.')}</p>}
          {probar.data.canales.length > 0 && <p>{t('Canales que puede usar: {canales}', { canales: probar.data.canales.map((c) => t(NOMBRE_CANAL[c])).join(', ') })}</p>}
        </Aviso>
      )}
      <Button type="submit" variant="outline" className="self-start" disabled={probar.isPending}>{t('Comprobar')}</Button>
    </form>
  )
}
