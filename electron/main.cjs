const { app, BrowserWindow, Menu, dialog, shell, protocol, ipcMain } = require('electron')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { Readable } = require('node:stream')
const vault = require('./vault.cjs')
const commandActions = require('./command-actions.cjs')
const { terminalSettings: buildTerminalSettings } = require('./terminal-config.cjs')
const { createGitWorkspace } = require('./git-workspace.cjs')
const { createGitHubWorkspace } = require('./github-workspace.cjs')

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
    pdfDark: input?.pdfDark === true,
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

// Marcadores de lectura: nota o PDF, encabezado o página y desplazamiento en
// píxeles. Se guardan en `bookmarks` de aether.json, aparte de atajos y
// apariencia.
function sanitizeBookmarks(input) {
  if (!Array.isArray(input)) return []
  const clean = []
  for (const item of input.slice(0, 500)) {
    if (!item || typeof item !== 'object') continue
    const rel = typeof item.rel === 'string' ? item.rel.trim() : ''
    if (!rel || rel.length > 400 || rel.includes('\0')) continue
    const scroll = Number(item.scroll)
    const createdAt = Number(item.createdAt)
    const page = Number(item.page)
    const entry = {
      id:
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim().slice(0, 64)
          : `${Date.now()}-${clean.length}`,
      rel,
      title: typeof item.title === 'string' ? item.title.slice(0, 200) : '',
      heading: typeof item.heading === 'string' ? item.heading.slice(0, 200) : '',
      scroll: Number.isFinite(scroll) && scroll > 0 ? Math.round(scroll) : 0,
      createdAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
    }
    if (Number.isInteger(page) && page > 0) entry.page = page
    clean.push(entry)
  }
  return clean
}

function bookmarkPrefs() {
  return sanitizeBookmarks(readConfigFile().bookmarks)
}

function writeBookmarkPrefs(input) {
  return writeConfig({ bookmarks: sanitizeBookmarks(input) }).bookmarks
}

// Manuales de la sección Manuales. Son texto propio de Aether, no notas del
// vault: se guardan en `manuals` de aether.json. `null` significa que la clave
// no existe y el renderer siembra los manuales por defecto.
function sanitizeManuals(input) {
  if (!Array.isArray(input)) return []
  const clean = []
  for (const item of input.slice(0, 200)) {
    if (!item || typeof item !== 'object') continue
    const title = typeof item.title === 'string' ? item.title.trim().slice(0, 120) : ''
    if (!title) continue
    const body = typeof item.body === 'string' ? item.body.slice(0, 20000) : ''
    const createdAt = Number(item.createdAt)
    const updatedAt = Number(item.updatedAt)
    const created = Number.isFinite(createdAt) ? createdAt : Date.now()
    clean.push({
      id:
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim().slice(0, 64)
          : `manual-${Date.now()}-${clean.length}`,
      title,
      body,
      createdAt: created,
      updatedAt: Number.isFinite(updatedAt) ? updatedAt : created,
    })
  }
  return clean
}

function manualPrefs() {
  const value = readConfigFile().manuals
  return Array.isArray(value) ? sanitizeManuals(value) : null
}

function writeManualPrefs(input) {
  return writeConfig({ manuals: sanitizeManuals(input), manualsVersion: 3 }).manuals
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
    const dir =
      rel && path.isAbsolute(rel) && gitWorkspace?.isRegisteredPath(rel)
        ? rel
        : rel
          ? vault.abs(rel)
          : vault.ROOT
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

// Escribe solo las claves del parche; el resto de aether.json (vault, plantuml,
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

const gitWorkspace = createGitWorkspace({
  readConfig: readConfigFile,
  writeConfig,
  validateNote: (rel) => {
    if (!/\.md$/i.test(rel)) throw new Error('Solo se pueden vincular notas Markdown.')
    const file = vault.abs(rel)
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      throw new Error('La nota vinculada no existe en el vault.')
    }
    return file
  },
  validateFolder: (rel) => {
    const folder = vault.abs(rel)
    const stat = fs.lstatSync(folder)
    if (!stat.isDirectory() || stat.isSymbolicLink()) {
      throw new Error('La carpeta vinculada no es válida.')
    }
    return folder
  },
})

const githubWorkspace = createGitHubWorkspace({
  readConfig: readConfigFile,
  writeConfig,
  openExternal: (url) => shell.openExternal(url),
  validateNote: (rel) => {
    if (!/\.md$/i.test(rel)) throw new Error('Solo se pueden vincular notas Markdown.')
    const file = vault.abs(rel)
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      throw new Error('La nota vinculada no existe en el vault.')
    }
    return file
  },
  validateFolder: (rel) => {
    const folder = vault.abs(rel)
    const stat = fs.lstatSync(folder)
    if (!stat.isDirectory() || stat.isSymbolicLink()) {
      throw new Error('La carpeta vinculada no es válida.')
    }
    return folder
  },
})

async function setProjectLinks(idInput, addInput, removeInput) {
  const id = String(idInput || '')
  const add = Array.isArray(addInput)
    ? [...new Set(addInput.map((item) => String(item).slice(0, 2000)))].slice(0, 200)
    : []
  const remove = Array.isArray(removeInput)
    ? [...new Set(removeInput.map((item) => String(item).slice(0, 2000)))].slice(0, 200)
    : []
  const [localCatalog, remoteCatalog] = await Promise.all([
    gitWorkspace.catalog(),
    githubWorkspace.catalog(false),
  ])

  if (id.startsWith('github:')) {
    const requested = id.slice('github:'.length).toLowerCase()
    const remote = remoteCatalog.repositories.find(
      (repo) => repo.fullName.toLowerCase() === requested,
    )
    if (!remote) throw new Error('El repositorio de GitHub no está en el catálogo.')
    const result = githubWorkspace.setLinks(remote.fullName, add, remove)
    const local = localCatalog.repositories.find(
      (repo) => repo.githubFullName?.toLowerCase() === requested,
    )
    if (local && (add.length || remove.length)) {
      gitWorkspace.setLinks(local.id, [], [...new Set([...add, ...remove])])
    }
    return { ...result, source: 'github', id: remote.id }
  }

  const local = localCatalog.repositories.find((repo) => repo.id === id)
  if (!local) throw new Error('El repositorio local no está registrado.')
  const remote = local.githubFullName
    ? remoteCatalog.repositories.find(
        (repo) => repo.fullName.toLowerCase() === local.githubFullName.toLowerCase(),
      )
    : null
  if (remote) {
    const result = githubWorkspace.setLinks(remote.fullName, add, remove)
    if (add.length || remove.length) {
      gitWorkspace.setLinks(local.id, [], [...new Set([...add, ...remove])])
    }
    return { ...result, source: 'github', id: remote.id, localId: local.id }
  }
  return { ...gitWorkspace.setLinks(local.id, add, remove), source: 'local', id: local.id }
}

async function setProjectFolders(idInput, addInput, removeInput) {
  const id = String(idInput || '')
  const add = Array.isArray(addInput)
    ? [...new Set(addInput.map((item) => String(item).slice(0, 2000)))].slice(0, 200)
    : []
  const remove = Array.isArray(removeInput)
    ? [...new Set(removeInput.map((item) => String(item).slice(0, 2000)))].slice(0, 200)
    : []
  const [localCatalog, remoteCatalog] = await Promise.all([
    gitWorkspace.catalog(),
    githubWorkspace.catalog(false),
  ])

  if (id.startsWith('github:')) {
    const requested = id.slice('github:'.length).toLowerCase()
    const remote = remoteCatalog.repositories.find(
      (repo) => repo.fullName.toLowerCase() === requested,
    )
    if (!remote) throw new Error('El repositorio de GitHub no está en el catálogo.')
    const result = githubWorkspace.setFolders(remote.fullName, add, remove)
    const local = localCatalog.repositories.find(
      (repo) => repo.githubFullName?.toLowerCase() === requested,
    )
    if (local && (add.length || remove.length)) {
      gitWorkspace.setFolders(local.id, [], [...new Set([...add, ...remove])])
    }
    return { ...result, source: 'github', id: remote.id }
  }

  const local = localCatalog.repositories.find((repo) => repo.id === id)
  if (!local) throw new Error('El repositorio local no está registrado.')
  const remote = local.githubFullName
    ? remoteCatalog.repositories.find(
        (repo) => repo.fullName.toLowerCase() === local.githubFullName.toLowerCase(),
      )
    : null
  if (remote) {
    const result = githubWorkspace.setFolders(remote.fullName, add, remove)
    if (add.length || remove.length) {
      gitWorkspace.setFolders(local.id, [], [...new Set([...add, ...remove])])
    }
    return { ...result, source: 'github', id: remote.id, localId: local.id }
  }
  return { ...gitWorkspace.setFolders(local.id, add, remove), source: 'local', id: local.id }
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
  ipcMain.handle('vault:remove-task-materia', (_e, materia) => vault.removeTaskMateria(materia))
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
  ipcMain.handle('git:catalog', () => gitWorkspace.catalog())
  ipcMain.handle('git:choose-root', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: 'Autorizar una carpeta para Git Workspace',
      buttonLabel: 'Autorizar y detectar',
      properties: ['openDirectory'],
    })
    if (canceled || !filePaths?.[0]) return { canceled: true }
    return gitWorkspace.addRoot(filePaths[0])
  })
  ipcMain.handle('git:choose-repository', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: 'Registrar un repositorio Git',
      buttonLabel: 'Registrar repositorio',
      properties: ['openDirectory'],
    })
    if (canceled || !filePaths?.[0]) return { canceled: true }
    return gitWorkspace.registerRepository(filePaths[0], true)
  })
  ipcMain.handle('git:refresh-root', (_e, root) => gitWorkspace.refreshRoot(root))
  ipcMain.handle('git:set-active', (_e, id) => {
    const value = String(id || '')
    return value.startsWith('github:')
      ? githubWorkspace.setActive(value)
      : gitWorkspace.setActive(value)
  })
  ipcMain.handle('git:status', (_e, id) => gitWorkspace.status(String(id || '')))
  ipcMain.handle('git:history', (_e, id, limit, options) =>
    gitWorkspace.history(String(id || ''), limit, options || {}),
  )
  ipcMain.handle('git:branches', (_e, id) => gitWorkspace.branches(String(id || '')))
  ipcMain.handle('git:changes', (_e, id, commit) =>
    gitWorkspace.changes(String(id || ''), String(commit || '')),
  )
  ipcMain.handle('git:commit', (_e, id, commit) =>
    gitWorkspace.commit(String(id || ''), String(commit || '')),
  )
  ipcMain.handle('git:compare', (_e, id, base, target, file, previousFile) =>
    gitWorkspace.compare(
      String(id || ''),
      String(base || ''),
      String(target || ''),
      String(file || ''),
      String(previousFile || ''),
    ),
  )
  ipcMain.handle('git:diff', (_e, id, options) =>
    gitWorkspace.diff(String(id || ''), options || {}),
  )
  ipcMain.handle('git:links-for-note', async (_e, rel) => {
    const note = String(rel || '')
    const local = gitWorkspace.linkedForNote(note)
    const remote = githubWorkspace.linkedForNote(note)
    const catalog = await gitWorkspace.catalog()
    const localByRemote = new Map(
      catalog.repositories
        .filter((repo) => repo.githubFullName)
        .map((repo) => [repo.githubFullName.toLowerCase(), repo]),
    )
    const result = local.map((repo) => {
      const match = catalog.repositories.find((item) => item.id === repo.id)
      return { ...repo, source: 'local', githubFullName: match?.githubFullName || '' }
    })
    for (const repo of remote) {
      const match = localByRemote.get(repo.fullName.toLowerCase())
      if (match) {
        if (!result.some((item) => item.id === match.id)) {
          result.push({
            id: match.id,
            source: 'local',
            name: match.name,
            path: match.path,
            githubFullName: repo.fullName,
          })
        }
      } else {
        result.push(repo)
      }
    }
    return result
  })
  ipcMain.handle('git:set-link', (_e, id, rel, linked) =>
    setProjectLinks(
      id,
      linked ? [String(rel || '')] : [],
      linked ? [] : [String(rel || '')],
    ),
  )
  ipcMain.handle('git:set-links', (_e, id, add, remove) =>
    setProjectLinks(id, add, remove),
  )
  ipcMain.handle('git:link-status', (_e, notes) => {
    const result = {}
    for (const note of [...new Set(Array.isArray(notes) ? notes.map(String) : [])].slice(0, 500)) {
      try {
        const file = vault.abs(note)
        result[note] = /\.md$/i.test(note) && fs.existsSync(file) && fs.statSync(file).isFile()
      } catch {
        result[note] = false
      }
    }
    return result
  })
  ipcMain.handle('git:set-folders', (_e, id, add, remove) =>
    setProjectFolders(id, add, remove),
  )
  ipcMain.handle('git:folder-notes', (_e, folders) =>
    vault.notesInFolders(Array.isArray(folders) ? folders.map(String) : []),
  )
  ipcMain.handle('git:folder-status', (_e, folders) => {
    const result = {}
    for (const folder of [...new Set(Array.isArray(folders) ? folders.map(String) : [])].slice(0, 200)) {
      try {
        const target = vault.abs(folder)
        const stat = fs.lstatSync(target)
        result[folder] = stat.isDirectory() && !stat.isSymbolicLink()
      } catch {
        result[folder] = false
      }
    }
    return result
  })
  ipcMain.handle('github:auth-status', (_e, force) => githubWorkspace.authStatus(!!force))
  ipcMain.handle('github:login-web', () => githubWorkspace.loginWeb())
  ipcMain.handle('github:refresh-auth', () => githubWorkspace.refreshAuth())
  ipcMain.handle('github:cancel-auth', () => githubWorkspace.cancelAuth())
  ipcMain.handle('github:switch-account', (_e, login) =>
    githubWorkspace.switchAccount(String(login || '')),
  )
  ipcMain.handle('github:catalog', () => githubWorkspace.catalog())
  ipcMain.handle('github:refresh', () => githubWorkspace.refreshRepositories())
  ipcMain.handle('github:branches', (_e, fullName, refresh) =>
    githubWorkspace.branches(String(fullName || ''), !!refresh),
  )
  ipcMain.handle('github:history', (_e, fullName, ref, limit, refresh, skip) =>
    githubWorkspace.history(
      String(fullName || ''),
      String(ref || ''),
      limit,
      !!refresh,
      skip,
    ),
  )
  ipcMain.handle('github:tags', (_e, fullName, refresh) =>
    githubWorkspace.tags(String(fullName || ''), !!refresh),
  )
  ipcMain.handle('github:changes', (_e, fullName, commit, refresh) =>
    githubWorkspace.changes(String(fullName || ''), String(commit || ''), !!refresh),
  )
  ipcMain.handle('github:commit', (_e, fullName, commit, refresh) =>
    githubWorkspace.commit(String(fullName || ''), String(commit || ''), !!refresh),
  )
  ipcMain.handle('github:compare', (_e, fullName, base, target, file, refresh) =>
    githubWorkspace.compare(
      String(fullName || ''),
      String(base || ''),
      String(target || ''),
      String(file || ''),
      !!refresh,
    ),
  )
  ipcMain.handle('github:diff', (_e, fullName, commit, file, refresh) =>
    githubWorkspace.diff(
      String(fullName || ''),
      String(commit || ''),
      String(file || ''),
      !!refresh,
    ),
  )
  ipcMain.handle('github:set-link', (_e, fullName, rel, linked) =>
    setProjectLinks(
      `github:${String(fullName || '').toLowerCase()}`,
      linked ? [String(rel || '')] : [],
      linked ? [] : [String(rel || '')],
    ),
  )
  ipcMain.handle('commands:export-pdf', (_e, rel, options) =>
    commandActions.exportPdf(rel, options || {}),
  )
  ipcMain.handle('commands:list-folders', (_e, query, moving) =>
    commandActions.listFolders(query, moving),
  )
  ipcMain.handle('commands:list-relocatable', (_e, query) => commandActions.listRelocatable(query))
  ipcMain.handle('commands:relocate-entry', async (_e, rel, options) => {
    const result = await commandActions.relocateEntry(rel, options)
    // Entrega primero la ruta nueva para que una vista abierta deje de solicitar la anterior.
    setImmediate(() => {
      if (win && !win.isDestroyed()) win.webContents.send('vault:changed', '*')
    })
    return result
  })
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
      manuals: manualPrefs(),
      manualsVersion: Number(readConfigFile().manualsVersion) || 0,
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
  ipcMain.handle('pdf:current-page', () => readPdfPage())
  ipcMain.handle('pdf:set-dark', (_e, enabled) => setPdfDark(enabled === true))
  ipcMain.handle('settings:set-bookmarks', (_e, bookmarks) => ({
    ok: true,
    bookmarks: writeBookmarkPrefs(bookmarks),
  }))
  ipcMain.handle('settings:set-manuals', (_e, manuals) => ({
    ok: true,
    manuals: writeManualPrefs(manuals),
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

// El visor nativo de Chromium vive en una extensión interna con origen propio.
// Su barra muestra la página visible en `input#pageSelector`, dentro de shadow
// DOM; leerla evita sustituir el visor para conocer la posición actual.
function findPdfViewerFrame(frame) {
  if (frame.url?.startsWith('chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai/')) {
    return frame
  }
  for (const child of frame.frames || []) {
    const found = findPdfViewerFrame(child)
    if (found) return found
  }
  return null
}

function readPdfPage() {
  if (!win || win.isDestroyed()) return null
  const frame = findPdfViewerFrame(win.webContents.mainFrame)
  if (!frame) return null
  return frame
    .executeJavaScript(`(() => {
      const find = (root) => {
        const input = root.querySelector?.('input#pageSelector')
        if (input) return input
        for (const el of root.querySelectorAll?.('*') || []) {
          if (el.shadowRoot) {
            const found = find(el.shadowRoot)
            if (found) return found
          }
        }
        return null
      }
      const page = Number(find(document)?.value)
      return Number.isInteger(page) && page > 0 ? page : null
    })()`)
    .then((page) => (Number.isInteger(page) && page > 0 ? page : null))
    .catch(() => null)
}

let pdfDarkSeq = 0

function applyPdfDark(frame, dark) {
  const script = `(() => {
    const viewer = document.querySelector('pdf-viewer')
    const root = viewer?.shadowRoot
    const plugin = root?.querySelector('embed#plugin')
    const controller = viewer?.pluginController_
    if (!plugin || !controller?.port_) return false
    const dark = ${dark}
    const mainStyle = root.querySelector('#aether-pdf-dark')
    if (dark === Boolean(mainStyle)) return true
    if (dark) {
      const style = document.createElement('style')
      style.id = 'aether-pdf-dark'
      style.textContent = 'embed#plugin { filter: invert(1) hue-rotate(180deg); }'
      root.appendChild(style)
    } else {
      mainStyle.remove()
    }

    viewer.aetherPdfObserver?.disconnect()
    const observed = new WeakSet()
    const observer = dark ? new MutationObserver(syncThumbnails) : null
    viewer.aetherPdfObserver = observer
    function syncThumbnails() {
      const sidenav = root.querySelector('viewer-pdf-sidenav')?.shadowRoot
      const bar = sidenav?.querySelector('viewer-thumbnail-bar')?.shadowRoot
      for (const scope of [root, sidenav, bar]) {
        if (observer && scope && !observed.has(scope)) {
          observed.add(scope)
          observer.observe(scope, { childList: true, subtree: true })
        }
      }
      for (const thumbnail of bar?.querySelectorAll('viewer-thumbnail') ?? []) {
        const scope = thumbnail.shadowRoot
        if (!scope) continue
        const current = scope.querySelector('#aether-pdf-dark-thumb')
        if (!dark) current?.remove()
        else if (!current) {
          const style = document.createElement('style')
          style.id = 'aether-pdf-dark-thumb'
          style.textContent = '#thumbnail { filter: invert(1) hue-rotate(180deg); }'
          scope.appendChild(style)
        }
      }
    }
    syncThumbnails()

    // shortcut: PDFium conserva la sombra anterior hasta que cambia su escala; revisar si Chromium invalida esa caché al cambiar el fondo.
    controller.setBackgroundColor(dark ? 0xffd7d7d7 : 0xff282828)
    controller.afterZoom() // Solicita repintado con la posición y el zoom actuales.
    return true
  })()`
  return frame.executeJavaScript(script).then((ok) => ok === true).catch(() => false)
}

async function setPdfDark(dark) {
  const seq = ++pdfDarkSeq
  for (let i = 0; i < 60; i++) {
    if (seq !== pdfDarkSeq || !win || win.isDestroyed()) return false
    const frame = findPdfViewerFrame(win.webContents.mainFrame)
    if (frame && (await applyPdfDark(frame, dark))) return seq === pdfDarkSeq
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
  return false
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
        let relevantChanges = []
        try {
          for (const changed of changes) {
            const result = await vault.update(changed)
            if (result?.reason !== 'ignored') relevantChanges.push(changed)
          }
        } catch (error) {
          console.error('Actualización incremental del vault:', error.message)
          vault.invalidate()
          // Si no se pudo clasificar el lote, se notifica completo para no ocultar
          // un cambio válido de Markdown, imagen, vídeo, PDF o directorio.
          relevantChanges = changes
        }
        if (relevantChanges.length && win && !win.isDestroyed()) {
          win.webContents.send('vault:changed', relevantChanges.at(-1) || '')
        }
        if (
          relevantChanges.some((name) => name === 'Tareas.md' || name.endsWith('/Tareas.md'))
        ) {
          sweepTasks()
        }
      }, 280)
    })
  } catch (error) {
    console.error('No se pudo vigilar el vault:', error.message)
  }
}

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
