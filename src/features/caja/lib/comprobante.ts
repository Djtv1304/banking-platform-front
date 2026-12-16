/** Tiempo para que el visor del navegador lea el PDF antes de liberar la URL temporal */
const VIDA_URL_MS = 60_000

/**
 * Muestra el PDF en la pestaña que se abrió al hacer clic (abrirla antes de esperar la respuesta
 * evita el bloqueo de ventanas emergentes). Si el navegador no la dejó abrir, descarga el archivo.
 * No se incrusta en la página: la CSP del front (object-src 'none') no lo permite.
 */
export function mostrarPdf(pdf: Blob, pestana: Window | null, nombre: string) {
  const url = URL.createObjectURL(pdf)
  if (pestana && !pestana.closed) {
    pestana.opener = null
    // Ajustar solo la vista. El visor conserva el tamaño de página y la escala de impresión del PDF.
    pestana.location.href = url + '#zoom=page-width'
  } else {
    const enlace = document.createElement('a')
    enlace.href = url
    enlace.download = nombre
    enlace.click()
  }
  setTimeout(() => URL.revokeObjectURL(url), VIDA_URL_MS)
}
