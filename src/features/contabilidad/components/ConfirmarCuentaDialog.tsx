import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { LoaderCircle } from 'lucide-react'

import { toApiError } from '@/shared/api'
import {
  Aviso,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui'
import { useCambiarEstadoCuenta, useEliminarCuenta } from '@/features/contabilidad/hooks/useMantenimientoCuentas'
import type { NodoCuenta } from '@/features/contabilidad/lib/arbol'
import { estaActiva } from '@/features/contabilidad/lib/cuenta-contable'
import { mensajeErrorPlanCuentas, type ResultadoCuenta } from '@/features/contabilidad/lib/mensajes'

export interface Confirmacion {
  tipo: 'estado' | 'eliminar'
  nodo: NodoCuenta
}

interface ConfirmarCuentaDialogProps {
  /** null = cerrado */
  confirmacion: Confirmacion | null
  onCerrar: () => void
  /** `eliminada` = la cuenta ya no está en el plan (para quitar la selección) */
  onHecho: (resultado: ResultadoCuenta, eliminada: boolean) => void
}

function textos({ tipo, nodo }: Confirmacion, t: ReturnType<typeof useTranslate>) {
  const codigo = nodo.cuenta.codigoCuenta
  if (tipo === 'eliminar') {
    return {
      titulo: t('Eliminar la cuenta {codigo}', { codigo }),
      descripcion:
        t('Se borra del plan de cuentas y no se puede deshacer. Es para una cuenta creada por error y nunca usada: sin saldo, subcuentas ni movimientos, y sin uso en la configuración contable. Si ya tiene historia, desactívala.'),
      boton: t('Eliminar'),
      accion: 'eliminar' as const,
    }
  }
  if (estaActiva(nodo.cuenta)) {
    return {
      titulo: t('Desactivar la cuenta {codigo}', { codigo }),
      descripcion:
        t('Deja de recibir movimientos, pero se conserva con su historial. Solo procede si su saldo es cero.'),
      boton: t('Desactivar'),
      accion: 'desactivar' as const,
    }
  }
  return {
    titulo: t('Activar la cuenta {codigo}', { codigo }),
    descripcion: t('Vuelve a estar disponible para recibir movimientos.'),
    boton: t('Activar'),
    accion: 'activar' as const,
  }
}

/** Desactivar/activar (PATCH …/estado) o eliminar (DELETE), propuestos */
export function ConfirmarCuentaDialog({ confirmacion, onCerrar, onHecho }: ConfirmarCuentaDialogProps) {
  const t = useTranslate()
  const language = useLanguage()
  const cambiarEstado = useCambiarEstadoCuenta()
  const eliminar = useEliminarCuenta()
  const mutacion = confirmacion?.tipo === 'eliminar' ? eliminar : cambiarEstado
  const contenido = confirmacion && textos(confirmacion, t)

  const cerrar = () => {
    cambiarEstado.reset()
    eliminar.reset()
    onCerrar()
  }

  const confirmar = () => {
    if (!confirmacion || !contenido) return
    const { cuenta } = confirmacion.nodo
    const opciones = {
      onSuccess: ({ pendiente }: { pendiente: boolean }) => {
        cambiarEstado.reset()
        eliminar.reset()
        onHecho({ pendiente, accion: contenido.accion, codigo: cuenta.codigoCuenta }, confirmacion.tipo === 'eliminar' && !pendiente)
      },
    }
    if (confirmacion.tipo === 'eliminar') eliminar.mutate(cuenta.idCuentaContable, opciones)
    else cambiarEstado.mutate({ id: cuenta.idCuentaContable, estado: estaActiva(cuenta) ? 'Inactivo' : 'Activo' }, opciones)
  }

  const destructiva = confirmacion?.tipo === 'eliminar' || (confirmacion !== null && estaActiva(confirmacion.nodo.cuenta))

  return (
    <Dialog open={confirmacion !== null} onOpenChange={(abierto) => !abierto && cerrar()}>
      <DialogContent className="gap-5 p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">{contenido?.titulo}</DialogTitle>
          <DialogDescription>{contenido?.descripcion}</DialogDescription>
        </DialogHeader>
        {confirmacion && <p className="text-sm text-heading">{confirmacion.nodo.cuenta.nombreCuenta}</p>}

        {mutacion.isError && <Aviso tono="error">{mensajeErrorPlanCuentas(toApiError(mutacion.error), 'mantenimiento', language)}</Aviso>}

        <DialogFooter className="-mx-6 -mb-6 px-6">
          <Button type="button" variant="outline" size="lg" onClick={cerrar} className="rounded-lg px-4">
            {t("Cancelar")}</Button>
          <Button
            type="button"
            size="lg"
            variant={destructiva ? 'destructive' : 'default'}
            disabled={mutacion.isPending}
            onClick={confirmar}
            className="rounded-lg px-4 font-semibold"
          >
            {mutacion.isPending && <LoaderCircle className="animate-spin" />}
            {contenido?.boton}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
