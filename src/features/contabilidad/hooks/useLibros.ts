import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { ApiError } from '@/shared/api'
import { getMayorCuenta } from '@/features/contabilidad/api/libros.api'

/** Un 4xx (rango inválido, sin permiso, cuenta inexistente) no se arregla reintentando */
const reintentar = (fallos: number, error: Error) =>
  fallos < 1 && !(error instanceof ApiError && error.status !== null && error.status < 500)

/** E4-02 · `consulta` null = todavía no se pidió: no se llama a la API */
export const useMayorCuenta = (consulta: { idCuentaContable: number; params: Record<string, string> } | null) =>
  useQuery({
    queryKey: ['contabilidad', 'libros', 'mayor', consulta],
    queryFn: () => getMayorCuenta(consulta!.idCuentaContable, consulta!.params),
    enabled: consulta !== null,
    retry: reintentar,
    placeholderData: keepPreviousData,
  })
