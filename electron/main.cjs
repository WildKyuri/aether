const { app, BrowserWindow, Menu, dialog, shell, protocol, ipcMain } = require('electron')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const vault = require('./vault.cjs')

app.setName('aether')

const CONFIG_DIR = path.join(os.homedir(), '.config')
const CONFIG_FILE = path.join(CONFIG_DIR, 'aether.json')
// Archivo anterior al cambio de nombre; se lee si aether.json aún no existe.
const LEGACY_CONFIG_FILE = path.join(CONFIG_DIR, 'hq.json')

function readJson(file) {
  try {
    const cfg = JSON.parse(fs.readFileSync(file, 'utf8'))
    return cfg && typeof cfg === 'object' && !Array.isArray(cfg) ? cfg : {}
  } catch {
    return null
  }
}

// aether.json manda; si falta, se hereda hq.json y se migra al primer guardado.
function readConfigFile() {
  return readJson(CONFIG_FILE) ?? readJson(LEGACY_CONFIG_FILE) ?? {}
}

// Variables nuevas con las antiguas como respaldo, para no romper lanzamientos viejos.
const envOr = (key, legacy) => process.env[key] || process.env[legacy]

// Wayland (Hyprland): usa el backend nativo si el entorno lo ofrece, X11 si no.
// Chromium crea una implementación Vulkan para la interoperabilidad de WebGPU
// aunque el compositor use GL; en Wayland eso imprime un ERROR inofensivo en
// cada arranque (ui/ozone/platform/wayland/gpu/wayland_surface_factory.cc).
// Se evita pidiendo el adaptador GL para WebGPU: no toca el compositor ni el
// render de la interfaz, y silencia el aviso en cualquier gráfica. Con
// `"webgpu": "vulkan"` se recupera el comportamiento por defecto.
// `"ozone": "x11"` (o AETHER_OZONE=x11) fuerza XWayland, donde ese aviso no existe.
const config = readConfigFile()
const ozone = String(envOr('AETHER_OZONE', 'HQ_OZONE') || config.ozone || 'auto').toLowerCase()
const nativeWayland = ozone === 'wayland' || (ozone !== 'x11' && !!process.env.WAYLAND_DISPLAY)
if (ozone === 'x11' || ozone === 'wayland') {
  app.commandLine.appendSwitch('ozone-platform', ozone)
} else {
  app.commandLine.appendSwitch('ozone-platform-hint', 'auto')
}
const webgpu = String(envOr('AETHER_WEBGPU', 'HQ_WEBGPU') || config.webgpu || 'gl').toLowerCase()
if (nativeWayland && webgpu !== 'vulkan') {
  app.commandLine.appendSwitch('use-webgpu-adapter', 'opengles')
}
if (config.vulkan === false) app.commandLine.appendSwitch('disable-features', 'Vulkan')

// Chromium elige el llavero por escritorio; en Hyprland no lo reconoce y
// `safeStorage` cae en `basic` (texto plano). Si hay libsecret se fuerza,
// y se puede cambiar con `"passwordStore"` en aether.json o AETHER_PASSWORD_STORE.
if (process.platform === 'linux') {
  const store = envOr('AETHER_PASSWORD_STORE', 'HQ_PASSWORD_STORE') || config.passwordStore || 'gnome-libsecret'
  app.commandLine.appendSwitch('password-store', store)
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'vault',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: true },
  },
])

const isDev = !!(process.env.AETHER_DEV || process.env.HQ_DEV)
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
    const data = fs.readFileSync(absolute)
    const type = MIME[path.extname(absolute).toLowerCase()] || 'application/octet-stream'
    return new Response(data, {
      headers: { 'content-type': type, 'cache-control': 'no-cache' },
    })
  } catch (error) {
    return new Response(`No encontrado: ${error.message}`, { status: 404 })
  }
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
  ipcMain.handle('vault:search', (_e, q) => vault.search(q))
  ipcMain.handle('vault:tasks', () => vault.tasks())
  ipcMain.handle('vault:add-task', (_e, task) => vault.addTask(task))
  ipcMain.handle('vault:toggle-task', (_e, line, done, expect) => vault.toggleTask(line, done, expect))
  ipcMain.handle('vault:update-task', (_e, line, patch) => vault.updateTask(line, patch))
  ipcMain.handle('vault:inbox', () => vault.inboxNotes())
  ipcMain.handle('vault:covers', () => vault.coverMap())
  ipcMain.handle('vault:assets', () => vault.assetMap())
  ipcMain.handle('vault:save', (_e, rel, content) => vault.saveNote(rel, content))
  ipcMain.handle('vault:plantuml', (_e, source) => vault.plantuml(source))
  ipcMain.handle('vault:open', (_e, rel) => vault.openInObsidian(rel))
  ipcMain.handle('vault:reveal', (_e, rel) => {
    shell.showItemInFolder(vault.abs(rel))
    return { ok: true }
  })
  ipcMain.handle('vault:refresh', async () => {
    await sweepTasks()
    vault.invalidate()
    return { ok: true }
  })
  ipcMain.handle('settings:get', () => ({ shortcuts: readConfigFile().shortcuts || {} }))
  ipcMain.handle('settings:set-shortcuts', (_e, shortcuts) => ({
    ok: true,
    shortcuts: writeShortcuts(shortcuts),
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
function watchVault() {
  try {
    fs.watch(vault.ROOT, { recursive: true }, (_event, filename) => {
      if (!filename) return
      if (String(filename).startsWith('.obsidian') || String(filename).includes('.aether-')) return
      clearTimeout(watchTimer)
      watchTimer = setTimeout(() => {
        vault.invalidate()
        if (win && !win.isDestroyed()) win.webContents.send('vault:changed', String(filename))
        const name = String(filename)
        if (name === 'Tareas.md' || name.endsWith('/Tareas.md')) sweepTasks()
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
