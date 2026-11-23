// Posición de lectura de la nota abierta. `Note.jsx` registra una función que
// lee el DOM en el momento de crear el marcador; la paleta la consulta sin
// necesitar props ni estado compartido.

let provider = null

export function registerReadingPosition(read) {
  provider = typeof read === 'function' ? read : null
  return () => {
    if (provider === read) provider = null
  }
}

export function readReadingPosition() {
  if (!provider) return null
  try {
    return provider()
  } catch {
    return null
  }
}
