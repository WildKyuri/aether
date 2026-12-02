// Capa de acceso al vault de Obsidian. Todo lo que la interfaz muestra sale de aquí.
// Solo lectura por defecto; las únicas escrituras son las tareas (Tareas.md)
// y su estado de completadas (_assets/aether/state/tareas.json).

const fs = require('node:fs')
const fsp = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const crypto = require('node:crypto')
const zlib = require('node:zlib')
const { spawn } = require('node:child_process')
const yaml = require('js-yaml')

const MD = /\.md$/i
const IMAGE = /\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i
const VIDEO = /\.(mp4|webm|mov|mkv)$/i
const PDF = /\.pdf$/i
const SKIP = new Set(['.obsidian', '.trash', '.stfolder', '.git', 'node_modules', '.sync', '.stversions'])
const TASKS_FILE = 'Tareas.md'
const INBOX_DIR = '13 Limbo'
const ASSETS_DIR = '_assets/aether'
// Nombre anterior de la carpeta; solo se lee si el vault aún no se migró.
const LEGACY_ASSETS_DIR = '_assets/hq'
const COVERS_DIR = `${ASSETS_DIR}/covers`
const LEGACY_COVERS_DIR = `${LEGACY_ASSETS_DIR}/covers`
const TASK_STATE = `${ASSETS_DIR}/state/tareas.json`
const LEGACY_TASK_STATE = `${LEGACY_ASSETS_DIR}/state/tareas.json`
const RETENTION_MS = 24 * 60 * 60 * 1000

const CONFIG_FILE = path.join(os.homedir(), '.config', 'aether.json')

function readJsonConfig(file) {
  try {
    const cfg = JSON.parse(fs.readFileSync(file, 'utf8'))
    return cfg && typeof cfg === 'object' ? cfg : null
  } catch {
    return null
  }
}

function readConfigFile() {
  return readJsonConfig(CONFIG_FILE) ?? {}
}

function readConfig() {
  return readConfigFile().vault || null
}

const ROOT = path.resolve(
  process.env.AETHER_VAULT || readConfig() || path.join(os.homedir(), 'all-in/obsidian')
)

const inside = (abs) => abs === ROOT || abs.startsWith(ROOT + path.sep)
const norm = (rel = '') => String(rel).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')

function abs(rel) {
  const p = path.resolve(ROOT, norm(rel))
  if (!inside(p)) throw new Error('Ruta fuera del vault')
  return p
}

const relOf = (p) => path.relative(ROOT, p).split(path.sep).join('/')
const baseName = (p) => path.basename(p).replace(MD, '')

/* ------------------------------------------------------------------ */
/* Índice                                                              */
/* ------------------------------------------------------------------ */

let indexCache = null
let linkCache = null

function invalidate() {
  indexCache = null
  linkCache = null
}

async function walkIndex() {
  if (indexCache) return indexCache

  const notes = []
  const folders = []
  const images = []

  async function walk(dir) {
    let entries
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    folders.push({ rel: relOf(dir) || '.', name: dir === ROOT ? 'Vault' : path.basename(dir), parent: relOf(path.dirname(dir)) || '.', mtimeMs: 0 })
    for (const entry of entries) {
      if (entry.name.startsWith('.') && entry.name !== '.') continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (SKIP.has(entry.name)) continue
        await walk(full)
      } else if (entry.isFile()) {
        if (MD.test(entry.name)) {
          try {
            const st = await fsp.stat(full)
            notes.push({ rel: relOf(full), name: baseName(entry.name), dir: relOf(dir) || '.', mtimeMs: st.mtimeMs, size: st.size })
          } catch {
            /* archivo movido mientras se leía */
          }
        } else if (IMAGE.test(entry.name) || VIDEO.test(entry.name) || PDF.test(entry.name)) {
          try {
            const st = await fsp.stat(full)
            images.push({
              rel: relOf(full),
              name: entry.name,
              kind: PDF.test(entry.name) ? 'pdf' : VIDEO.test(entry.name) ? 'video' : 'image',
              dir: relOf(dir) || '.',
              mtimeMs: st.mtimeMs,
              size: st.size,
            })
          } catch {
            /* archivo movido mientras se leía */
          }
        }
      }
    }
  }

  await walk(ROOT)

  const counts = new Map()
  const latest = new Map()
  for (const note of notes) {
    let dir = note.dir
    while (dir) {
      counts.set(dir, (counts.get(dir) || 0) + 1)
      latest.set(dir, Math.max(latest.get(dir) || 0, note.mtimeMs))
      if (dir === '.') break
      dir = dir.includes('/') ? dir.slice(0, dir.lastIndexOf('/')) : '.'
    }
  }
  for (const f of folders) {
    f.count = counts.get(f.rel) || 0
    f.mtimeMs = Math.max(f.mtimeMs, latest.get(f.rel) || 0)
  }

  indexCache = { notes, folders, images, total: notes.length }
  return indexCache
}

function refreshFolderStats(index) {
  const counts = new Map()
  const latest = new Map()
  for (const note of index.notes) {
    let dir = note.dir
    while (dir) {
      counts.set(dir, (counts.get(dir) || 0) + 1)
      latest.set(dir, Math.max(latest.get(dir) || 0, note.mtimeMs))
      if (dir === '.') break
      dir = dir.includes('/') ? dir.slice(0, dir.lastIndexOf('/')) : '.'
    }
  }
  for (const folder of index.folders) {
    folder.count = counts.get(folder.rel) || 0
    folder.mtimeMs = latest.get(folder.rel) || 0
  }
  index.total = index.notes.length
}

function removeLinkSource(rel) {
  if (!linkCache) return
  for (const [key, sources] of linkCache) {
    const next = sources.filter((source) => source !== rel)
    if (next.length) linkCache.set(key, next)
    else linkCache.delete(key)
  }
}

function addLinksFromRaw(rel, raw) {
  if (!linkCache) return
  const re = /\[\[([^\]|#]+)/g
  let match
  while ((match = re.exec(raw))) {
    const key = match[1].trim().replace(MD, '').toLowerCase()
    if (!key) continue
    if (!linkCache.has(key)) linkCache.set(key, [])
    const sources = linkCache.get(key)
    if (!sources.includes(rel)) sources.push(rel)
  }
}

async function update(rel) {
  if (!indexCache) return { updated: false, reason: 'cold' }
  const normalized = norm(rel)
  if (!normalized || normalized === '.') {
    invalidate()
    return { updated: false, reason: 'root' }
  }

  const absolute = abs(normalized)
  let stat = null
  try {
    stat = await fsp.stat(absolute)
  } catch {
    /* eliminado o movido */
  }
  if (stat?.isDirectory() || (!stat && !path.extname(normalized))) {
    invalidate()
    return { updated: false, reason: 'directory' }
  }

  if (MD.test(normalized)) {
    const at = indexCache.notes.findIndex((item) => item.rel === normalized)
    if (!stat?.isFile()) {
      if (at >= 0) indexCache.notes.splice(at, 1)
      removeLinkSource(normalized)
      refreshFolderStats(indexCache)
      return { updated: at >= 0, removed: true }
    }

    const note = {
      rel: normalized,
      name: baseName(normalized),
      dir: relOf(path.dirname(absolute)) || '.',
      mtimeMs: stat.mtimeMs,
      size: stat.size,
    }
    if (at >= 0) indexCache.notes[at] = note
    else indexCache.notes.push(note)
    refreshFolderStats(indexCache)

    if (linkCache) {
      try {
        const raw = await fsp.readFile(absolute, 'utf8')
        removeLinkSource(normalized)
        addLinksFromRaw(normalized, raw)
      } catch {
        /* el siguiente evento o refresco completo lo reconstruirá */
      }
    }
    return { updated: true, added: at < 0 }
  }

  if (IMAGE.test(normalized) || VIDEO.test(normalized) || PDF.test(normalized)) {
    const at = indexCache.images.findIndex((item) => item.rel === normalized)
    if (!stat?.isFile()) {
      if (at >= 0) indexCache.images.splice(at, 1)
      return { updated: at >= 0, removed: true }
    }
    const item = {
      rel: normalized,
      name: path.basename(normalized),
      kind: PDF.test(normalized) ? 'pdf' : VIDEO.test(normalized) ? 'video' : 'image',
      dir: relOf(path.dirname(absolute)) || '.',
      mtimeMs: stat.mtimeMs,
      size: stat.size,
    }
    if (at >= 0) indexCache.images[at] = item
    else indexCache.images.push(item)
    return { updated: true, added: at < 0 }
  }

  return { updated: false, reason: 'ignored' }
}

async function coverMap() {
  const map = {}
  // Primero el nombre anterior y luego el actual: si hay una portada en los dos,
  // gana `_assets/aether`.
  for (const rel of [LEGACY_COVERS_DIR, COVERS_DIR]) {
    try {
      const entries = await fsp.readdir(abs(rel), { withFileTypes: true })
      for (const entry of entries) {
        if (!entry.isFile()) continue
        if (!IMAGE.test(entry.name) && !VIDEO.test(entry.name)) continue
        map[entry.name.replace(/\.[a-z0-9]+$/i, '')] = `${rel}/${entry.name}`
      }
    } catch {
      /* sin portadas en esa carpeta */
    }
  }
  return map
}

/* ------------------------------------------------------------------ */
/* Markdown                                                            */
/* ------------------------------------------------------------------ */

function splitFrontmatter(raw) {
  if (!raw.startsWith('---')) return { fm: {}, body: raw }
  const end = raw.indexOf('\n---', 3)
  if (end === -1) return { fm: {}, body: raw }
  const block = raw.slice(raw.indexOf('\n') + 1, end)
  const rest = raw.slice(end + 4).replace(/^\r?\n/, '')
  let fm = {}
  try {
    const parsed = yaml.load(block)
    if (parsed && typeof parsed === 'object') fm = parsed
  } catch {
    fm = {}
  }
  return { fm, body: rest }
}

function plain(body) {
  return body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[\[[^\]]*\]\]/g, ' ')
    .replace(/\[\[([^\]|#]*)(?:[|#][^\]]*)?\]\]/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[![\w-]+\][+-]?/g, ' ')
    .replace(/\[[^\]:]+::[^\]]*\]/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_>#|~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const excerptOf = (body, n = 190) => {
  const text = plain(body)
  return text.length > n ? `${text.slice(0, n).trimEnd()}…` : text
}

async function readNoteMeta(note) {
  try {
    const raw = await fsp.readFile(abs(note.rel), 'utf8')
    const { fm, body } = splitFrontmatter(raw)
    return {
      rel: note.rel,
      name: note.name,
      dir: note.dir,
      mtimeMs: note.mtimeMs,
      size: note.size,
      title: typeof fm.title === 'string' ? fm.title : null,
      tags: Array.isArray(fm.tags) ? fm.tags : fm.tags ? [fm.tags] : [],
      status: fm.status || null,
      excerpt: excerptOf(body),
      // La bandeja filtra por esto: tareas abiertas y presencia de frontmatter.
      pending: (body.match(/^\s*[-*]\s+\[ \]/gm) || []).length,
      hasFrontmatter: raw.startsWith('---'),
    }
  } catch {
    return { ...note, tags: [], excerpt: '', pending: 0, hasFrontmatter: false }
  }
}

/* ------------------------------------------------------------------ */
/* API pública                                                         */
/* ------------------------------------------------------------------ */

async function rootInfo() {
  let name = path.basename(ROOT)
  try {
    const st = await fsp.stat(ROOT)
    if (!st.isDirectory()) throw new Error('no es carpeta')
  } catch {
    return { root: ROOT, name, ok: false }
  }
  return { root: ROOT, name, ok: true }
}

async function list(rel = '.', deep = false) {
  const dir = norm(rel) || '.'
  const index = await walkIndex()
  const folders = index.folders
    .filter((f) => f.parent === dir && f.rel !== dir)
    .map((f) => ({ rel: f.rel, name: f.name, count: f.count, mtimeMs: f.mtimeMs }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))

  const direct = index.notes.filter((n) => n.dir === dir).sort((a, b) => b.mtimeMs - a.mtimeMs)
  const notes = await Promise.all(direct.map(readNoteMeta))

  // Imágenes y PDF de esta carpeta; los vídeos solo se usan como portada.
  const media = index.images
    .filter((m) => m.dir === dir && m.kind !== 'video')
    .sort((a, b) => b.mtimeMs - a.mtimeMs)

  const parent = dir === '.' ? null : dir.includes('/') ? dir.slice(0, dir.lastIndexOf('/')) : '.'
  const crumbs = dir === '.' ? [] : dir.split('/').map((part, i, all) => ({
    name: part,
    rel: all.slice(0, i + 1).join('/'),
  }))

  const total = index.folders.find((f) => f.rel === dir)?.count || notes.length
  const base = { rel: dir, name: dir === '.' ? 'Vault' : path.basename(dir), parent, crumbs, folders, notes, media, total }
  if (!deep) return base

  // Notas de toda la rama, con un tope para no leer cientos de archivos de golpe.
  const prefix = dir === '.' ? '' : `${dir}/`
  const branch = index.notes
    .filter((n) => n.dir === dir || n.dir.startsWith(prefix))
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
  const limit = 80
  const deepNotes = await Promise.all(branch.slice(0, limit).map(readNoteMeta))
  return { ...base, deepNotes, deepTotal: branch.length, deepLimited: branch.length > limit }
}

async function note(rel) {
  const absolute = abs(rel)
  const raw = await fsp.readFile(absolute, 'utf8')
  const st = await fsp.stat(absolute)
  const { fm, body } = splitFrontmatter(raw)
  const index = await walkIndex()
  const found = index.notes.find((n) => n.rel === norm(rel))
  const title = (typeof fm.title === 'string' && fm.title) || baseName(norm(rel))
  const links = await linkIndex()
  const keys = new Set([title.toLowerCase(), baseName(norm(rel)).toLowerCase()])
  if (Array.isArray(fm.aliases)) fm.aliases.forEach((a) => typeof a === 'string' && keys.add(a.toLowerCase()))
  if (typeof fm.aliases === 'string') keys.add(fm.aliases.toLowerCase())
  const backlinks = [...new Set([...keys].flatMap((k) => links.get(k) || []))]
    .filter((r) => r !== norm(rel))
    .map((r) => ({ rel: r, name: baseName(r) }))
    .slice(0, 40)

  return {
    rel: norm(rel),
    name: baseName(norm(rel)),
    dir: found?.dir ?? path.dirname(norm(rel)),
    title,
    fm,
    raw,
    body,
    words: body.split(/\s+/).filter(Boolean).length,
    mtimeMs: st.mtimeMs,
    size: st.size,
    backlinks,
  }
}

async function linkIndex() {
  if (linkCache) return linkCache
  const index = await walkIndex()
  const map = new Map()
  for (const n of index.notes) {
    try {
      const raw = await fsp.readFile(abs(n.rel), 'utf8')
      const re = /\[\[([^\]|#]+)/g
      let m
      while ((m = re.exec(raw))) {
        const key = m[1].trim().replace(MD, '').toLowerCase()
        if (!key) continue
        if (!map.has(key)) map.set(key, [])
        const list = map.get(key)
        if (!list.includes(n.rel)) list.push(n.rel)
      }
    } catch {
      /* ignorar */
    }
  }
  linkCache = map
  return map
}

// Búsqueda literal con ripgrep. No crea un índice de contenido en memoria:
// devuelve coincidencias con línea y columna, como el buscador de Neovim.
function textSearch(query) {
  const q = String(query || '').trim()
  if (q.length < 2) return Promise.resolve([])
  if (q.length > 240) return Promise.reject(new Error('La búsqueda es demasiado larga'))

  return new Promise((resolve, reject) => {
    const args = [
      '--json',
      '--fixed-strings',
      '--ignore-case',
      '--no-ignore',
      '--glob',
      '*.md',
      '--glob',
      '!.obsidian/**',
      '--glob',
      '!.trash/**',
      '--glob',
      '!.stversions/**',
      '--glob',
      '!node_modules/**',
      '--',
      q,
      '.',
    ]
    let child
    try {
      child = spawn('rg', args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (error) {
      reject(error)
      return
    }

    const hits = []
    let buffer = ''
    let stderr = ''
    let settled = false
    let limited = false
    const finish = (fn, value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      fn(value)
    }
    const addLine = (line) => {
      if (!line || hits.length >= 120) return
      let event
      try {
        event = JSON.parse(line)
      } catch {
        return
      }
      if (event.type !== 'match') return
      const data = event.data
      const rawRel = data.path?.text || ''
      const full = path.resolve(ROOT, rawRel)
      if (!inside(full)) return
      const rel = norm(relOf(full))
      if (!rel || !MD.test(rel)) return
      const text = String(data.lines?.text || '').replace(/\r?\n$/, '')
      const at = text.toLowerCase().indexOf(q.toLowerCase())
      const start = Math.max(0, at === -1 ? 0 : at - 70)
      const end = Math.min(text.length, at === -1 ? 260 : at + q.length + 130)
      const first = data.submatches?.[0]
      hits.push({
        rel,
        name: baseName(rel),
        dir: path.dirname(rel) === '.' ? '.' : path.dirname(rel).split(path.sep).join('/'),
        line: Number(data.line_number) || 1,
        column: Number(first?.start) + 1 || 1,
        snippet: `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`,
      })
      if (hits.length >= 120) {
        limited = true
        child.kill()
      }
    }
    const timer = setTimeout(() => {
      child.kill()
      finish(reject, new Error('ripgrep tardó demasiado en responder'))
    }, 10000)

    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''
      for (const line of lines) addLine(line)
    })
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8')
    })
    child.on('error', (error) => {
      const message =
        error?.code === 'ENOENT'
          ? 'No se encontró ripgrep (rg) en el sistema'
          : error?.message || 'No se pudo ejecutar ripgrep'
      finish(reject, new Error(message))
    })
    child.on('close', (code) => {
      if (buffer) addLine(buffer)
      if (code === 0 || code === 1 || limited) finish(resolve, hits)
      else finish(reject, new Error(stderr.trim() || `ripgrep terminó con código ${code}`))
    })
  })
}

function literalRegex(query) {
  return new RegExp(String(query).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu')
}

async function replacePreview(query, replacement = '') {
  const q = String(query || '').trim()
  const next = String(replacement ?? '')
  if (q.length < 2) return []
  if (q.length > 240) throw new Error('La búsqueda es demasiado larga')
  if (next.length > 10_000) throw new Error('El reemplazo es demasiado largo')
  const index = await walkIndex()
  const files = []
  for (const note of index.notes) {
    let raw
    try {
      raw = await fsp.readFile(abs(note.rel), 'utf8')
    } catch {
      continue
    }
    const matches = raw.match(literalRegex(q))
    if (!matches?.length) continue
    const changes = []
    const lines = raw.split(/\r?\n/)
    for (let line = 0; line < lines.length && changes.length < 12; line += 1) {
      if (!literalRegex(q).test(lines[line])) continue
      changes.push({
        line: line + 1,
        before: lines[line].slice(0, 320),
        after: lines[line].replace(literalRegex(q), () => next).slice(0, 320),
      })
    }
    files.push({
      rel: note.rel,
      name: note.name,
      dir: note.dir,
      count: matches.length,
      changes,
      truncated: changes.length < lines.filter((value) => literalRegex(q).test(value)).length,
    })
    if (files.length >= 100) break
  }
  return files
}

let replaceRunning = false

async function replaceText(query, replacement = '', selected = []) {
  if (replaceRunning) throw new Error('Ya hay un reemplazo global en curso.')
  const q = String(query || '').trim()
  const next = String(replacement ?? '')
  if (q.length < 2) throw new Error('Escribe al menos dos caracteres.')
  if (q.length > 240) throw new Error('La búsqueda es demasiado larga')
  if (next.length > 10_000) throw new Error('El reemplazo es demasiado largo')
  const rels = [...new Set((selected || []).map(norm))].slice(0, 100)
  if (!rels.length) throw new Error('Selecciona al menos una nota.')

  replaceRunning = true
  const originals = []
  try {
    let replacements = 0
    for (const rel of rels) {
      if (!MD.test(rel)) throw new Error(`No es una nota Markdown: ${rel}`)
      if (SKIP.has(rel.split('/')[0])) throw new Error(`No se puede reemplazar dentro de: ${rel}`)
      const absolute = abs(rel)
      if (!inside(absolute)) throw new Error(`Ruta fuera del vault: ${rel}`)
      const stat = await fsp.lstat(absolute)
      const real = await fsp.realpath(absolute)
      if (!stat.isFile() || stat.isSymbolicLink() || !inside(real)) {
        throw new Error(`La ruta no corresponde a una nota válida: ${rel}`)
      }
      const raw = await fsp.readFile(absolute, 'utf8')
      const matches = raw.match(literalRegex(q))
      if (!matches?.length) continue
      originals.push({ rel, absolute, raw })
      await writeAtomic(absolute, raw.replace(literalRegex(q), () => next))
      replacements += matches.length
      await update(rel)
    }
    return { ok: true, files: originals.length, replacements }
  } catch (error) {
    for (const item of originals.reverse()) {
      try {
        await writeAtomic(item.absolute, item.raw)
        await update(item.rel)
      } catch {
        /* el error original conserva prioridad */
      }
    }
    throw error
  } finally {
    replaceRunning = false
  }
}

/* ------------------------------------------------------------------ */
/* Rutas: carpetas y archivos para el segundo modo del buscador        */
/* ------------------------------------------------------------------ */

const fold = (s = '') =>
  String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

// 0 nombre exacto, 1 empieza el nombre, 2 empieza una palabra, 3 nombre
// contiene, 4 solo coincide la ruta. -1 no coincide.
function pathScore(name, rel, q) {
  const n = fold(name)
  const p = fold(rel)
  if (n === q) return 0
  if (n.startsWith(q)) return 1
  if (n.split(/[\s._-]+/).some((word) => word.startsWith(q))) return 2
  if (n.includes(q)) return 3
  if (p.includes(q)) return 4
  return -1
}

async function paths(query) {
  const q = fold(String(query || '').trim())
  const index = await walkIndex()
  const folders = index.folders.filter((f) => f.rel !== '.')
  const files = index.images.filter((m) => m.kind !== 'video')

  // Sin consulta: las carpetas de la raíz como punto de partida.
  if (!q) {
    return {
      folders: folders
        .filter((f) => f.parent === '.')
        .sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }))
        .slice(0, 60)
        .map((f) => ({ rel: f.rel, name: f.name, parent: f.parent, count: f.count })),
      files: [],
    }
  }

  const rank = (list, scoreOf) =>
    list
      .map((item) => ({ item, score: scoreOf(item) }))
      .filter((row) => row.score >= 0)
      .sort(
        (a, b) =>
          a.score - b.score ||
          a.item.rel.length - b.item.rel.length ||
          a.item.name.localeCompare(b.item.name, 'es', { numeric: true })
      )

  return {
    folders: rank(folders, (f) => pathScore(f.name, f.rel, q))
      .slice(0, 40)
      .map(({ item: f }) => ({ rel: f.rel, name: f.name, parent: f.parent, count: f.count })),
    files: rank(files, (m) => pathScore(m.name, m.rel, q))
      .slice(0, 40)
      .map(({ item: m }) => ({
        rel: m.rel,
        name: m.name,
        kind: m.kind,
        dir: m.dir,
        mtimeMs: m.mtimeMs,
        size: m.size,
      })),
  }
}

// Selector ligero para acciones sobre notas (paleta de comandos). Busca por
// nombre y ruta sin leer el contenido de cada archivo; vacío devuelve recientes.
async function notePaths(query) {
  const q = fold(String(query || '').trim())
  const index = await walkIndex()
  const notes = index.notes

  const selected = q
    ? notes
        .map((item) => ({ item, score: pathScore(item.name, item.rel, q) }))
        .filter((row) => row.score >= 0)
        .sort(
          (a, b) =>
            a.score - b.score ||
            a.item.rel.length - b.item.rel.length ||
            a.item.name.localeCompare(b.item.name, 'es', { numeric: true })
        )
        .map((row) => row.item)
    : [...notes].sort((a, b) => b.mtimeMs - a.mtimeMs)

  return selected.slice(0, 80).map((item) => ({
    rel: item.rel,
    name: item.name,
    dir: item.dir,
    mtimeMs: item.mtimeMs,
    size: item.size,
  }))
}

// Resuelve vínculos dinámicos de carpetas sin modificar las notas. Una carpeta
// incluye toda su rama; el resultado siempre refleja el índice actual del vault.
async function notesInFolders(input) {
  const folders = [...new Set(Array.isArray(input) ? input : [])]
    .map((item) => norm(String(item || '')))
    .filter((item) => item === '.' || (item && !item.startsWith('..')))
    .slice(0, 200)
  if (!folders.length) return []
  const index = await walkIndex()
  return index.notes
    .filter((note) =>
      folders.some((folder) => folder === '.' || note.dir === folder || note.dir.startsWith(`${folder}/`)),
    )
    .slice(0, 5000)
    .map((note) => ({
      rel: note.rel,
      name: note.name,
      dir: note.dir,
      mtimeMs: note.mtimeMs,
      size: note.size,
    }))
}

function parseTasks(raw) {
  const lines = raw.split(/\r?\n/)
  const tasks = []
  const seen = new Map()
  let fence = 0
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const fenceMark = /^\s*(`{3,})/.exec(line)
    if (fenceMark) {
      const ticks = fenceMark[1].length
      if (fence === 0) fence = ticks
      else if (ticks >= fence) fence = 0
      continue
    }
    if (fence) continue
    const m = /^(\s*)[-*]\s+\[([ xX])\]\s+(.*)$/.exec(line)
    if (!m) continue
    let text = m[3]
    const fields = {}
    text = text.replace(/\[([^\]:]+)::\s*([^\]]*)\]/g, (_, key, value) => {
      fields[key.trim().toLowerCase()] = value.trim()
      return ''
    })
    text = text.replace(/\s+/g, ' ').trim()
    const fecha = fields.fecha && /^\d{4}-\d{2}-\d{2}$/.test(fields.fecha) ? fields.fecha : null
    const prioridad = (fields.prioridad || 'media').toLowerCase()
    // Identidad estable: el texto sin la casilla. El número final separa duplicados.
    const base = crypto.createHash('sha1').update(text.toLowerCase()).digest('hex').slice(0, 16)
    const n = seen.get(base) || 0
    seen.set(base, n + 1)
    tasks.push({
      id: `${base}-${n}`,
      line: i + 1,
      done: m[2].toLowerCase() === 'x',
      text,
      materia: fields.materia || 'General',
      fecha,
      fechaTexto: fields.fecha || null,
      prioridad,
      tipo: fields.tipo || 'Tarea',
    })
  }
  return tasks
}

async function tasksFile() {
  const index = await walkIndex()
  const found =
    index.notes.find((n) => n.rel === TASKS_FILE) ||
    index.notes.find((n) => n.dir === '.' && /^tareas/i.test(n.name))
  if (!found) return null
  return found.rel
}

async function tasks() {
  const rel = await tasksFile()
  if (!rel) return { rel: null, tasks: [], mtimeMs: 0 }
  const absolute = abs(rel)
  const raw = await fsp.readFile(absolute, 'utf8')
  const st = await fsp.stat(absolute)
  const state = await readTaskState()
  const list = parseTasks(raw)
  for (const task of list) {
    task.doneAt = task.done ? state.completed[task.id] || null : null
  }
  return { rel, tasks: list, mtimeMs: st.mtimeMs }
}

/* ------------------------------------------------------------------ */
/* Estado de tareas completadas                                        */
/* ------------------------------------------------------------------ */

function emptyTaskState() {
  return { version: 1, completed: {}, removed: [] }
}

async function readTaskState() {
  for (const rel of [TASK_STATE, LEGACY_TASK_STATE]) {
    try {
      const raw = await fsp.readFile(abs(rel), 'utf8')
      const parsed = JSON.parse(raw)
      return {
        version: 1,
        completed:
          parsed && typeof parsed.completed === 'object' && parsed.completed ? parsed.completed : {},
        removed: Array.isArray(parsed?.removed) ? parsed.removed : [],
      }
    } catch {
      /* prueba con el nombre anterior */
    }
  }
  return emptyTaskState()
}

async function writeTaskState(state) {
  const absolute = abs(TASK_STATE)
  await fsp.mkdir(path.dirname(absolute), { recursive: true })
  await writeAtomic(absolute, `${JSON.stringify(state, null, 2)}\n`)
}

// Sella las tareas hechas sin fecha y borra las que llevan más de 24 h hechas.
// No toca la nota salvo para quitar esas líneas.
async function sweepTasks({ now = Date.now() } = {}) {
  const rel = await tasksFile()
  if (!rel) return { removed: 0, changed: false, retry: false }
  const absolute = abs(rel)
  let st
  let raw
  try {
    st = await fsp.stat(absolute)
    raw = await fsp.readFile(absolute, 'utf8')
  } catch {
    return { removed: 0, changed: false, retry: false }
  }

  const parsed = parseTasks(raw)
  const state = await readTaskState()
  let stateDirty = false

  // Primera vez que se ve una tarea hecha: se sella. Si la nota no se toca desde
  // hace más de 24 h, se usa su fecha de modificación como tope.
  const stamp = new Date(Math.min(now, st.mtimeMs)).toISOString()
  for (const task of parsed) {
    if (task.done && !state.completed[task.id]) {
      state.completed[task.id] = stamp
      stateDirty = true
    }
  }

  const doneIds = new Set(parsed.filter((task) => task.done).map((task) => task.id))
  for (const id of Object.keys(state.completed)) {
    if (!doneIds.has(id)) {
      delete state.completed[id]
      stateDirty = true
    }
  }

  const expired = parsed.filter((task) => {
    if (!task.done) return false
    const at = Date.parse(state.completed[task.id] || '')
    return Number.isFinite(at) && at + RETENTION_MS <= now
  })

  if (!expired.length) {
    if (stateDirty) await writeTaskState(state)
    return { removed: 0, changed: stateDirty, retry: false }
  }

  // Si Obsidian tocó la nota mientras se leía, se deja para el siguiente pase.
  const check = await fsp.stat(absolute)
  if (check.mtimeMs !== st.mtimeMs) return { removed: 0, changed: false, retry: true }

  const doomed = new Set(expired.map((task) => task.line))
  const lines = raw.split(/\r?\n/)
  const removed = []
  const kept = []
  lines.forEach((line, index) => {
    if (doomed.has(index + 1)) removed.push(line)
    else kept.push(line)
  })

  await writeAtomic(absolute, kept.join('\n'))

  const at = new Date(now).toISOString()
  for (const task of expired) delete state.completed[task.id]
  state.removed = [...state.removed, ...removed.map((line) => ({ at, line }))].slice(-120)
  await writeTaskState(state)
  await update(rel)
  return { removed: removed.length, changed: true, retry: false }
}

async function writeAtomic(absolute, content) {
  const tmp = `${absolute}.aether-${Date.now()}.tmp`
  await fsp.writeFile(tmp, content, 'utf8')
  await fsp.rename(tmp, absolute)
}

function taskLine(task) {
  const clean = (v) => String(v || '').replace(/[\[\]\r\n]/g, ' ').replace(/\s+/g, ' ').trim()
  const fecha = task.fecha && /^\d{4}-\d{2}-\d{2}$/.test(task.fecha) ? task.fecha : 'Sin fecha actualmente'
  return `- [ ] ${clean(task.text)} [materia:: ${clean(task.materia) || 'General'}] [fecha:: ${fecha}] [prioridad:: ${clean(task.prioridad) || 'Media'}] [tipo:: ${clean(task.tipo) || 'Tarea'}]`
}

async function addTask(task) {
  const rel = (await tasksFile()) || TASKS_FILE
  const absolute = abs(rel)
  let raw = ''
  try {
    raw = await fsp.readFile(absolute, 'utf8')
  } catch {
    raw = '# Tareas\n\n## Base de Datos de Tareas\n\n'
  }
  const lines = raw.split(/\r?\n/)
  const heading = lines.findIndex((l) => /^##\s+Base de Datos de Tareas/i.test(l))
  let insertAt
  if (heading === -1) {
    insertAt = lines.length
    while (insertAt > 0 && lines[insertAt - 1].trim() === '') insertAt--
    lines.splice(insertAt, 0, '', '## Base de Datos de Tareas', '')
    insertAt = lines.length
  } else {
    insertAt = heading + 1
    for (let i = heading + 1; i < lines.length; i++) {
      if (/^#{1,3}\s+/.test(lines[i]) && i > heading + 1) break
      if (/^\s*[-*]\s+\[[ xX]\]/.test(lines[i])) insertAt = i + 1
    }
  }
  lines.splice(insertAt, 0, taskLine(task))
  await writeAtomic(absolute, lines.join('\n'))
  await update(rel)
  return tasks()
}

async function toggleTask(line, done, expect) {
  const rel = await tasksFile()
  if (!rel) throw new Error('No existe Tareas.md')
  const absolute = abs(rel)
  const raw = await fsp.readFile(absolute, 'utf8')
  const lines = raw.split(/\r?\n/)
  const i = Number(line) - 1
  const current = lines[i]
  if (!current || !/^\s*[-*]\s+\[[ xX]\]/.test(current)) throw new Error('La línea ya no es una tarea')
  if (expect != null) {
    const parsed = parseTasks(raw).find((task) => task.line === i + 1)
    if (parsed && parsed.text !== String(expect).trim()) {
      throw new Error('La tarea cambió en la nota; vuelve a intentarlo')
    }
  }
  lines[i] = done ? current.replace(/\[ \]/, '[x]') : current.replace(/\[[xX]\]/, '[ ]')
  await writeAtomic(absolute, lines.join('\n'))
  await update(rel)
  await sweepTasks()
  return tasks()
}

const cleanField = (value) =>
  String(value || '')
    .replace(/[\[\]\r\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const cap = (value) => {
  const text = cleanField(value)
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : ''
}

// Reescribe una línea de tarea conservando la casilla, el guion y los campos
// que no se editan. Los campos se quedan en el orden que ya tenían.
function rewriteTaskLine(line, patch = {}) {
  const m = /^(\s*[-*]\s+\[[ xX]\]\s+)(.*)$/.exec(line)
  if (!m) return null
  const prefix = m[1]
  const body = m[2]
  const fields = []
  body.replace(/\[([^\]:]+)::\s*([^\]]*)\]/g, (raw, key, value) => {
    fields.push({ key: key.trim(), value: value.trim(), raw })
    return raw
  })
  const currentText = body
    .replace(/\[([^\]:]+)::\s*([^\]]*)\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const text = patch.text != null ? cleanField(patch.text) : currentText
  if (!text) throw new Error('La tarea necesita un nombre')

  const updates = new Map()
  if (patch.materia !== undefined) updates.set('materia', cleanField(patch.materia) || 'General')
  if (patch.fecha !== undefined) {
    updates.set(
      'fecha',
      /^\d{4}-\d{2}-\d{2}$/.test(String(patch.fecha)) ? patch.fecha : 'Sin fecha actualmente'
    )
  }
  if (patch.prioridad !== undefined) updates.set('prioridad', cap(patch.prioridad) || 'Media')
  if (patch.tipo !== undefined) updates.set('tipo', cleanField(patch.tipo) || 'Tarea')

  const present = new Set(fields.map((field) => field.key.toLowerCase()))
  const parts = fields.map((field) =>
    updates.has(field.key.toLowerCase())
      ? `[${field.key}:: ${updates.get(field.key.toLowerCase())}]`
      : field.raw
  )
  for (const [key, value] of updates) {
    if (!present.has(key)) parts.push(`[${key}:: ${value}]`)
  }
  return `${prefix}${text}${parts.length ? ` ${parts.join(' ')}` : ''}`
}

async function updateTask(line, patch = {}) {
  const rel = await tasksFile()
  if (!rel) throw new Error('No existe Tareas.md')
  const absolute = abs(rel)
  const raw = await fsp.readFile(absolute, 'utf8')
  const lines = raw.split(/\r?\n/)
  const i = Number(line) - 1
  const current = lines[i]
  if (!current || !/^\s*[-*]\s+\[[ xX]\]/.test(current)) throw new Error('La línea ya no es una tarea')

  const before = parseTasks(raw).find((task) => task.line === i + 1)
  if (patch.expect != null && before && before.text !== String(patch.expect).trim()) {
    throw new Error('La tarea cambió en la nota; vuelve a intentarlo')
  }

  const next = rewriteTaskLine(current, patch)
  if (!next) throw new Error('No se pudo leer la tarea')
  lines[i] = next
  const nextRaw = lines.join('\n')
  await writeAtomic(absolute, nextRaw)

  // El reloj de 24 h se conserva aunque se edite el texto o los campos.
  if (before) {
    const after = parseTasks(nextRaw).find((task) => task.line === i + 1)
    if (after && after.id !== before.id) {
      const state = await readTaskState()
      if (state.completed[before.id]) {
        state.completed[after.id] = state.completed[before.id]
        delete state.completed[before.id]
        await writeTaskState(state)
      }
    }
  }

  await update(rel)
  return tasks()
}

async function removeTaskMateria(materia) {
  const target = cleanField(materia)
  if (!target || target === 'General') throw new Error('No se puede eliminar la materia General')

  const rel = await tasksFile()
  if (!rel) throw new Error('No existe Tareas.md')
  const absolute = abs(rel)
  const raw = await fsp.readFile(absolute, 'utf8')
  const lines = raw.split(/\r?\n/)
  const matching = parseTasks(raw).filter((task) => task.materia === target)

  if (!matching.length) return { ...(await tasks()), updated: 0 }

  for (const task of matching) {
    const i = task.line - 1
    const next = rewriteTaskLine(lines[i], { materia: 'General' })
    if (!next) throw new Error('No se pudo leer una tarea de la materia')
    lines[i] = next
  }

  await writeAtomic(absolute, lines.join('\n'))
  await update(rel)
  return { ...(await tasks()), updated: matching.length }
}

async function overview(sections = []) {
  const index = await walkIndex()
  const t = await tasks()
  const today = new Date()
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const todayIso = iso(today)
  const plus = (n) => {
    const d = new Date(today)
    d.setDate(d.getDate() + n)
    return iso(d)
  }

  const pending = t.tasks.filter((x) => !x.done)
  const overdue = pending.filter((x) => x.fecha && x.fecha < todayIso)
  const dueToday = pending.filter((x) => x.fecha === todayIso)
  const next7 = pending.filter((x) => x.fecha && x.fecha > todayIso && x.fecha <= plus(7))
  const noDate = pending.filter((x) => !x.fecha)

  const counts = {}
  for (const s of sections) {
    const found = index.folders.find((f) => f.rel === norm(s.path))
    counts[s.id] = { count: found?.count ?? 0, mtimeMs: found?.mtimeMs ?? 0 }
  }

  const skipRecent = new Set(['Home.md', 'Tareas.md', 'Tareas_Escuela.md'])
  const recent = index.notes
    .filter((n) => !skipRecent.has(n.rel) && n.dir !== '99 Meta' && !n.rel.startsWith('99 Meta/') && !n.rel.startsWith('_assets/'))
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
    .slice(0, 8)
    .map((n) => ({ rel: n.rel, name: n.name, dir: n.dir, mtimeMs: n.mtimeMs }))

  const inbox = await inboxNotes()

  return {
    root: await rootInfo(),
    totalNotes: index.total,
    tasks: {
      rel: t.rel,
      all: t.tasks,
      pending: pending.length,
      overdue: overdue.length,
      today: dueToday.length,
      next7: next7.length,
      noDate: noDate.length,
      done: t.tasks.filter((x) => x.done).length,
    },
    counts,
    inbox: inbox.length,
    recent,
    covers: await coverMap(),
    assets: await assetMap(),
    today: todayIso,
  }
}

async function assetMap() {
  const index = await walkIndex()
  const images = {}
  const notes = {}
  for (const img of index.images) {
    // Los PDF no son imágenes embebibles; solo alimentan el explorador.
    if (img.kind === 'pdf') continue
    const key = img.name.toLowerCase()
    if (!images[key]) images[key] = img.rel
  }
  for (const n of index.notes) {
    const key = n.name.toLowerCase()
    if (!notes[key]) notes[key] = n.rel
    notes[n.rel.toLowerCase()] = n.rel
  }
  return { images, notes }
}

async function inboxNotes() {
  const index = await walkIndex()
  const list = index.notes
    .filter((n) => (n.dir === '.' && n.rel !== 'Home.md' && n.rel !== TASKS_FILE) || n.dir === INBOX_DIR)
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
  return Promise.all(
    list.map(async (n) => {
      const meta = await readNoteMeta(n)
      return {
        rel: n.rel,
        name: n.name,
        dir: n.dir,
        title: meta.title,
        tags: meta.tags,
        excerpt: meta.excerpt,
        pending: meta.pending || 0,
        hasFrontmatter: Boolean(meta.hasFrontmatter),
        source: n.dir === '.' ? 'Raíz del vault' : INBOX_DIR,
        mtimeMs: n.mtimeMs,
        size: n.size,
      }
    })
  )
}

async function saveNote(rel, content) {
  const absolute = abs(rel)
  const backup = `${absolute}.bak-aether`
  try {
    await fsp.copyFile(absolute, backup)
  } catch {
    /* nota nueva */
  }
  await writeAtomic(absolute, content)
  await update(norm(rel))
  return { ok: true, rel: norm(rel) }
}

/* ------------------------------------------------------------------ */
/* PlantUML                                                           */
/* ------------------------------------------------------------------ */

const DEFAULT_PLANTUML_JAR = path.join(os.homedir(), '.local/bin/plantuml.jar')

function expandHome(value) {
  const text = String(value || '')
  if (!text) return ''
  return text === '~' ? os.homedir() : text.replace(/^~(?=\/)/, os.homedir())
}

// Reutiliza la configuración del plugin de Obsidian; aether.json puede pisarla.
function plantumlSettings() {
  const cfg = readConfigFile().plantuml || {}
  let plugin = {}
  try {
    plugin = JSON.parse(fs.readFileSync(abs('.obsidian/plugins/obsidian-plantuml/data.json'), 'utf8')) || {}
  } catch {
    /* plugin no instalado */
  }
  const processor =
    String(cfg.processor || plugin.defaultProcessor || 'png').toLowerCase() === 'svg' ? 'svg' : 'png'
  return {
    processor,
    jar: expandHome(cfg.jar) || expandHome(plugin.localJar) || DEFAULT_PLANTUML_JAR,
    java: expandHome(cfg.java) || expandHome(plugin.javaPath) || 'java',
    dot: expandHome(cfg.dot) || expandHome(plugin.dotPath) || 'dot',
    server: String(cfg.server ?? plugin.server_url ?? '').trim().replace(/\/+$/, ''),
  }
}

function wrapPlantuml(source) {
  const text = String(source || '').trim()
  if (!text) throw new Error('El diagrama PlantUML está vacío')
  return /@start\w+/i.test(text) ? text : `@startuml\n${text}\n@enduml`
}

function runProcess(command, args, input, timeoutMs) {
  return new Promise((resolve, reject) => {
    let child
    try {
      child = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'] })
    } catch (error) {
      reject(error)
      return
    }
    const out = []
    let err = ''
    let settled = false
    const finish = (fn, value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      fn(value)
    }
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL')
      } catch {
        /* ya terminó */
      }
      finish(reject, new Error('PlantUML tardó demasiado en responder'))
    }, timeoutMs)
    child.stdout.on('data', (data) => out.push(data))
    child.stderr.on('data', (data) => {
      err += data.toString()
    })
    child.on('error', (error) => finish(reject, error))
    child.on('close', (code) => {
      if (code === 0 && out.length) finish(resolve, Buffer.concat(out))
      else finish(reject, new Error(err.trim() || `PlantUML terminó con código ${code}`))
    })
    child.stdin.on('error', () => {})
    child.stdin.end(input)
  })
}

// Codificación propia de PlantUML: deflate + base64 con su alfabeto.
function encodePlantuml(text) {
  const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_'
  const data = zlib.deflateRawSync(Buffer.from(text, 'utf8'))
  let out = ''
  for (let i = 0; i < data.length; i += 3) {
    const b1 = data[i]
    const b2 = data[i + 1]
    const b3 = data[i + 2]
    out += alphabet[b1 >> 2]
    out += alphabet[((b1 & 0x3) << 4) | ((b2 ?? 0) >> 4)]
    if (b2 === undefined) break
    out += alphabet[((b2 & 0xf) << 2) | ((b3 ?? 0) >> 6)]
    if (b3 === undefined) break
    out += alphabet[b3 & 0x3f]
  }
  return out
}

function toDataUrl(buffer, processor) {
  const mime = processor === 'svg' ? 'image/svg+xml' : 'image/png'
  return `data:${mime};base64,${buffer.toString('base64')}`
}

async function renderPlantuml(source) {
  const settings = plantumlSettings()
  const text = wrapPlantuml(source)

  if (settings.jar && fs.existsSync(settings.jar)) {
    const args = ['-Djava.awt.headless=true', '-jar', settings.jar, '-charset', 'utf-8']
    if (settings.dot) args.push('-graphvizdot', settings.dot)
    args.push(`-t${settings.processor}`, '-pipe')
    const out = await runProcess(settings.java, args, text, 30000)
    return toDataUrl(out, settings.processor)
  }

  if (settings.server) {
    const url = `${settings.server}/${settings.processor}/${encodePlantuml(text)}`
    const response = await fetch(url, { signal: AbortSignal.timeout(30000) })
    if (!response.ok) throw new Error(`el servidor PlantUML respondió ${response.status}`)
    return toDataUrl(Buffer.from(await response.arrayBuffer()), settings.processor)
  }

  throw new Error(`falta plantuml.jar (${DEFAULT_PLANTUML_JAR})`)
}

const plantumlCache = new Map()
let plantumlQueue = Promise.resolve()

// Un solo Java a la vez; los diagramas repetidos se reutilizan de la caché.
function plantuml(source) {
  const text = String(source || '')
  if (!text.trim()) return Promise.reject(new Error('El diagrama PlantUML está vacío'))
  const key = crypto.createHash('sha1').update(text).digest('hex')
  const cached = plantumlCache.get(key)
  if (cached) return cached

  const job = plantumlQueue.then(() => renderPlantuml(text))
  plantumlQueue = job.catch(() => {})
  const result = job.then((dataUrl) => {
    if (plantumlCache.size >= 80) plantumlCache.delete(plantumlCache.keys().next().value)
    return { dataUrl }
  })
  plantumlCache.set(key, result)
  result.catch(() => {
    if (plantumlCache.get(key) === result) plantumlCache.delete(key)
  })
  return result
}

module.exports = {
  ROOT,
  abs,
  invalidate,
  update,
  rootInfo,
  list,
  note,
  textSearch,
  replacePreview,
  replaceText,
  paths,
  notePaths,
  notesInFolders,
  tasks,
  addTask,
  toggleTask,
  updateTask,
  removeTaskMateria,
  sweepTasks,
  overview,
  inboxNotes,
  saveNote,
  coverMap,
  assetMap,
  plantuml,
}
