import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  cambiarExoneracion, CLAVE_GESTION_COMISIONES, crearExoneracion, listarExoneraciones, type Comision, type Exoneracion,
} from '@/features/catalogos/api/comisiones.api'
import { useProductos } from '@/features/catalogos/hooks/useCatalogos'
import {
  alcanceExoneracion, cambiosExoneracion, exoneracionAFormulario, leerExoneracion, reglaYaEmpezo, type FormularioExoneracion,
} from '@/features/catalogos/lib/comisiones'
import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, ErrorApi, Input, InsigniaEstado } from '@/shared/ui'

const SELECT = 'block w-full rounded-lg border border-border bg-field p-2'

/**
 * E1-12 · Reglas de exoneración de la comisión: por producto o subproducto y tipo de cliente. Gana la regla más
 * específica y los porcentajes no se acumulan; eso lo decide el backend al cobrar.
 */
export function ExoneracionesComision({ comision, puedeEditar, hoy }: { comision: Comision; puedeEditar: boolean; hoy: string }) {
  const clave = [...CLAVE_GESTION_COMISIONES, comision.idComision, 'exoneraciones']
  const cliente = useQueryClient()
  const productos = useProductos()
  const reglas = useQuery({ queryKey: clave, queryFn: ({ signal }) => listarExoneraciones(comision.idComision, signal), retry: false })
  const [editando, setEditando] = useState<Exoneracion | 'nueva' | null>(null)
  const t = useTranslate()
  const known = useTranslateKnown()
  const language = useLanguage()
  const [aviso, setAviso] = useState<string | null>(null)
  const estado = useMutation({
    mutationFn: (regla: Exoneracion) => cambiarExoneracion(regla.idExoneracion, { estado: regla.estado === 'A' ? 'I' : 'A' }),
    onSuccess: (regla) => setAviso(regla.estado === 'A' ? 'Regla activada.' : 'Regla desactivada.'),
    onSettled: () => cliente.invalidateQueries({ queryKey: clave }),
  })

  const nombres = {
    producto: (id: number) => productos.data.find((p) => p.idProducto === id)?.nombreProducto ?? t('Producto {id}', { id }),
    subproducto: (id: number) =>
      productos.data.flatMap((p) => p.subproductos).find((s) => s.idSubProducto === id)?.nombreSubProducto ?? t('Subproducto {id}', { id }),
  }

  function terminar(mensaje: string) {
    setEditando(null)
    setAviso(mensaje)
    void cliente.invalidateQueries({ queryKey: clave })
  }

  return (
    <section className="space-y-3" aria-labelledby={`exoneraciones-${comision.idComision}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`exoneraciones-${comision.idComision}`} className="text-lg font-semibold">{t("Reglas de exoneración")}</h2>
        {puedeEditar && editando === null && (
          <Button type="button" variant="outline" onClick={() => { setAviso(null); estado.reset(); setEditando('nueva') }}>{t("Nueva regla")}</Button>
        )}
      </div>
      {reglas.isPending && <Cargando texto={t("Cargando reglas…")} />}
      {reglas.isError && <ErrorApi error={reglas.error} reintentar={() => void reglas.refetch()} />}
      {reglas.data?.length === 0 && <p className="text-sm text-muted-foreground">{t("La comisión no tiene reglas de exoneración.")}</p>}
      {!!reglas.data?.length && (
        <ul className="space-y-2">
          {reglas.data.map((r) => (
            <li key={r.idExoneracion} className="space-y-2 rounded-xl border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{r.codigo ? `${r.codigo} · ` : ''}{alcanceExoneracion(r, nombres, known)}</span>
                <InsigniaEstado tono={r.estado === 'A' ? 'exito' : 'neutro'}>{r.estado === 'A' ? t("Activa") : t("Inactiva")}</InsigniaEstado>
              </div>
              <p className="text-sm">
                {t('Exonera el {porcentaje} %', { porcentaje: r.porcentajeExonerado.toLocaleString(language === 'en' ? 'en-US' : 'es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) })}
                {r.operacionesGratisMes !== null && ` · ${t('{cantidad} operaciones gratis al mes', { cantidad: r.operacionesGratisMes })}`}
              </p>
              <p className="text-sm">{t("Prioridad")} {r.prioridad}</p>
              <p className="text-sm text-muted-foreground">{t("Desde")} {r.vigenciaDesde}{r.vigenciaHasta ? ` ${t('hasta antes del {fecha}', { fecha: r.vigenciaHasta })}` : ''}</p>
              {puedeEditar && editando === null && (
                <div className="flex flex-wrap gap-2">
                  {!reglaYaEmpezo(r, hoy) && (
                    <Button type="button" size="sm" variant="outline" onClick={() => { setAviso(null); estado.reset(); setEditando(r) }}>{t("Editar")}</Button>
                  )}
                  <Button type="button" size="sm" variant="outline" disabled={estado.isPending} onClick={() => { setAviso(null); estado.mutate(r) }}>
                    {r.estado === 'A' ? t("Desactivar") : t("Activar")}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {puedeEditar && editando !== null && (
        <FormularioRegla
          key={editando === 'nueva' ? 'nueva' : editando.idExoneracion}
          comision={comision}
          regla={editando === 'nueva' ? undefined : editando}
          hoy={hoy}
          productos={productos.data}
          onCancelar={() => setEditando(null)}
          onGuardada={terminar}
        />
      )}
      {estado.isError && <ErrorApi error={estado.error} />}
      {aviso && <Aviso>{known(aviso)}</Aviso>}
    </section>
  )
}

interface PropsFormulario {
  comision: Comision
  regla?: Exoneracion
  hoy: string
  productos: ReturnType<typeof useProductos>['data']
  onCancelar: () => void
  onGuardada: (mensaje: string) => void
}

function FormularioRegla({ comision, regla, hoy, productos, onCancelar, onGuardada }: PropsFormulario) {
  const [campos, setCampos] = useState<FormularioExoneracion>(() => exoneracionAFormulario(regla))
  const t = useTranslate()
  const known = useTranslateKnown()
  const [problema, setProblema] = useState<string | null>(null)
  const guardar = useMutation({
    mutationFn: async (entrada: Parameters<typeof crearExoneracion>[0]) => {
      if (!regla) return crearExoneracion(entrada)
      const cambios = cambiosExoneracion(regla, entrada)
      return Object.keys(cambios).length ? cambiarExoneracion(regla.idExoneracion, cambios) : null
    },
    onSuccess: (resultado) => {
      if (resultado === null) setProblema('La regla ya tiene esos valores.')
      else onGuardada(regla ? 'Regla actualizada.' : 'Regla registrada.')
    },
    // El código repetido se corrige en su campo; el resto lo explica ErrorApi con el detalle del backend
    onError: (error) => {
      if (toApiError(error).code === 'EXONERACION_CODIGO_DUPLICADO') setProblema('Ya existe otra regla con ese código. Usa otro o déjalo vacío.')
    },
  })
  const subproductos = productos.find((p) => String(p.idProducto) === campos.idProducto)?.subproductos ?? []
  const cambiar = (campo: keyof FormularioExoneracion) => (valor: string) =>
    setCampos((c) => ({ ...c, [campo]: valor, ...(campo === 'idProducto' && { idSubProducto: '' }) }))

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    guardar.reset()
    const leida = leerExoneracion(campos, comision.idComision, hoy, regla?.estado)
    setProblema('error' in leida ? leida.error : null)
    if ('regla' in leida) guardar.mutate(leida.regla)
  }

  return (
    <form className="space-y-3 rounded-xl border border-border p-4" onSubmit={enviar} aria-label={regla ? t("Editar regla de exoneración") : t("Nueva regla de exoneración")}>
      <h3 className="font-semibold">{regla ? t("Editar regla de exoneración") : t("Nueva regla de exoneración")}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">{t("Producto")}
          <select className={SELECT} value={campos.idProducto} onChange={(e) => cambiar('idProducto')(e.target.value)}>
            <option value="">{t("Todos los productos")}</option>
            {productos.map((p) => <option key={p.idProducto} value={p.idProducto}>{p.nombreProducto}</option>)}
          </select>
        </label>
        <label className="block text-sm">{t("Subproducto")}
          <select className={SELECT} value={campos.idSubProducto} disabled={subproductos.length === 0} onChange={(e) => cambiar('idSubProducto')(e.target.value)}>
            <option value="">{t("Todos los subproductos")}</option>
            {subproductos.map((s) => <option key={s.idSubProducto} value={s.idSubProducto}>{s.nombreSubProducto}</option>)}
          </select>
        </label>
        <label className="block text-sm">{t("Tipo de cliente")}
          <select className={SELECT} value={campos.tipoCliente} onChange={(e) => cambiar('tipoCliente')(e.target.value)}>
            <option value="">{t("Todos los clientes")}</option>
            <option value="Natural">{t("Persona natural")}</option>
            <option value="Juridico">{t("Persona jurídica")}</option>
          </select>
        </label>
        <label className="block text-sm">{t("Porcentaje exonerado")}
          <Input inputMode="decimal" formatoNumerico="porcentaje" value={campos.porcentajeExonerado} onChange={(e) => cambiar('porcentajeExonerado')(e.target.value)} />
        </label>
        <label className="block text-sm">{t("Operaciones gratis al mes (opcional)")}
          <Input inputMode="numeric" formatoNumerico="cupo" value={campos.operacionesGratisMes} onChange={(e) => cambiar('operacionesGratisMes')(e.target.value)} />
        </label>
        <label className="block text-sm">{t("Prioridad")}
          <Input inputMode="numeric" formatoNumerico="cupo" aria-describedby="prioridad-ayuda" value={campos.prioridad} onChange={(e) => cambiar('prioridad')(e.target.value)} />
          <span id="prioridad-ayuda" className="text-xs text-muted-foreground">{t("De 1 a 32.767. Se evalúa primero la de menor número.")}</span>
        </label>
        {regla ? (
          <p className="text-sm">{t("Código:")} {regla.codigo ?? t("Sin código")}<span className="block text-xs text-muted-foreground">{t("No cambia después del alta.")}</span></p>
        ) : (
          <label className="block text-sm">{t("Código (opcional)")}
            <Input maxLength={20} value={campos.codigo} onChange={(e) => cambiar('codigo')(e.target.value.toUpperCase())} />
          </label>
        )}
        <label className="block text-sm">{t("Desde")}
          <Input type="date" min={hoy} value={campos.vigenciaDesde} onChange={(e) => cambiar('vigenciaDesde')(e.target.value)} />
        </label>
        <label className="block text-sm">{t("Hasta (opcional)")}
          <Input type="date" min={hoy} value={campos.vigenciaHasta} onChange={(e) => cambiar('vigenciaHasta')(e.target.value)} />
        </label>
      </div>
      {problema && <Aviso tono="error">{known(problema)}</Aviso>}
      {guardar.isError && toApiError(guardar.error).code !== 'EXONERACION_CODIGO_DUPLICADO' && <ErrorApi error={guardar.error} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={guardar.isPending}>{guardar.isPending ? t("Guardando…") : t("Guardar regla")}</Button>
        <Button type="button" variant="outline" onClick={onCancelar}>{t("Cancelar")}</Button>
      </div>
    </form>
  )
}
