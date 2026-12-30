import { useTranslateKnown } from '@/shared/i18n/use-translate'
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { useActividadesEconomicas } from '@/features/catalogos'

import type { Cliente, ClienteUpdate } from '@/features/clientes/api/gestion-clientes'
import { ErrorCliente } from '@/features/clientes/components/ErrorCliente'
import { Field, fieldClassName } from '@/features/clientes/components/form-fields'
import { useArchivosCliente } from '@/features/clientes/hooks/useConsultaClientes'
import { MENSAJE_CORREO, MENSAJE_NOMBRE, MENSAJE_RAZON_SOCIAL, esCorreo, esNombre, esRazonSocial } from '@/shared/lib/validaciones'
import { Button, Input } from '@/shared/ui'

type Campo = keyof ClienteUpdate
type Seccion = 'ordinarios' | 'sensibles'
interface CampoTexto { campo: Campo; label: string; type?: string; min?: number; max?: number; requerido: boolean }

/**
 * E5-05 · Llegan enmascarados (`******4065`): empiezan vacíos con la máscara de placeholder y solo se
 * envían si se escribe un valor nuevo (vacío = sin cambio).
 */
const ENMASCARADOS: Campo[] = ['identificacion', 'email', 'telefonoCelular', 'telefonoConvencional', 'fechaNacimiento']
const AYUDA_ENMASCARADO = 'Escribe el nuevo valor para cambiarlo'

const estadosCiviles = ['Soltero', 'Casado', 'Divorciado', 'Viudo', 'Union Libre'] as const
/** Campos anulables: vacío se envía como null */
const anulables: Campo[] = ['telefonoConvencional', 'nombreComercial']
const CAMPOS_NOMBRE: Campo[] = ['nombres', 'apellidos', 'razonSocial']

const contacto: CampoTexto[] = [
  { campo: 'telefonoCelular', label: 'Celular', type: 'tel', min: 7, max: 15, requerido: false },
  { campo: 'telefonoConvencional', label: 'Teléfono convencional', type: 'tel', max: 15, requerido: false },
]
const nombreComercial: CampoTexto = { campo: 'nombreComercial', label: 'Nombre comercial', max: 250, requerido: false }
const nombres: CampoTexto = { campo: 'nombres', label: 'Nombres', max: 250, requerido: true }
const identidadNatural: CampoTexto[] = [nombres, { campo: 'apellidos', label: 'Apellidos', max: 250, requerido: true }]
const identidadJuridico: CampoTexto[] = [
  { ...nombres, label: 'Nombres registrados' },
  { campo: 'razonSocial', label: 'Razón social', max: 250, requerido: true },
]
const identidadComun: CampoTexto[] = [
  { campo: 'fechaNacimiento', label: 'Fecha de nacimiento o constitución', type: 'date', requerido: false },
  { campo: 'email', label: 'Correo electrónico principal', min: 5, max: 150, requerido: false },
]
const selector = `${fieldClassName} w-full border text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 dark:scheme-dark`

/**
 * E5-04 · Dos secciones que se guardan por separado: los datos ordinarios se aplican al
 * instante; los de identidad y el correo principal los aprueba otra persona.
 */
export function EditarClienteForm({ cliente, guardar, ocupado, error, onBorrador }: {
  cliente: Cliente
  guardar: (cambios: ClienteUpdate) => Promise<void>
  ocupado: boolean
  error: Error | null
  onBorrador?: (sucio: boolean) => void
}) {
  const t = useTranslateKnown()
  const [borrador, setBorrador] = useState<Partial<Record<Campo, string>>>({})
  const [respaldo, setRespaldo] = useState('')
  const [enviada, setEnviada] = useState<Seccion | null>(null)
  const natural = cliente.tipoCliente === 'Natural'
  const actividades = useActividadesEconomicas()
  const original = (campo: Campo) => ENMASCARADOS.includes(campo) ? '' : String(cliente[campo as keyof Cliente] ?? '')
  const valor = (campo: Campo) => borrador[campo] ?? original(campo)
  const cambiar = (campo: Campo, texto: string) => setBorrador((previo) => ({ ...previo, [campo]: texto }))
  /** Solo se revisa lo que cambia; en una persona jurídica «nombres» guarda la razón social. */
  const errorForma = (campo: Campo, texto: string) => {
    const valorNuevo = texto.trim()
    if (!valorNuevo || valorNuevo === original(campo)) return ''
    if (campo === 'email') return esCorreo(valorNuevo) ? '' : t(MENSAJE_CORREO)
    if (campo === 'apellidos' || (campo === 'nombres' && natural)) return esNombre(valorNuevo) ? '' : t(MENSAJE_NOMBRE)
    if (CAMPOS_NOMBRE.includes(campo) || campo === 'nombreComercial') return esRazonSocial(valorNuevo) ? '' : t(MENSAJE_RAZON_SOCIAL)
    return ''
  }
  const valorActividad = valor('idActividadEconomica')
  const actividadEnLista = actividades.data?.some((opcion) => String(opcion.idActividadEconomica) === valorActividad)
  // Dos niveles CIIU: el grupo (sección) y luego sus actividades (divisiones)
  const grupoDe = (a: { codigoSeccion?: string | null; seccion?: string | null; areaActividad: string }) =>
    a.codigoSeccion && a.seccion ? `${a.codigoSeccion} · ${a.seccion}` : a.areaActividad
  const grupos = [...new Set((actividades.data ?? []).map(grupoDe))]
  const actual = actividades.data?.find((a) => String(a.idActividadEconomica) === valorActividad)
  const [grupoElegido, setGrupo] = useState('')
  const grupo = grupoElegido || (actual ? grupoDe(actual) : '')
  const delGrupo = (actividades.data ?? []).filter((a) => grupoDe(a) === grupo)

  const textosOrdinarios = [...(natural ? [] : [nombreComercial]), ...contacto]
  const textosSensibles = [...(natural ? identidadNatural : identidadJuridico), ...identidadComun]
  const camposSeccion: Record<Seccion, Campo[]> = {
    ordinarios: [...textosOrdinarios.map((c) => c.campo), 'idActividadEconomica', ...(natural ? ['estadoCivil' as const] : [])],
    sensibles: textosSensibles.map((c) => c.campo),
  }
  const cambiados = (seccion: Seccion) =>
    camposSeccion[seccion].filter((campo) => borrador[campo] !== undefined && borrador[campo].trim() !== original(campo))
  const hayBorrador = cambiados('ordinarios').length > 0 || cambiados('sensibles').length > 0
  useEffect(() => onBorrador?.(hayBorrador), [hayBorrador, onBorrador])
  const cambioNombre = cambiados('sensibles').some((campo) => CAMPOS_NOMBRE.includes(campo))
  const archivos = useArchivosCliente(cliente.idCliente, cambioNombre)
  const archivosLimpios = (archivos.data?.archivos ?? []).filter((a) => a.estadoAnalisis === 'Limpio' && !a.reemplazado)
  const clasesArchivo = archivos.data?.clases ?? []
  const nombreClase = (codigo: string) => clasesArchivo.find((c) => c.codigo === codigo)?.nombre ?? codigo

  function armar(seccion: Seccion): ClienteUpdate {
    const cambios: Record<string, unknown> = {}
    for (const campo of cambiados(seccion)) {
      const texto = (borrador[campo] ?? '').trim()
      if (campo === 'idActividadEconomica') cambios[campo] = texto ? Number(texto) : null
      else if (anulables.includes(campo)) cambios[campo] = texto || null
      else cambios[campo] = texto
    }
    if (seccion === 'sensibles' && cambioNombre && respaldo) cambios.idArchivoRespaldo = Number(respaldo)
    return cambios as ClienteUpdate
  }

  async function enviar(seccion: Seccion, event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (ocupado || !cambiados(seccion).length) return
    setEnviada(seccion)
    try {
      await guardar(armar(seccion))
      // Solo se limpia la sección guardada; la otra conserva lo que se escribió.
      setBorrador((previo) => Object.fromEntries(Object.entries(previo).filter(([campo]) => !camposSeccion[seccion].includes(campo as Campo))))
      if (seccion === 'sensibles') setRespaldo('')
    } catch {
      // Conserva los valores escritos para corregir o reintentar.
    }
  }

  const textos = (lista: CampoTexto[]) => lista.map((campo) => (
    <Field key={campo.campo} id={`editar-${campo.campo}`} label={t(campo.label)} optional={!campo.requerido && !ENMASCARADOS.includes(campo.campo)}>
      <Input id={`editar-${campo.campo}`} className={fieldClassName} type={campo.type ?? 'text'} inputMode={campo.campo === 'email' ? 'email' : undefined}
        minLength={campo.min} maxLength={campo.max} required={campo.requerido} value={valor(campo.campo)}
        placeholder={ENMASCARADOS.includes(campo.campo) ? placeholderEnmascarado(cliente[campo.campo as keyof Cliente], campo.campo, t) : undefined}
        pattern={campo.requerido && !campo.type ? '.*\\S.*' : undefined}
        onChange={(event) => {
          event.target.setCustomValidity(errorForma(campo.campo, event.target.value))
          cambiar(campo.campo, event.target.value)
        }} />
      {campo.campo === 'fechaNacimiento' && cliente.fechaNacimientoEnmascarada && (
        // Un campo de fecha no admite placeholder: la máscara va debajo.
        <p className="text-sm text-muted-foreground">{t('Registrada')}: {cliente.fechaNacimientoEnmascarada} · {t(AYUDA_ENMASCARADO)}</p>
      )}
    </Field>
  ))

  return (
    <div className="grid gap-4">
      <SeccionEdicion titulo={t("Datos de contacto y generales")} descripcion={t("Se guardan al instante.")}
        ocupado={ocupado} hayCambios={cambiados('ordinarios').length > 0} error={enviada === 'ordinarios' ? error : null}
        boton={t("Guardar cambios")} onSubmit={(event) => void enviar('ordinarios', event)}>
        {textos(textosOrdinarios)}
        {natural && (
          <Field id="editar-estado-civil" label={t("Estado civil")}>
            <select id="editar-estado-civil" className={selector} required value={valor('estadoCivil')}
              onChange={(event) => cambiar('estadoCivil', event.target.value)}>
              <option value="">{t("Seleccionar")}</option>
              {estadosCiviles.map((estado) => <option key={estado} value={estado}>{estado === 'Union Libre' ? t("Unión libre") : t(estado)}</option>)}
            </select>
          </Field>
        )}
        <Field id="editar-grupo-actividad" label={t("Grupo de actividad económica")} optional>
          <select id="editar-grupo-actividad" className={selector} disabled={!actividades.data.length} value={grupo}
            onChange={(event) => {
              setGrupo(event.target.value)
              cambiar('idActividadEconomica', '')
            }}>
            <option value="">{t("Sin actividad")}</option>
            {grupos.map((nombre) => <option key={nombre} value={nombre}>{nombre}</option>)}
          </select>
        </Field>
        <Field id="editar-actividad" label={t("Actividad económica")} optional>
          <select id="editar-actividad" className={selector} disabled={!grupo} value={valorActividad}
            onChange={(event) => cambiar('idActividadEconomica', event.target.value)}>
            <option value="">{grupo ? t("Elige la actividad") : t("Elige primero el grupo")}</option>
            {valorActividad && !actividadEnLista && <option value={valorActividad}>{t('Actividad registrada')} (ID {valorActividad})</option>}
            {delGrupo.map((actividad) => (
              <option key={actividad.idActividadEconomica} value={actividad.idActividadEconomica}>
                {actividad.codigoCiiu ? `${actividad.codigoCiiu} · ${actividad.descripcion}` : actividad.descripcion}
              </option>
            ))}
          </select>
          {actividades.isPending && <p role="status" className="text-sm text-muted-foreground">{t('Cargando actividades…')}</p>}
          {actividades.isError && <ErrorCliente error={actividades.error} reintentar={() => void actividades.refetch()} />}
        </Field>
      </SeccionEdicion>

      <SeccionEdicion titulo={t("Identidad y correo principal")} etiqueta={t("Requiere aprobación")}
        descripcion={t("Otra persona debe aprobar estos cambios; mientras tanto el cliente conserva sus datos actuales. Un cambio de nombre puede exigir un documento de respaldo.")}
        ocupado={ocupado} hayCambios={cambiados('sensibles').length > 0} error={enviada === 'sensibles' ? error : null}
        boton={t("Enviar a aprobación")} onSubmit={(event) => void enviar('sensibles', event)}>
        {textos(textosSensibles)}
        {cambioNombre && (
          <Field id="editar-idArchivoRespaldo" label={t("Documento de respaldo")} optional>
            <select id="editar-idArchivoRespaldo" className={selector} value={respaldo}
              disabled={archivos.isPending || archivosLimpios.length === 0}
              onChange={(event) => setRespaldo(event.target.value)}>
              <option value="">{t("Sin documento de respaldo")}</option>
              {archivosLimpios.map((archivo) => (
                <option key={archivo.idArchivo} value={archivo.idArchivo}>
                  {`${archivo.nombreClaseDocumento ?? nombreClase(archivo.claseDocumento)} · ${archivo.nombreOriginal} · ${t('Versión')} ${archivo.version}`}
                </option>
              ))}
            </select>
            {archivos.isPending && <p role="status" className="text-sm text-muted-foreground">{t('Cargando archivos…')}</p>}
            {archivos.isError && <ErrorCliente error={archivos.error} reintentar={() => void archivos.refetch()} />}
            {!archivos.isPending && !archivos.isError && archivosLimpios.length === 0 && (
              <p className="text-sm text-muted-foreground">
                {t('No hay archivos limpios vigentes. Puedes subir uno en la sección Archivos de la ficha.')}
              </p>
            )}
          </Field>
        )}
        <p className="text-sm text-muted-foreground sm:col-span-2">
          {t('Para corregir la identificación utiliza la sección Documentos de la ficha.')}
        </p>
        <p className="text-sm text-muted-foreground sm:col-span-2">
          {cliente.emailVerificado ? t("El correo principal está verificado por el personal; si cambia, la marca se borra al aprobarse.") : t("El correo principal no está verificado.")}
        </p>
      </SeccionEdicion>
    </div>
  )
}

function placeholderEnmascarado(actual: unknown, campo: Campo, t: (message: string) => string) {
  if (campo === 'telefonoCelular') return typeof actual === 'string' && actual ? actual : t("Nuevo número")
  return typeof actual === 'string' && actual ? `${actual} · ${t(AYUDA_ENMASCARADO)}` : t(AYUDA_ENMASCARADO)
}

function SeccionEdicion({ titulo, etiqueta, descripcion, ocupado, hayCambios, error, boton, onSubmit, children }: {
  titulo: string
  etiqueta?: string
  descripcion: string
  ocupado: boolean
  hayCambios: boolean
  error: Error | null
  boton: string
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  children: ReactNode
}) {
  const t = useTranslateKnown()
  const id = useId()
  return (
    <form aria-labelledby={id} className="grid gap-4 rounded-2xl border border-border bg-card p-5" onSubmit={onSubmit}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={id} className="text-xl font-semibold text-heading">{titulo}</h2>
        {etiqueta && <span className="rounded-full border border-border px-2 py-0.5 text-xs font-medium">{etiqueta}</span>}
      </div>
      <p className="text-sm text-muted-foreground">{descripcion}</p>
      <fieldset disabled={ocupado} className="grid gap-4 sm:grid-cols-2">{children}</fieldset>
      {error && <ErrorCliente error={error} />}
      <Button type="submit" className="justify-self-start" disabled={ocupado || !hayCambios}>
        {ocupado ? t('Guardando…') : boton}
      </Button>
    </form>
  )
}
