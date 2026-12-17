// Posición de lectura de la nota o PDF abierto. `Note.jsx` y `Pdf.jsx`
// registran una función que lee el estado actual; la paleta la consulta sin
// necesitar props ni estado compartido.

let provider = null

export function registerReadingPosition(read) {
  provider = typeof read === 'function' ? read : null
  return () => {
    if (provider === read) provider = null
  }
}

export async function readReadingPosition() {
  if (!provider) return null
  try {
    return await provider()
  } catch {
    return null
  }
}
