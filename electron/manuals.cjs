const fs = require('node:fs')
const path = require('node:path')
const { createHash, randomUUID } = require('node:crypto')
const yaml = require('js-yaml')
const vault = require('./vault.cjs')
const { trashFile } = require('./command-actions.cjs')

const FOLDER = '_assets/aether/manuales'
const INITIALIZED = '.aether-manuals-initialized'

function directory(create = false) {
  let dir = fs.realpathSync(vault.ROOT)
  if (!fs.statSync(path.join(dir, '.obsidian')).isDirectory()) {
    throw new Error('La ruta no es un vault de Obsidian.')
  }
  for (const part of FOLDER.split('/')) {
    dir = path.join(dir, part)
    if (create) {
      try {
        fs.mkdirSync(dir)
      } catch (error) {
        if (error.code !== 'EEXIST') throw error
      }
    }
    if (!fs.lstatSync(dir).isDirectory()) {
      throw new Error('La carpeta de manuales debe estar dentro del vault y no puede ser un enlace.')
    }
  }
  return dir
}

const validName = (name) => typeof name === 'string' && /^[^./\\\0][^/\\\0]*\.md$/i.test(name)

function read(dir, id) {
  if (!validName(id)) throw new Error('Nombre de archivo de manual no válido.')
  const file = fs.openSync(
    path.join(dir, id),
    fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK,
  )
  let raw
  let stat
  try {
    stat = fs.fstatSync(file)
    if (!stat.isFile()) throw new Error('El manual debe ser un archivo Markdown.')
    raw = fs.readFileSync(file, 'utf8')
  } finally {
    fs.closeSync(file)
  }
  const match = /^---[ \t]*\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m.exec(raw)
  const header = match?.index === 0 ? match[0] : ''
  let metadata = {}
  if (header) {
    try {
      metadata = yaml.load(match[1], { schema: yaml.CORE_SCHEMA }) ?? {}
      if (typeof metadata !== 'object' || Array.isArray(metadata)) metadata = null
    } catch {
      metadata = null
    }
  }
  return {
    header,
    metadata,
    mode: stat.mode & 0o777,
    entry: {
      id,
      title: typeof metadata?.title === 'string' && metadata.title.trim()
        ? metadata.title : id.slice(0, -3),
      body: raw.slice(header.length),
      updatedAt: stat.mtimeMs,
      revision: createHash('sha256').update(raw).digest('hex'),
    },
  }
}

function entries(dir) {
  const list = []
  for (const file of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!file.isFile() || !validName(file.name)) continue
    try {
      list.push(read(dir, file.name).entry)
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'ELOOP') throw error
    }
  }
  return list.sort((a, b) => b.updatedAt - a.updatedAt || a.title.localeCompare(b.title, 'es'))
}

function content({ title, body }, metadata = { cssclasses: ['daily', 'oceano', 'medium-font'] }) {
  return `---\n${yaml.dump({ ...metadata, title }, { lineWidth: -1 })}---\n${body}`
}

function write(file, text, { checkUpdate, mode, updatedAt } = {}) {
  const temp = path.join(path.dirname(file), `.aether-${randomUUID()}.tmp`)
  const descriptor = fs.openSync(temp, 'wx', mode)
  try {
    try {
      fs.writeFileSync(descriptor, text, 'utf8')
      if (Number.isFinite(updatedAt)) fs.futimesSync(descriptor, updatedAt / 1000, updatedAt / 1000)
      fs.fsyncSync(descriptor)
    } finally {
      fs.closeSync(descriptor)
    }
    if (checkUpdate) {
      checkUpdate()
      fs.renameSync(temp, file)
    } else {
      fs.linkSync(temp, file) // Publica el archivo completo sin pisar un nombre existente.
    }
  } finally {
    fs.rmSync(temp, { force: true })
  }
}

function create(dir, draft, imported) {
  const base = draft.title.normalize('NFC')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').slice(0, 75)
    .replace(/^\.+|[. ]+$/g, '') || 'Manual'
  for (let index = 1; ; index++) {
    const id = `${base}${index === 1 ? '' : ` (${index})`}.md`
    if (imported?.has(id)) continue
    try {
      write(path.join(dir, id), content(draft), { updatedAt: imported ? draft.updatedAt : undefined })
      return id
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
      if (!imported) continue
      // Si una migración se interrumpió, reutiliza solo la copia idéntica.
      const existing = fs.lstatSync(path.join(dir, id))
      if (!existing.isFile()) continue
      const { entry } = read(dir, id)
      if (entry.title === draft.title && entry.body === draft.body) return id
    }
  }
}

function list({ legacy, defaults = [] } = {}) {
  const dir = directory(true)
  const marker = path.join(dir, INITIALIZED)
  const current = entries(dir)
  const markerStat = fs.lstatSync(marker, { throwIfNoEntry: false })
  if (markerStat && !markerStat.isFile()) throw new Error('El estado de los manuales no es válido.')
  const initial = !markerStat
  const seed = legacy ?? (initial && current.every((item) => defaults.some(
    ({ title, body }) => item.title === title && item.body === body,
  )) ? defaults : [])
  const imported = new Set()
  for (const draft of seed) {
    if (typeof draft?.title !== 'string' || !draft.title.trim() || typeof draft.body !== 'string') {
      throw new Error('Hay un manual anterior con datos inválidos. Se conserva la copia original.')
    }
    imported.add(create(dir, draft, imported))
  }
  if (initial) {
    try {
      fs.closeSync(fs.openSync(marker, 'wx'))
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
  }
  return imported.size ? entries(dir) : current
}

function currentManual(dir, id, revision) {
  const manual = read(dir, id)
  if (manual.entry.revision !== revision) {
    throw new Error('El manual cambió en el vault. Vuelve a abrirlo antes de modificarlo.')
  }
  return manual
}

function save({ id, revision, title, body } = {}) {
  if (typeof body !== 'string' || typeof title !== 'string' ||
      !title.trim() || title.length > 120 || /[\0\r\n]/.test(title)) {
    throw new Error('El manual necesita un título válido y contenido Markdown.')
  }
  const dir = directory(true)
  const draft = { title: title.trim(), body }
  if (id == null) return create(dir, draft)
  const { entry, header, metadata, mode } = currentManual(dir, id, revision)
  if (entry.title !== draft.title && metadata === null) {
    throw new Error('Corrige las propiedades YAML en Obsidian antes de cambiar el título.')
  }
  const separator = header && body && !header.endsWith('\n') ? '\n' : ''
  const text = entry.title === draft.title ? header + separator + body : content(draft, metadata)
  write(path.join(dir, id), text, { mode, checkUpdate: () => currentManual(dir, id, revision) })
  return id
}

function trash(id, revision) {
  currentManual(directory(), id, revision)
  return trashFile(`${FOLDER}/${id}`)
}

module.exports = { FOLDER, list, save, trash }
