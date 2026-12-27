import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useMemo, useState } from 'react'
import { FolderPlus } from 'lucide-react'

import {
  Aviso,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui'
import type { CuentaContable } from '@/features/contabilidad/api/contabilidad.contract'
import type { CambioAsignacion } from '@/features/contabilidad/api/cuentas-producto.contract'
import { CampoCuenta, inputCuentaClassName } from '@/features/contabilidad/components/CampoCuenta'
import { NuevaSubcuentaDialog } from '@/features/contabilidad/components/NuevaSubcuentaDialog'
import { presentarResultadoCuenta, type ResultadoCuenta } from '@/features/contabilidad/lib/mensajes'
import type { ArbolCuentas } from '@/features/contabilidad/lib/arbol'
import { cuentasCandidatas, descripcionClase, etiquetaAlcance, manana, type Asignando, type ResumenAsignacion } from '@/features/contabilidad/lib/cuentas-producto'

interface Props {
  asignando: Asignando | null
  plan: readonly CuentaContable[]
  arbol: ArbolCuentas
  puedeCrearCuenta: boolean
  onAgregar: (cambio: CambioAsignacion, resumen: ResumenAsignacion) => void
  onCerrar: () => void
}

const selectClassName = 'w-full rounded-xl border-border bg-field px-3 text-base data-[size=default]:h-11'

/** E3-05 · Elegir la cuenta de un rol (o crearla bajo su cuenta base) y su alcance y vigencia */
export function AsignarCuentaDialog({ asignando, plan, arbol, puedeCrearCuenta, onAgregar, onCerrar }: Props) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  return (
    <Dialog open={asignando !== null} onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent className="gap-5 p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">{t("Asignar cuenta contable")}</DialogTitle>
          <DialogDescription>
            {asignando && t('{rol} · bajo {codigo} {nombre}', { rol: descripcionClase(asignando.clase, traducir), codigo: asignando.clase.cuentaBase, nombre: asignando.clase.nombreCuentaBase ?? '' })}
          </DialogDescription>
        </DialogHeader>
        {asignando && (
          <Formulario
            key={`${asignando.clase.idClase}-${asignando.inicial}`}
            asignando={asignando}
            plan={plan}
            arbol={arbol}
            puedeCrearCuenta={puedeCrearCuenta}
            onAgregar={onAgregar}
            onCerrar={onCerrar}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function Formulario({ asignando, plan, arbol, puedeCrearCuenta, onAgregar, onCerrar }: Omit<Props, 'asignando'> & { asignando: Asignando }) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const language = useLanguage()
  const { clase, opciones } = asignando
  const candidatas = useMemo(() => cuentasCandidatas(plan, clase.cuentaBase), [plan, clase.cuentaBase])
  const base = useMemo(() => plan.find((c) => c.codigoCuenta === clase.cuentaBase), [plan, clase.cuentaBase])
  const nodoBase = base ? arbol.porId.get(base.idCuentaContable) : undefined

  const [alcance, setAlcance] = useState(asignando.inicial)
  const [cuenta, setCuenta] = useState('')
  const [desde, setDesde] = useState(manana())
  const [creando, setCreando] = useState(false)
  const [aviso, setAviso] = useState<ResultadoCuenta | null>(null)
  const [error, setError] = useState<'alcance' | 'desde' | 'cuenta' | null>(null)

  const opcion = opciones.find((o) => o.clave === alcance)
  const esExcepcion = opcion?.alcance.nivel !== 'TIPO' && clase.nivel === 'TIPO'

  const agregar = (quitar: boolean) => {
    if (!opcion) return setError('alcance')
    if (!desde) return setError('desde')
    const elegida = candidatas.find((c) => String(c.idCuentaContable) === cuenta)
    if (!quitar && !elegida) return setError('cuenta')
    onAgregar(
      {
        idClase: clase.idClase,
        idProducto: opcion.alcance.nivel === 'PRODUCTO' ? opcion.alcance.id : null,
        idSubProducto: opcion.alcance.nivel === 'SUBPRODUCTO' ? opcion.alcance.id : null,
        idCuentaContable: quitar ? null : Number(cuenta),
        vigenciaDesde: desde,
      },
      { clase, opcion, cuenta: quitar ? null : elegida!, desde },
    )
  }

  return (
    <div className="flex flex-col gap-5">
      {aviso && <Aviso>{presentarResultadoCuenta(aviso, language)} {t("Cuando exista, elígela en la lista.")}</Aviso>}
      {error && <Aviso tono="error">{error === 'alcance' ? t('Elige a qué se aplica la cuenta.') : error === 'desde' ? t('Indica desde cuándo rige.') : t('Elige una cuenta habilitada.')}</Aviso>}

      <CampoCuenta id="asignar-alcance" label={t("Se aplica a")}>
        <Select value={alcance} onValueChange={setAlcance}>
          <SelectTrigger id="asignar-alcance" className={selectClassName}>
            <SelectValue placeholder={t("Elige el alcance")} />
          </SelectTrigger>
          <SelectContent>
            {opciones.map((o) => (
              <SelectItem key={o.clave} value={o.clave}>
                {etiquetaAlcance(o, t, traducir)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CampoCuenta>

      <CampoCuenta
        id="asignar-cuenta"
        label={t("Cuenta")}
        ayuda={candidatas.length === 0 ? t('No hay cuentas del último nivel bajo {codigo}: créala.', { codigo: clase.cuentaBase }) : undefined}
      >
        <Select value={cuenta} onValueChange={setCuenta}>
          <SelectTrigger id="asignar-cuenta" className={selectClassName}>
            <SelectValue placeholder={t("Elige la cuenta")} />
          </SelectTrigger>
          <SelectContent>
            {candidatas.map((c) => (
              <SelectItem key={c.idCuentaContable} value={String(c.idCuentaContable)}>
                {c.codigoCuenta} · {c.nombreCuenta}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CampoCuenta>

      {puedeCrearCuenta && nodoBase && (
        <Button type="button" variant="outline" className="w-fit" onClick={() => setCreando(true)}>
          <FolderPlus aria-hidden />{t("Crear cuenta bajo")} {clase.cuentaBase}
        </Button>
      )}

      <CampoCuenta id="asignar-desde" label={t("Rige desde")}>
        <Input id="asignar-desde" type="date" min={manana()} value={desde} onChange={(e) => setDesde(e.target.value)} className={inputCuentaClassName} />
      </CampoCuenta>

      <DialogFooter className="gap-2">
        <Button type="button" variant="outline" onClick={onCerrar}>
          {t("Cancelar")}</Button>
        {esExcepcion && (
          <Button type="button" variant="outline" onClick={() => agregar(true)}>{t("Quitar excepción")}
          </Button>
        )}
        <Button type="button" onClick={() => agregar(false)}>{t("Agregar a la solicitud")}
        </Button>
      </DialogFooter>

      {creando && nodoBase && (
        <NuevaSubcuentaDialog
          padre={nodoBase}
          onCerrar={() => setCreando(false)}
          onHecho={(mensaje) => {
            setCreando(false)
            setAviso(mensaje)
          }}
        />
      )}
    </div>
  )
}
