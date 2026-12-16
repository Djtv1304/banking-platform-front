/** Guarda un archivo en el equipo con el nombre indicado */
export function descargarArchivo(nombreArchivo: string, archivo: Blob): void {
  const url = URL.createObjectURL(archivo)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombreArchivo
  enlace.rel = 'noopener'
  document.body.append(enlace)
  enlace.click()
  enlace.remove()
  // Se revoca después: hacerlo en el mismo turno del click puede cortar la descarga en algunos navegadores
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
