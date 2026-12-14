/** Atributos de accesibilidad de un control con error (el mensaje lo pinta `Campo`) */
export const aria = (id: string, error?: string) => ({ id, 'aria-invalid': !!error, 'aria-describedby': error ? `${id}-error` : undefined })

/** Primer mensaje por campo de un resultado de Zod (`issues`), con la ruta unida por puntos */
export function erroresPorCampo(issues: readonly { path: readonly PropertyKey[]; message: string }[]): Record<string, string> {
  const errores: Record<string, string> = {}
  for (const issue of issues) {
    const campo = issue.path.map(String).join('.')
    if (!(campo in errores)) errores[campo] = issue.message
  }
  return errores
}
