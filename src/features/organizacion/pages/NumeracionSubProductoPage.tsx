import { useTranslateKnown } from '@/shared/i18n/use-translate'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore, usePuedeFuncion } from '@/features/auth'
import { ApiError, toApiError } from '@/shared/api'
import { Aviso, AvisoRequiereAprobacion, Button, Cargando, Input } from '@/shared/ui'
import { obtenerFicha } from '@/features/organizacion/api/productos.api'
import { obtenerNumeracion, previsualizarNumeracion, solicitarNumeracion } from '@/features/organizacion/api/numeracion.api'
import { ALGORITMOS, reglaNumeracionSchema, type Numeracion, type ReglaNumeracion } from '@/features/organizacion/api/numeracion.contract'
import { LineaVigencias } from '@/features/organizacion/components/LineaVigencias'
import { PestanasSubProducto } from '@/features/organizacion/components/PestanasSubProducto'

function Formulario({ id, actual, ocupado, enviar }: { id: number; actual: Numeracion['regla']; ocupado: boolean; enviar: (regla: ReglaNumeracion) => void }) {
  const t = useTranslateKnown()
  const [datos, setDatos] = useState({ prefijo: actual?.prefijo ?? '', incluyeAgencia: actual?.incluyeAgencia ?? false, longitudSecuencia: String(actual?.longitudSecuencia ?? 8), algoritmoVerificador: actual?.algoritmoVerificador ?? 'NINGUNO' })
  const [consultada, setConsultada] = useState(datos)
  useEffect(() => { const t = setTimeout(() => setConsultada(datos), 400); return () => clearTimeout(t) }, [datos])
  const regla = reglaNumeracionSchema.safeParse({ ...consultada, longitudSecuencia: Number(consultada.longitudSecuencia) })
  const previa = useQuery({ queryKey: ['productos', 'numeracion', 'ejemplo', id, consultada], queryFn: ({ signal }) => previsualizarNumeracion(id, reglaNumeracionSchema.parse({ ...consultada, longitudSecuencia: Number(consultada.longitudSecuencia) }), signal), enabled: regla.success, retry: false })
  const esperando = JSON.stringify(consultada) !== JSON.stringify(datos)
  const cambiar = (campo: keyof typeof datos, valor: string | boolean) => setDatos(v => ({ ...v, [campo]: valor }))
  const submit = (e: FormEvent) => { e.preventDefault(); const r = reglaNumeracionSchema.safeParse({ ...datos, longitudSecuencia: Number(datos.longitudSecuencia) }); if (r.success && !esperando && previa.data?.estadoSecuencia === 'DISPONIBLE') enviar(r.data) }
  return <form className="space-y-5" onSubmit={submit}><fieldset disabled={ocupado} className="grid gap-4 sm:grid-cols-2"><label className="space-y-1 text-sm">{t("Prefijo")}<Input value={datos.prefijo} maxLength={6} inputMode="numeric" autoComplete="off" onChange={e => cambiar('prefijo', e.target.value)} required /></label><label className="space-y-1 text-sm">{t("Dígitos de la secuencia")}<Input type="number" min={6} max={10} step={1} value={datos.longitudSecuencia} onChange={e => cambiar('longitudSecuencia', e.target.value)} required /></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={datos.incluyeAgencia} onChange={e => cambiar('incluyeAgencia', e.target.checked)} />{t("Incluir código de agencia")}</label><label className="space-y-1 text-sm">{t("Dígito verificador")}<select className="h-10 w-full rounded-lg border border-border bg-background px-3" value={datos.algoritmoVerificador} onChange={e => cambiar('algoritmoVerificador', e.target.value)}>{Object.entries(ALGORITMOS).map(([v, nombre]) => <option key={v} value={v}>{t(nombre)}</option>)}</select></label></fieldset>
    <section className="rounded-xl bg-muted/40 p-4" aria-label={t("Ejemplo de numeración")}><h3 className="font-semibold">{t("Ejemplo de número de cuenta")}</h3>{!regla.success ? <p className="mt-2 text-sm text-muted-foreground">{datos.prefijo ? t(regla.error.issues[0]?.message ?? '') : t("Ingrese un prefijo para ver el ejemplo.")}</p> : esperando || previa.isFetching ? <p className="mt-2 text-sm">{t("Actualizando ejemplo...")}</p> : previa.isError ? <Aviso tono="error" error={previa.error}>{toApiError(previa.error).message}</Aviso> : previa.data?.ejemplo ? <p className="mt-2 break-all font-mono text-2xl font-semibold tabular-nums">{previa.data.ejemplo}</p> : <p className="mt-2 text-sm">{previa.data?.estadoSecuencia === 'AGOTADA' ? t("La secuencia esta agotada. Seleccione otro formato.") : t("No hay una agencia disponible para mostrar el ejemplo.")}</p>}<p className="mt-2 text-xs text-muted-foreground">{t("El ejemplo no reserva un número. La regla requiere aprobación.")}</p>{datos.incluyeAgencia && previa.data?.agenciaEjemplo && <p className="mt-1 text-xs text-muted-foreground">{t("Código de agencia del ejemplo:")} {previa.data.agenciaEjemplo}</p>}</section>
    <Button type="submit" disabled={ocupado || esperando || !regla.success || previa.isFetching || previa.isError || previa.data?.estadoSecuencia !== 'DISPONIBLE'}>{ocupado ? t("Enviando solicitud...") : t("Solicitar aprobación")}</Button>
  </form>
}

export function NumeracionSubProductoPage() {
  const t = useTranslateKnown()
  const { idSubProducto = '' } = useParams(), id = Number(idSubProducto)
  const valido = Number.isSafeInteger(id) && id > 0
  const usuario = useAuthStore(s => s.user)
  const permiso = Boolean(usuario?.roles.includes('ADMIN') && usuario.permisos.includes('prd-numeracion'))
  const puedeEditar = usePuedeFuncion('productos.numeracion', permiso) && permiso
  const cliente = useQueryClient()
  const ficha = useQuery({ queryKey: ['productos', 'ficha', id], queryFn: () => obtenerFicha(id), enabled: valido })
  const numeracion = useQuery({ queryKey: ['productos', 'numeracion', id], queryFn: ({ signal }) => obtenerNumeracion(id, signal), enabled: valido && ficha.data?.producto.tipoProducto === 'Cuenta' })
  const solicitud = useMutation({ mutationFn: (regla: ReglaNumeracion) => solicitarNumeracion(id, regla), onSuccess: r => { cliente.setQueryData<Numeracion>(['productos', 'numeracion', id], anterior => anterior ? { ...anterior, solicitudPendiente: r.idSolicitud } : anterior); void cliente.invalidateQueries({ queryKey: ['productos', 'numeracion', id] }); void cliente.invalidateQueries({ queryKey: ['aprobaciones'] }) }, onError: error => { if (error instanceof ApiError && error.code === 'REGLA_EN_USO') void cliente.invalidateQueries({ queryKey: ['productos', 'numeracion', id] }) } })
  if (!valido) return <Aviso tono="error">{t("El identificador del subproducto no es válido.")}</Aviso>
  if (ficha.isPending) return <Cargando texto={t("Cargando subproducto...")} />
  if (ficha.isError) return <Aviso tono="error" error={ficha.error}>{toApiError(ficha.error).message}</Aviso>
  if (ficha.data.producto.tipoProducto !== 'Cuenta') return <Aviso>{t("La numeración corresponde a subproductos de cuenta.")}</Aviso>
  if (numeracion.isPending) return <Cargando texto={t("Cargando numeración...")} />
  if (numeracion.isError) return <Aviso tono="error" error={numeracion.error}>{toApiError(numeracion.error).message}</Aviso>
  const actual = numeracion.data, regla = actual.regla
  const puede = puedeEditar && ficha.data.subproducto.estadoCatalogo !== 'Retirado'
  return <div className="mx-auto flex min-w-0 w-full max-w-6xl flex-col gap-6"><Link className="text-link underline" to={`/productos/${ficha.data.producto.idProducto}`}>{t("Volver al producto")}</Link><header><p className="text-sm text-muted-foreground">{ficha.data.producto.nombreProducto}</p><h1 className="text-3xl font-bold text-heading">{ficha.data.subproducto.nombreSubProducto}</h1></header><PestanasSubProducto id={id} tipo="Cuenta" activa="numeracion" />
    {actual.usada && <Aviso>{t("Esta regla ya se utilizó para abrir cuentas y no se puede cambiar.")}</Aviso>}{!puede && <Aviso>{t("Solo tiene permisos de lectura.")}</Aviso>}{actual.solicitudPendiente && <AvisoRequiereAprobacion idSolicitud={actual.solicitudPendiente} />}{solicitud.isError && <Aviso tono="error" error={solicitud.error}>{toApiError(solicitud.error).message}</Aviso>}
    <section className="min-w-0 rounded-3xl border border-border bg-card p-4 sm:p-6"><h2 className="mb-4 text-xl font-semibold">{regla?.idSolicitud ? t("Regla aprobada") : t("Regla de numeración")}</h2>{regla ? <LineaVigencias dobleColumna eventos={[{ id: regla.idReglaNumeracion, titulo: t('Formato del número de cuenta'), desde: regla.vigenciaDesde, hasta: regla.vigenciaHasta, estado: actual.usada ? 'En uso' : 'Disponible', responsable: regla.responsable, valores: { [t('Prefijo')]: regla.prefijo, [t('Incluir código de agencia')]: regla.incluyeAgencia ? t("Si") : t("No"), [t('Dígitos de secuencia')]: String(regla.longitudSecuencia), [t('Dígito verificador')]: t(ALGORITMOS[regla.algoritmoVerificador]), [t('Ejemplo de número')]: actual.ejemplo ?? (actual.estadoSecuencia === 'AGOTADA' ? t("Secuencia agotada") : t("No disponible")) } }]} /> : <p className="text-sm text-muted-foreground">{t("Este modelo todavía no tiene una regla aprobada.")}</p>}</section>
    {puede && !actual.usada && !actual.solicitudPendiente && <section className="min-w-0 rounded-3xl border border-border bg-card p-4 sm:p-6"><h2 className="mb-4 text-xl font-semibold">{regla ? t("Solicitar cambio de regla") : t("Definir numeración")}</h2><Formulario key={regla?.idReglaNumeracion ?? 'nueva'} id={id} actual={regla} ocupado={solicitud.isPending} enviar={r => solicitud.mutate(r)} /></section>}
  </div>
}
