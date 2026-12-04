/*
 * Acciones de la paleta que necesitan procesos del sistema.
 *
 * Las funciones de ~/.config/fish/functions no se modifican. `oexport` se
 * invoca por fish; crear reproduce las validaciones de `onew` y escribe el
 * Markdown sin abrir Obsidian; eliminar mueve directamente a `.trash`.
 */
const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const vault = require('./vault.cjs')

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const CREATE_SKIP = new Set([
  '.obsidian',
  '.trash',
  '.stfolder',
  '.git',
  'node_modules',
  '.sync',
  '.stversions',
])
const DELETABLE = /\.(?:md|excalidraw|canvas)$/i

const relative = (value = '') =>
  String(value).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')

const fold = (value = '') =>
  String(value)
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

function matchScore(item, query) {
  const name = fold(item.name)
  const bare = name.replace(/\.(?:md|excalidraw|canvas)$/i, '')
  const rel = fold(item.rel)
  if (name === query || bare === query) return 0
  if (name.startsWith(query) || bare.startsWith(query)) return 1
  if (name.split(/[\s._-]+/).some((word) => word.startsWith(query))) return 2
  if (name.includes(query)) return 3
  if (rel.includes(query)) return 4
  return -1
}

const vaultName = () => path.basename(vault.ROOT)

function vaultArg() {
  return `vault=${vaultName()}`
}

function safeAbsolute(rel) {
  if (String(rel).includes('\0')) throw new Error('La ruta contiene caracteres no válidos.')
  const normalized = relative(rel)
  const absolute = vault.abs(normalized)
  return { normalized, absolute }
}

function isInsideRealVault(absolute) {
  const root = fs.realpathSync(vault.ROOT)
  const real = fs.realpathSync(absolute)
  return real === root || real.startsWith(`${root}${path.sep}`)
}

function requireExistingFile(rel) {
  const target = safeAbsolute(rel)
  let stat
  try {
    stat = fs.lstatSync(target.absolute)
  } catch {
    throw new Error(`No existe el archivo: ${target.normalized}`)
  }
  if (!stat.isFile() || stat.isSymbolicLink() || !isInsideRealVault(target.absolute)) {
    throw new Error('La ruta no corresponde a un archivo válido del vault.')
  }
  return target
}

function requireExistingFolder(rel) {
  const normalized = relative(rel)
  const target = safeAbsolute(normalized)
  let stat
  try {
    stat = fs.lstatSync(target.absolute)
  } catch {
    throw new Error(`No existe la carpeta: ${normalized || 'raíz del vault'}`)
  }
  if (!stat.isDirectory() || stat.isSymbolicLink() || !isInsideRealVault(target.absolute)) {
    throw new Error('La ruta no corresponde a una carpeta válida del vault.')
  }
  return target
}

function requireLocalTrash() {
  let settings
  try {
    settings = JSON.parse(fs.readFileSync(vault.abs('.obsidian/app.json'), 'utf8'))
  } catch {
    throw new Error('No se pudo verificar la configuración de la papelera de Obsidian.')
  }
  if (settings?.trashOption !== 'local') {
    throw new Error(
      'Obsidian no está configurado para usar `.trash`; se canceló para evitar un borrado permanente.',
    )
  }
  const trash = vault.abs('.trash')
  fs.mkdirSync(trash, { recursive: true })
  const stat = fs.lstatSync(trash)
  if (!stat.isDirectory() || stat.isSymbolicLink() || !isInsideRealVault(trash)) {
    throw new Error('La papelera local no corresponde a una carpeta válida del vault.')
  }
}

function which(command) {
  for (const dir of String(process.env.PATH || '').split(path.delimiter)) {
    if (!dir) continue
    const file = path.join(dir, command)
    try {
      fs.accessSync(file, fs.constants.X_OK)
      return file
    } catch {
      /* sigue buscando */
    }
  }
  return null
}

function run(command, args, { env, timeout = 30_000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    const append = (current, chunk) => (current + chunk).slice(-1024 * 1024)
    child.stdout.on('data', (chunk) => {
      stdout = append(stdout, String(chunk))
    })
    child.stderr.on('data', (chunk) => {
      stderr = append(stderr, String(chunk))
    })
    const timer = setTimeout(() => {
      child.kill('SIGTERM')
      reject(new Error(`La acción excedió ${Math.round(timeout / 1000)} segundos.`))
    }, timeout)
    child.once('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.once('exit', (code, signal) => {
      clearTimeout(timer)
      if (code === 0) resolve({ stdout, stderr })
      else {
        const detail = (stderr || stdout).trim().split('\n').slice(-4).join('\n')
        reject(new Error(detail || `El proceso terminó con código ${code ?? signal}.`))
      }
    })
  })
}

async function obsidianRunning() {
  const pgrep = which('pgrep')
  if (!pgrep) return false
  try {
    await run(pgrep, ['-f', 'obsidian/app.asar'], { timeout: 3_000 })
    return true
  } catch {
    return false
  }
}

async function ensureObsidian(rel) {
  if (await obsidianRunning()) return
  const executable = which('obsidian')
  if (!executable) throw new Error('No se encontró el comando `obsidian`.')

  const child = spawn(executable, ['open', vaultArg(), `path=${rel}`], {
    detached: true,
    stdio: 'ignore',
  })
  child.unref()

  for (let i = 0; i < 60; i += 1) {
    if (await obsidianRunning()) {
      // El proceso aparece antes de que el renderer y los plugins estén listos.
      await sleep(7_000)
      return
    }
    await sleep(500)
  }
  throw new Error('Obsidian no terminó de iniciar.')
}

let exportRunning = false
let mutationRunning = false

async function exportPdf(rel, options = {}) {
  if (exportRunning) throw new Error('Ya hay una exportación en curso.')
  const normalized = String(rel || '').replace(/^\/+/, '')
  if (!/\.md$/i.test(normalized)) throw new Error('Elige una nota Markdown.')
  // `abs` valida que la ruta permanezca dentro del vault.
  const absolute = vault.abs(normalized)
  if (!fs.existsSync(absolute)) throw new Error(`No existe la nota: ${normalized}`)

  const fish = which('fish')
  if (!fish) throw new Error('No se encontró fish; `oexport` no está disponible.')

  exportRunning = true
  try {
    await ensureObsidian(normalized)
    const argv = [normalized]
    if (options.output) {
      const output = path.resolve(String(options.output))
      argv.push(output)
    }
    if (options.withTheme === false) argv.push('--sin-tema')

    const script = [
      'type -q oexport',
      'or begin',
      'echo "No se encontró ~/.config/fish/functions/oexport.fish" >&2',
      'exit 127',
      'end',
      'oexport $argv',
    ].join('; ')
    // fish entrega los argumentos posteriores a `-c <script>` directamente en
    // `$argv` (no reserva un $0 como sh).
    const result = await run(fish, ['-c', script, ...argv], {
      env: { OBSIDIAN_VAULT: vault.ROOT },
      timeout: 6 * 60_000,
    })
    const log = `${result.stdout}\n${result.stderr}`.trim()
    const output =
      [...log.matchAll(/listo:\s+(.+?\.pdf)(?:\s+\(|$)/g)].at(-1)?.[1] ||
      (options.output ? path.resolve(String(options.output)) : null)
    return { ok: true, rel: normalized, output, log }
  } finally {
    exportRunning = false
  }
}

async function walkEntries(includeFiles = false) {
  const rows = [{ rel: '.', name: 'Raíz del vault', parent: null }]
  async function walk(absolute, rel) {
    let entries
    try {
      entries = await fs.promises.readdir(absolute, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (CREATE_SKIP.has(entry.name) || entry.name.includes('\\')) continue
      const isFolder = entry.isDirectory()
      if (!isFolder && !(includeFiles && entry.isFile())) continue
      const childRel = rel === '.' ? entry.name : `${rel}/${entry.name}`
      rows.push({
        rel: childRel,
        name: entry.name,
        parent: rel,
        isFolder,
      })
      if (isFolder) await walk(path.join(absolute, entry.name), childRel)
    }
  }
  await walk(vault.ROOT, '.')
  return rows
}

async function searchEntries(query = '', { includeFiles = false, moving = '' } = {}) {
  const q = fold(String(query).trim())
  const rows = await walkEntries(includeFiles)
  return rows
    .filter(({ rel }) => {
      if (includeFiles) return rel !== '.'
      return !moving || (rel !== path.posix.dirname(moving) && rel !== moving && !rel.startsWith(`${moving}/`))
    })
    .map((item) => ({ item, score: q ? matchScore(item, q) : 0 }))
    .filter(({ score }) => score >= 0)
    .sort((a, b) => {
      if (q && a.score !== b.score) return a.score - b.score
      const itemA = a.item
      const itemB = b.item
      if (itemA.rel === '.') return -1
      if (itemB.rel === '.') return 1
      return itemA.rel.localeCompare(itemB.rel, 'es', { numeric: true })
    })
    .slice(0, 100)
    .map(({ item }) => item)
}

const listFolders = (query, moving) => searchEntries(query, { moving })
const listRelocatable = (query) => searchEntries(query, { includeFiles: true })

async function walkDeletable() {
  const rows = []
  async function walk(absolute, rel) {
    let entries
    try {
      entries = await fs.promises.readdir(absolute, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (rel === '.' && entry.isDirectory() && ['.obsidian', '.trash'].includes(entry.name)) {
        continue
      }
      const childRel = rel === '.' ? entry.name : `${rel}/${entry.name}`
      const childAbs = path.join(absolute, entry.name)
      if (entry.isDirectory() && !entry.isSymbolicLink()) {
        await walk(childAbs, childRel)
      } else if (
        entry.isFile() &&
        (DELETABLE.test(entry.name) || entry.name.startsWith('.'))
      ) {
        rows.push({
          rel: childRel,
          name: entry.name,
          dir: rel,
          kind: path.extname(entry.name).slice(1).toLowerCase() || 'oculto',
        })
      }
    }
  }
  await walk(vault.ROOT, '.')
  return rows
}

async function listDeletable(query = '') {
  const q = fold(String(query).trim())
  const rows = await walkDeletable()
  return rows
    .map((item) => ({ item, score: q ? matchScore(item, q) : 0 }))
    .filter(({ score }) => score >= 0)
    .sort(
      (a, b) =>
        a.score - b.score ||
        a.item.rel.localeCompare(b.item.rel, 'es', { numeric: true }),
    )
    .slice(0, 100)
    .map(({ item }) => item)
}

async function createNote(folder, inputName) {
  if (mutationRunning) throw new Error('Ya hay una modificación del vault en curso.')
  const selected = requireExistingFolder(folder === '.' ? '' : folder)
  let name = String(inputName ?? '').trim()
  if (!name) throw new Error('El nombre de la nota está vacío.')
  if (/[\0\\/]/.test(name)) {
    throw new Error("El nombre no debe contener '/' ni '\\'. Elige la carpeta por separado.")
  }
  name = name.replace(/\.md$/, '')
  const rel = selected.normalized ? `${selected.normalized}/${name}.md` : `${name}.md`
  const target = safeAbsolute(rel)

  mutationRunning = true
  try {
    if (fs.existsSync(target.absolute)) {
      const existing = requireExistingFile(rel)
      return { ok: true, rel: existing.normalized, existing: true }
    }
    try {
      fs.writeFileSync(target.absolute, '', { encoding: 'utf8', flag: 'wx' })
    } catch (error) {
      if (error?.code === 'EEXIST') {
        const existing = requireExistingFile(rel)
        return { ok: true, rel: existing.normalized, existing: true }
      }
      throw error
    }
    await vault.update(target.normalized)
    return { ok: true, rel: target.normalized, existing: false }
  } finally {
    mutationRunning = false
  }
}

async function trashFile(rel) {
  if (mutationRunning) throw new Error('Ya hay una modificación del vault en curso.')
  requireLocalTrash()
  const target = requireExistingFile(rel)
  if (!DELETABLE.test(target.normalized) && !path.basename(target.normalized).startsWith('.')) {
    throw new Error('Ese tipo de archivo no se puede mover a la papelera desde esta acción.')
  }
  if (
    target.normalized === '.trash' ||
    target.normalized.startsWith('.trash/') ||
    target.normalized === '.obsidian' ||
    target.normalized.startsWith('.obsidian/')
  ) {
    throw new Error('No se puede operar dentro de una carpeta interna de Obsidian.')
  }

  mutationRunning = true
  try {
    const parsed = path.parse(target.normalized)
    let destinationRel = `.trash/${target.normalized}`
    let destination = safeAbsolute(destinationRel)
    let suffix = 1
    while (fs.existsSync(destination.absolute)) {
      const renamed = `${parsed.name} ${suffix}${parsed.ext}`
      destinationRel = `.trash/${parsed.dir ? `${parsed.dir}/` : ''}${renamed}`
      destination = safeAbsolute(destinationRel)
      suffix += 1
    }
    const destinationDir = path.dirname(destination.absolute)
    fs.mkdirSync(destinationDir, { recursive: true })
    if (!isInsideRealVault(destinationDir)) {
      throw new Error('El destino de la papelera queda fuera del vault.')
    }
    fs.renameSync(target.absolute, destination.absolute)
    await vault.update(target.normalized)
    return { ok: true, rel: target.normalized, trashedRel: destination.normalized }
  } finally {
    mutationRunning = false
  }
}

function relocationSegments(rel) {
  if (typeof rel !== 'string' || /[\0\\]/.test(rel)) throw new Error('Ruta no válida.')
  const segments = rel.split('/')
  if (segments.some((part) => !part || part === '.' || part === '..' || CREATE_SKIP.has(part))) {
    throw new Error('Elige una ruta dentro del vault y fuera de sus carpetas internas.')
  }
  return segments
}

async function relocateEntry(rel, { folder, name } = {}) {
  if (mutationRunning) throw new Error('Ya hay una modificación del vault en curso.')
  const segments = relocationSegments(rel)
  const source = vault.abs(rel)
  const moving = folder !== undefined && name === undefined
  const renaming = name !== undefined && folder === undefined
  if (!moving && !renaming) throw new Error('Elige una carpeta de destino o un nombre nuevo.')
  const targetFolder = moving ? folder : path.posix.dirname(rel)
  if (targetFolder !== '.') relocationSegments(targetFolder)
  const targetName = renaming ? (typeof name === 'string' ? name.trim() : '') : segments.at(-1)
  if (relocationSegments(targetName).length !== 1) {
    throw new Error('El nombre nuevo no puede contener separadores de ruta.')
  }

  const stat = fs.lstatSync(source, { throwIfNoEntry: false })
  if (!stat || !(stat.isFile() || stat.isDirectory())) {
    throw new Error('El origen ya no es un archivo o una carpeta válida del vault.')
  }
  const parent = requireExistingFolder(targetFolder === '.' ? '' : targetFolder).absolute
  const realRoot = fs.realpathSync(vault.ROOT)
  if (fs.realpathSync(source) !== path.join(realRoot, rel) ||
      fs.realpathSync(parent) !== path.join(realRoot, targetFolder)) {
    throw new Error('No se puede operar a través de enlaces simbólicos.')
  }
  const destinationRel = path.posix.join(targetFolder, targetName)
  if (destinationRel === rel) throw new Error('El origen y el destino son iguales.')
  if (destinationRel.startsWith(`${rel}/`)) {
    throw new Error('No puedes mover una carpeta dentro de sí misma.')
  }
  const destination = path.join(parent, targetName)
  if (fs.lstatSync(destination, { throwIfNoEntry: false })) {
    throw new Error(`Ya existe un archivo o carpeta en ${destinationRel}.`)
  }
  const mv = which('mv')
  if (!mv) throw new Error('No se encontró el comando mv.')

  mutationRunning = true
  try {
    // rename() de Node permite sobrescribir; mv protege también si aparece un destino después de validar.
    await run(mv, ['--update=none-fail', '--no-copy', '-T', '--', source, destination])
    vault.invalidate()
    return { rel: destinationRel }
  } finally {
    mutationRunning = false
  }
}

module.exports = {
  createNote,
  exportPdf,
  listDeletable,
  listFolders,
  listRelocatable,
  relocateEntry,
  trashFile,
}
