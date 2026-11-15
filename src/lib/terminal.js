/*
 * Puente del renderer con las sesiones PTY del proceso principal.
 *
 * El PTY vive en Electron, pero el componente que lo muestra puede
 * desmontarse (cambiar de sección, cerrar el panel flotante). Por eso aquí se
 * conserva la salida de cada sesión: al volver a montar, el componente escribe
 * el búfer y sigue desde donde iba.
 *
 * Claves de sesión:
 *   main  terminal del dock; persiste mientras la app esté abierta
 *   note  terminal del panel de una nota; se cierra con el panel
 */

const MAX_BUFFER = 200 * 1024

const sessions = new Map()
const starting = new Map()
let wired = false
let configPromise = null

function bridge() {
  return typeof window !== 'undefined' ? window.aether?.terminal : null
}

function ensure(key) {
  let session = sessions.get(key)
  if (!session) {
    session = {
      key,
      buffer: '',
      running: false,
      reused: false,
      cwd: null,
      shell: null,
      error: null,
      exit: null,
      listeners: new Set(),
      exitListeners: new Set(),
    }
    sessions.set(key, session)
  }
  return session
}

// Recorta el búfer por una línea completa para no partir una secuencia ANSI.
function trim(text) {
  if (text.length <= MAX_BUFFER) return text
  const tail = text.slice(text.length - MAX_BUFFER)
  const at = tail.indexOf('\n')
  return at >= 0 ? tail.slice(at + 1) : tail
}

function wire() {
  if (wired) return
  const api = bridge()
  if (!api) return
  wired = true

  api.onData(({ key, data } = {}) => {
    if (!key || typeof data !== 'string') return
    const session = ensure(key)
    session.buffer = trim(session.buffer + data)
    for (const listener of session.listeners) {
      try {
        listener(data)
      } catch (error) {
        console.error('terminal: listener de datos', error)
      }
    }
  })

  api.onExit(({ key, exitCode } = {}) => {
    if (!key) return
    const session = ensure(key)
    session.running = false
    session.exit = exitCode
    for (const listener of session.exitListeners) {
      try {
        listener(exitCode)
      } catch (error) {
        console.error('terminal: listener de salida', error)
      }
    }
  })
}

export function getSession(key = 'main') {
  wire()
  return ensure(key)
}

export function subscribeSession(key, listener) {
  wire()
  const session = ensure(key)
  session.listeners.add(listener)
  return () => session.listeners.delete(listener)
}

export function subscribeExit(key, listener) {
  wire()
  const session = ensure(key)
  session.exitListeners.add(listener)
  return () => session.exitListeners.delete(listener)
}

// Vacía lo mostrado sin tocar el proceso (equivale a `clear`).
export function clearBuffer(key = 'main') {
  const session = ensure(key)
  session.buffer = ''
  session.exit = null
}

export async function startSession(key = 'main', { cwd, cols, rows } = {}) {
  wire()
  const session = ensure(key)
  const api = bridge()
  if (!api) {
    session.error = 'La terminal solo funciona dentro de Electron.'
    session.running = false
    return session
  }

  // Varias llamadas seguidas (montaje + ResizeObserver) comparten el arranque.
  if (starting.has(key)) return starting.get(key)

  const task = api
    .start({ key, cwd, cols, rows })
    .then((result) => {
      if (!result?.ok) {
        session.running = false
        session.error = result?.message || 'No se pudo abrir la terminal.'
        return session
      }
      session.running = true
      session.error = null
      session.exit = null
      session.reused = !!result.reused
      session.cwd = result.cwd || null
      session.cwdRel = cwd ?? null
      session.shell = result.shell || null
      return session
    })
    .catch((error) => {
      session.running = false
      session.error = error?.message || 'No se pudo abrir la terminal.'
      return session
    })
    .finally(() => starting.delete(key))

  starting.set(key, task)
  return task
}

export function writeSession(key, data) {
  bridge()?.write(key, data)
}

export function resizeSession(key, cols, rows) {
  if (!cols || !rows) return
  bridge()?.resize(key, cols, rows)
}

// Cierra el PTY y olvida el búfer: la próxima apertura empieza limpia.
export async function stopSession(key = 'main') {
  const api = bridge()
  starting.delete(key)
  const session = sessions.get(key)
  if (!api) return forget(session)
  try {
    await api.stop(key)
  } catch (error) {
    console.error('terminal: no se pudo cerrar', error)
  }
  // Se limpia después de matar: la salida tardía del proceso viejo ya no cuenta.
  forget(session)
}

function forget(session) {
  if (!session) return
  session.buffer = ''
  session.running = false
  session.reused = false
  session.exit = null
  session.error = null
}

// Reinicia el proceso conservando la carpeta de trabajo elegida.
export async function restartSession(key = 'main', { cwd, cols, rows } = {}) {
  const previous = sessions.get(key)
  const dir = cwd ?? previous?.cwdRel ?? null
  await stopSession(key)
  return startSession(key, { cwd: dir, cols, rows })
}

export const terminalAvailable = () => !!bridge()

// Opciones heredadas del perfil de terminal (shell, fuente, cursor, colores).
// Se piden una vez por vista; el proceso principal vuelve a leer el archivo del
// perfil al abrir cada sesión, así que un cambio se nota al reiniciarla.
export function terminalConfig() {
  if (!configPromise) {
    const api = bridge()
    configPromise = api?.config ? api.config().catch(() => null) : Promise.resolve(null)
  }
  return configPromise
}

// Tras cambiar shell o apariencia en Configuración: la próxima vista pide los
// datos de nuevo. Las sesiones abiertas conservan el shell hasta reiniciarse.
export function invalidateTerminalConfig() {
  configPromise = null
}
