const { app, BrowserWindow, Menu, dialog, shell, protocol, ipcMain } = require('electron')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { Readable } = require('node:stream')
const vault = require('./vault.cjs')
const commandActions = require('./command-actions.cjs')
const { terminalSettings: buildTerminalSettings } = require('./terminal-config.cjs')

app.setName('aether')

const CONFIG_DIR = path.join(os.homedir(), '.config')
const CONFIG_FILE = path.join(CONFIG_DIR, 'aether.json')

function readJson(file) {
  try {
    const cfg = JSON.parse(fs.readFileSync(file, 'utf8'))
    return cfg && typeof cfg === 'object' && !Array.isArray(cfg) ? cfg : {}
  } catch {
    return null
  }
}

function readConfigFile() {
  return readJson(CONFIG_FILE) ?? {}
}

// Preferencias de la terminal guardadas en aether.json.
function terminalPrefs() {
  const cfg = readConfigFile()
  return {
    shell: cfg.terminal?.shell ?? cfg.shell ?? 'auto',
    profile: cfg.terminal?.profile ?? 'auto',
  }
}

// Configuración efectiva: shell, fuente, cursor y colores del perfil elegido.
function terminalSettings() {
  return buildTerminalSettings(terminalPrefs())
}

function sanitizeTerminalPrefs(input) {
  const shell =
    typeof input?.shell === 'string' && input.shell.trim() ? input.shell.trim() : 'auto'
  const profiles = ['auto', 'foot', 'kitty', 'alacritty', 'ghostty', 'aether']
  const profile = profiles.includes(input?.profile) ? input.profile : 'auto'
  return { shell, profile }
}

function writeTerminalPrefs(input) {
  const next = sanitizeTerminalPrefs(input)
  const current = readConfigFile().terminal || {}
  writeConfig({ terminal: { ...current, ...next } })
  return next
}

function sanitizeAppearance(input) {
  return {
    carouselAutoplay: input?.carouselAutoplay === true,
    transparency: input?.transparency !== false,
  }
}

function appearancePrefs() {
  return sanitizeAppearance(readConfigFile().appearance)
}

function writeAppearancePrefs(input) {
  const next = sanitizeAppearance(input)
  writeConfig({ appearance: next })
  return next
}

// Marcadores de lectura: nota, encabezado visible y desplazamiento en píxeles.
// Se guardan en `bookmarks` de aether.json, aparte de atajos y apariencia.
function sanitizeBookmarks(input) {
  if (!Array.isArray(input)) return []
  const clean = []
  for (const item of input.slice(0, 500)) {
    if (!item || typeof item !== 'object') continue
    const rel = typeof item.rel === 'string' ? item.rel.trim() : ''
    if (!rel || rel.length > 400 || rel.includes('\0')) continue
    const scroll = Number(item.scroll)
    const createdAt = Number(item.createdAt)
    clean.push({
      id:
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim().slice(0, 64)
          : `${Date.now()}-${clean.length}`,
      rel,
      title: typeof item.title === 'string' ? item.title.slice(0, 200) : '',
      heading: typeof item.heading === 'string' ? item.heading.slice(0, 200) : '',
      scroll: Number.isFinite(scroll) && scroll > 0 ? Math.round(scroll) : 0,
      createdAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
    })
  }
  return clean
}

function bookmarkPrefs() {
  return sanitizeBookmarks(readConfigFile().bookmarks)
}

function writeBookmarkPrefs(input) {
  return writeConfig({ bookmarks: sanitizeBookmarks(input) }).bookmarks
}

// Wayland (Hyprland): usa el backend nativo si el entorno lo ofrece, X11 si no.
// Chromium crea una implementación Vulkan para la interoperabilidad de WebGPU
// aunque el compositor use GL; en Wayland eso imprime un ERROR inofensivo en
// cada arranque (ui/ozone/platform/wayland/gpu/wayland_surface_factory.cc).
// Se evita pidiendo el adaptador GL para WebGPU: no toca el compositor ni el
// render de la interfaz, y silencia el aviso en cualquier gráfica. Con
// `"webgpu": "vulkan"` se recupera el comportamiento por defecto.
// `"ozone": "x11"` (o AETHER_OZONE=x11) fuerza XWayland, donde ese aviso no existe.
const config = readConfigFile()
const ozone = String(process.env.AETHER_OZONE || config.ozone || 'auto').toLowerCase()
const nativeWayland = ozone === 'wayland' || (ozone !== 'x11' && !!process.env.WAYLAND_DISPLAY)
if (ozone === 'x11' || ozone === 'wayland') {
  app.commandLine.appendSwitch('ozone-platform', ozone)
} else {
  app.commandLine.appendSwitch('ozone-platform-hint', 'auto')
}
const webgpu = String(process.env.AETHER_WEBGPU || config.webgpu || 'gl').toLowerCase()
if (nativeWayland && webgpu !== 'vulkan') {
  app.commandLine.appendSwitch('use-webgpu-adapter', 'opengles')
}
if (config.vulkan === false) app.commandLine.appendSwitch('disable-features', 'Vulkan')

// Chromium elige el llavero por escritorio; en Hyprland no lo reconoce y
// `safeStorage` cae en `basic` (texto plano). Si hay libsecret se fuerza,
// y se puede cambiar con `"passwordStore"` en aether.json o AETHER_PASSWORD_STORE.
if (process.platform === 'linux') {
  const store = process.env.AETHER_PASSWORD_STORE || config.passwordStore || 'gnome-libsecret'
  app.commandLine.appendSwitch('password-store', store)
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'vault',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: true },
  },
])

const isDev = !!process.env.AETHER_DEV
const MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.pdf': 'application/pdf',
  '.md': 'text/markdown; charset=utf-8',
}

if (!app.requestSingleInstanceLock()) app.quit()

let win

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 860,
    minHeight: 540,
    title: 'Aether',
    frame: false,
    transparent: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  win.once('ready-to-show', () => win.show())

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })

  win.webContents.on('will-navigate', (event, url) => {
    const current = win.webContents.getURL()
    if (url.split('#')[0] !== current.split('#')[0]) {
      event.preventDefault()
      if (/^https?:/i.test(url)) shell.openExternal(url)
    }
  })

  if (isDev) {
    win.loadURL('http://localhost:5173')
    win.webContents.on('before-input-event', (_e, input) => {
      if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools()
    })
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }
}

/* ------------------------------------------------------------------ */
/* Protocolo vault://                                                  */
/* ------------------------------------------------------------------ */

function serveVault(request) {
  try {
    const url = new URL(request.url)
    const rel = decodeURIComponent(url.pathname.replace(/^\//, ''))
    const absolute = vault.abs(rel)
    const stat = fs.statSync(absolute)
    const type = MIME[path.extname(absolute).toLowerCase()] || 'application/octet-stream'
    const range = /^bytes=(\d*)-(\d*)$/i.exec(request.headers.get('range') || '')
    let start = 0
    let end = Math.max(0, stat.size - 1)
    let status = 200
    if (range) {
      if (!range[1] && range[2]) {
        const suffix = Math.max(0, Number(range[2]))
        start = Math.max(0, stat.size - suffix)
      } else {
        start = range[1] ? Number(range[1]) : 0
        end = range[2] ? Math.min(Number(range[2]), end) : end
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end) {
        return new Response(null, {
          status: 416,
          headers: { 'content-range': `bytes */${stat.size}` },
        })
      }
      status = 206
    }
    const body =
      request.method === 'HEAD'
        ? null
        : Readable.toWeb(fs.createReadStream(absolute, { start, end }))
    return new Response(body, {
      status,
      headers: {
        'content-type': type,
        'content-length': String(end - start + 1),
        'accept-ranges': 'bytes',
        ...(status === 206 ? { 'content-range': `bytes ${start}-${end}/${stat.size}` } : {}),
        'cache-control': 'no-cache',
      },
    })
  } catch (error) {
    return new Response(`No encontrado: ${error.message}`, { status: 404 })
  }
}

/* ------------------------------------------------------------------ */
/* Terminal (PTY)                                                      */
/* ------------------------------------------------------------------ */

// node-pty es un módulo nativo. Si no carga, la app arranca igual y el
// terminal queda deshabilitado en la interfaz.
let pty = null
try {
  pty = require('node-pty')
} catch (error) {
  console.error('Terminal deshabilitada: node-pty no cargó:', error.message)
}

// Una sesión por clave: `main` para el dock (persiste) y `note` para el panel
// de una nota (se cierra con el panel).
const terminals = new Map()

const clamp = (value, min, max, fallback) => {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, Math.round(n)))
}

// Carpeta de trabajo: la que pide la interfaz (relativa al vault) o la raíz.
function terminalCwd(rel) {
  try {
    const dir = rel ? vault.abs(rel) : vault.ROOT
    if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) return dir
  } catch {
    /* ruta fuera del vault o inexistente: cae a la raíz */
  }
  return vault.ROOT || os.homedir()
}

// Arranca una sesión o reutiliza la que siga viva.
function startTerminal(key, opts = {}, sender) {
  if (!pty) {
    return { ok: false, reason: 'no-pty', message: 'node-pty no está disponible en esta instalación.' }
  }
  const live = terminals.get(key)
  if (live) {
    return {
      ok: true,
      key,
      pid: live.proc.pid,
      cwd: live.cwd,
      shell: live.shell,
      reused: true,
    }
  }

  const settings = terminalSettings()
  const shell = settings.shell
  const cwd = terminalCwd(opts.cwd)
  const cols = clamp(opts.cols, 20, 400, 100)
  const rows = clamp(opts.rows, 5, 200, 30)

  let proc
  try {
    proc = pty.spawn(shell.command, shell.args, {
      name: 'xterm-256color',
      cols,
      rows,
      cwd,
      env: {
        ...process.env,
        SHELL: shell.command,
        TERM: 'xterm-256color',
        COLORTERM: 'truecolor',
        AETHER: '1',
      },
    })
  } catch (error) {
    console.error('No se pudo abrir la terminal:', error.message)
    return { ok: false, reason: 'spawn', message: error.message }
  }

  const session = { proc, cwd, sender, shell: shell.name }
  terminals.set(key, session)

  // Solo la sesión vigente habla con la interfaz: la salida tardía de un
  // proceso ya reemplazado (restart, cierre del panel) se descarta.
  proc.onData((data) => {
    if (terminals.get(key) !== session) return
    if (win && !win.isDestroyed()) win.webContents.send('terminal:data', { key, data })
  })

  proc.onExit(({ exitCode, signal }) => {
    if (terminals.get(key) !== session) return
    terminals.delete(key)
    if (win && !win.isDestroyed()) {
      win.webContents.send('terminal:exit', { key, exitCode, signal })
    }
  })

  return { ok: true, key, pid: proc.pid, cwd, shell: shell.name, reused: false }
}

function stopTerminal(key) {
  const session = terminals.get(key)
  if (!session) return { ok: true, stopped: false }
  terminals.delete(key)
  try {
    session.proc.kill()
  } catch (error) {
    console.error('No se pudo cerrar la terminal:', error.message)
  }
  return { ok: true, stopped: true }
}

function stopAllTerminals() {
  for (const key of [...terminals.keys()]) stopTerminal(key)
}

/* ------------------------------------------------------------------ */
/* IPC                                                                 */
/* ------------------------------------------------------------------ */

function sanitizeShortcuts(input) {
  const clean = {}
  if (!input || typeof input !== 'object') return clean
  for (const [id, combo] of Object.entries(input)) {
    if (typeof id !== 'string' || !/^[a-zA-Z]{2,24}$/.test(id)) continue
    if (typeof combo !== 'string') continue
    const value = combo.trim()
    if (!value || value.length > 32) continue
    clean[id] = value
  }
  return clean
}

// Escribe solo la clave `shortcuts`; el resto de aether.json (vault, plantuml,
// ozone, vulkan, webgpu) se conserva. Archivo temporal y rename para no
// dejar el JSON a medias si algo falla.
function writeConfig(patch) {
  const cfg = { ...readConfigFile(), ...patch }
  fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true })
  const tmp = `${CONFIG_FILE}.tmp`
  fs.writeFileSync(tmp, `${JSON.stringify(cfg, null, 2)}\n`, 'utf8')
  fs.renameSync(tmp, CONFIG_FILE)
  return cfg
}

function writeShortcuts(input) {
  return writeConfig({ shortcuts: sanitizeShortcuts(input) }).shortcuts
}

function registerIpc() {
  ipcMain.handle('vault:root', () => vault.rootInfo())
  ipcMain.handle('vault:overview', (_e, sections) => vault.overview(sections || []))
  ipcMain.handle('vault:list', (_e, rel, deep) => vault.list(rel, deep))
  ipcMain.handle('vault:note', (_e, rel) => vault.note(rel))
  ipcMain.handle('vault:search-text', (_e, q) => vault.textSearch(q))
  ipcMain.handle('vault:replace-preview', (_e, q, replacement) =>
    vault.replacePreview(q, replacement),
  )
  ipcMain.handle('vault:replace-text', async (_e, q, replacement, selected) => {
    const result = await vault.replaceText(q, replacement, selected)
    if (win && !win.isDestroyed()) win.webContents.send('vault:changed', '*')
    return result
  })
  ipcMain.handle('vault:paths', (_e, q) => vault.paths(q))
  ipcMain.handle('vault:note-paths', (_e, q) => vault.notePaths(q))
  ipcMain.handle('vault:tasks', () => vault.tasks())
  ipcMain.handle('vault:add-task', (_e, task) => vault.addTask(task))
  ipcMain.handle('vault:toggle-task', (_e, line, done, expect) => vault.toggleTask(line, done, expect))
  ipcMain.handle('vault:update-task', (_e, line, patch) => vault.updateTask(line, patch))
  ipcMain.handle('vault:inbox', () => vault.inboxNotes())
  ipcMain.handle('vault:covers', () => vault.coverMap())
  ipcMain.handle('vault:assets', () => vault.assetMap())
  ipcMain.handle('vault:save', (_e, rel, content) => vault.saveNote(rel, content))
  ipcMain.handle('vault:plantuml', (_e, source) => vault.plantuml(source))
  ipcMain.handle('vault:reveal', (_e, rel) => {
    shell.showItemInFolder(vault.abs(rel))
    return { ok: true }
  })
  // Abre imágenes o PDF con la aplicación del sistema.
  ipcMain.handle('vault:open-file', async (_e, rel) => {
    const error = await shell.openPath(vault.abs(rel))
    if (error) throw new Error(error)
    return { ok: true }
  })
  ipcMain.handle('vault:refresh', async () => {
    await sweepTasks()
    vault.invalidate()
    return { ok: true }
  })
  ipcMain.handle('terminal:config', () => terminalSettings())
  ipcMain.handle('terminal:start', (event, opts) =>
    startTerminal(String(opts?.key || 'main'), opts || {}, event.sender.id),
  )
  ipcMain.on('terminal:write', (_e, key, data) => {
    terminals.get(String(key))?.proc.write(String(data))
  })
  ipcMain.on('terminal:resize', (_e, key, cols, rows) => {
    const session = terminals.get(String(key))
    if (!session) return
    try {
      session.proc.resize(clamp(cols, 20, 400, 100), clamp(rows, 5, 200, 30))
    } catch (error) {
      console.error('No se pudo redimensionar la terminal:', error.message)
    }
  })
  ipcMain.handle('terminal:stop', (_e, key) => stopTerminal(String(key)))
  ipcMain.handle('commands:export-pdf', (_e, rel, options) =>
    commandActions.exportPdf(rel, options || {}),
  )
  ipcMain.handle('commands:list-folders', (_e, query) =>
    commandActions.listFolders(query),
  )
  ipcMain.handle('commands:list-deletable', (_e, query) =>
    commandActions.listDeletable(query),
  )
  ipcMain.handle('commands:create-note', async (_e, folder, name) => {
    const result = await commandActions.createNote(folder, name)
    if (win && !win.isDestroyed()) win.webContents.send('vault:changed', result.rel)
    return result
  })
  ipcMain.handle('commands:trash-file', async (_e, rel) => {
    const result = await commandActions.trashFile(rel)
    if (win && !win.isDestroyed()) win.webContents.send('vault:changed', result.rel)
    return result
  })
  ipcMain.handle('settings:get', () => {
    const config = terminalSettings()
    return {
      shortcuts: readConfigFile().shortcuts || {},
      terminal: terminalPrefs(),
      appearance: appearancePrefs(),
      bookmarks: bookmarkPrefs(),
      profiles: config.profiles,
      terminalActive: {
        profile: config.profile,
        shell: config.shell,
        font: config.font,
      },
    }
  })
  ipcMain.handle('settings:set-shortcuts', (_e, shortcuts) => ({
    ok: true,
    shortcuts: writeShortcuts(shortcuts),
  }))
  ipcMain.handle('settings:set-terminal', (_e, prefs) => ({
    ok: true,
    terminal: writeTerminalPrefs(prefs),
  }))
  ipcMain.handle('settings:set-appearance', (_e, prefs) => ({
    ok: true,
    appearance: writeAppearancePrefs(prefs),
  }))
  ipcMain.handle('settings:set-bookmarks', (_e, bookmarks) => ({
    ok: true,
    bookmarks: writeBookmarkPrefs(bookmarks),
  }))
  ipcMain.handle('vault:choose', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: 'Elige la carpeta del vault de Obsidian',
      buttonLabel: 'Usar esta carpeta',
      defaultPath: path.dirname(vault.ROOT),
      properties: ['openDirectory'],
    })
    const chosen = filePaths?.[0] && path.resolve(filePaths[0])
    if (canceled || !chosen) return { ok: false, canceled: true }
    if (!fs.existsSync(path.join(chosen, '.obsidian'))) {
      return {
        ok: false,
        reason: 'not-vault',
        root: chosen,
        message: 'Esa carpeta no tiene `.obsidian`; elige la raíz del vault.',
      }
    }
    writeConfig({ vault: chosen })
    setTimeout(() => {
      app.relaunch()
      app.exit(0)
    }, 250)
    return { ok: true, root: chosen, name: path.basename(chosen) }
  })
}

// Purga las tareas hechas hace más de 24 h y avisa a la ventana si cambió la nota.
async function sweepTasks() {
  try {
    const result = await vault.sweepTasks()
    if (result.removed > 0 && win && !win.isDestroyed()) {
      win.webContents.send('vault:changed', 'Tareas.md')
    }
    return result
  } catch (error) {
    console.error('Limpieza de tareas:', error.message)
    return { removed: 0, changed: false, retry: false }
  }
}

let watchTimer
const pendingVaultChanges = new Set()
function watchVault() {
  try {
    fs.watch(vault.ROOT, { recursive: true }, (_event, filename) => {
      if (!filename) return
      if (String(filename).startsWith('.obsidian') || String(filename).includes('.aether-')) return
      pendingVaultChanges.add(String(filename))
      clearTimeout(watchTimer)
      watchTimer = setTimeout(async () => {
        const changes = [...pendingVaultChanges]
        pendingVaultChanges.clear()
        try {
          for (const changed of changes) await vault.update(changed)
        } catch (error) {
          console.error('Actualización incremental del vault:', error.message)
          vault.invalidate()
        }
        if (win && !win.isDestroyed()) {
          win.webContents.send('vault:changed', changes.at(-1) || '')
        }
        if (changes.some((name) => name === 'Tareas.md' || name.endsWith('/Tareas.md'))) {
          sweepTasks()
        }
      }, 280)
    })
  } catch (error) {
    console.error('No se pudo vigilar el vault:', error.message)
  }
}

app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore()
    win.focus()
  }
})

app.whenReady().then(() => {
  Menu.setApplicationMenu(null)
  protocol.handle('vault', serveVault)
  registerIpc()
  createWindow()
  watchVault()
  sweepTasks()
  setInterval(sweepTasks, 15 * 60 * 1000)
})

app.on('window-all-closed', () => app.quit())
app.on('before-quit', stopAllTerminals)
