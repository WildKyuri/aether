const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')

const execFileAsync = promisify(execFile)
const MAX_OUTPUT = 6 * 1024 * 1024
const MAX_REPOS = 500
const MAX_SCAN_DIRS = 12000
const IGNORED_DIRS = new Set([
  '.git',
  '.cache',
  '.Trash',
  'node_modules',
  'dist',
  'build',
  'target',
  'vendor',
  '__pycache__',
])
const remoteCache = new Map()
const COMMIT_PATTERN = /^[0-9a-f]{4,64}$/i

const cleanText = (value, max = 400) =>
  String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .trim()
    .slice(0, max)

const validCommit = (value, label = 'commit') => {
  const commit = String(value || '')
  if (!COMMIT_PATTERN.test(commit)) throw new Error(`El ${label} no es válido.`)
  return commit
}

const parseNameStatus = (output) =>
  String(output)
    .split('\n')
    .filter(Boolean)
    .slice(0, 3000)
    .map((line) => {
      const [code, ...parts] = line.split('\t')
      return {
        code,
        file: parts.at(-1) || '',
        previousFile: parts.length > 1 ? parts[0] : '',
      }
    })

const parsePorcelainStatus = (output) => {
  const entries = String(output).split('\0')
  const files = []
  for (let index = 0; index < entries.length && files.length < 2000; index += 1) {
    const entry = entries[index]
    if (!entry) continue
    const code = entry.slice(0, 2)
    const file = entry.slice(3)
    const renamed = code.includes('R') || code.includes('C')
    const previousFile = renamed ? entries[index + 1] || '' : ''
    if (renamed) index += 1
    files.push({
      code,
      file,
      previousFile,
      staged: code[0] !== ' ' && code[0] !== '?',
      unstaged: code[1] !== ' ',
    })
  }
  return files
}

function addedFileDiff(repoPath, rel) {
  const absolute = path.resolve(repoPath, rel)
  if (!inside(repoPath, absolute)) return ''
  let size = 0
  try {
    // No se siguen enlaces simbólicos: podrían apuntar fuera del repositorio.
    const stat = fs.lstatSync(absolute)
    if (!stat.isFile()) return ''
    size = stat.size
  } catch {
    return ''
  }
  const file = rel.replaceAll('\\', '/')
  const buffer = Buffer.allocUnsafe(Math.min(500_000, size))
  const descriptor = fs.openSync(absolute, 'r')
  try {
    fs.readSync(descriptor, buffer, 0, buffer.length, 0)
  } finally {
    fs.closeSync(descriptor)
  }
  const header = `diff --git a/${file} b/${file}\nnew file mode 100644\n--- /dev/null\n+++ b/${file}`
  if (buffer.includes(0)) return `${header}\nBinary files /dev/null and b/${file} differ`
  const content = buffer.toString('utf8')
  const lines = content.split('\n')
  if (lines.at(-1) === '') lines.pop()
  if (!lines.length) return `${header}\n@@ -0,0 +0,0 @@`
  return `${header}\n@@ -0,0 +1,${lines.length} @@\n${lines.map((line) => `+${line}`).join('\n')}`
}

function realDirectory(input) {
  if (typeof input !== 'string' || !input.trim()) throw new Error('La ruta no es válida.')
  const resolved = fs.realpathSync.native(path.resolve(input))
  if (!fs.statSync(resolved).isDirectory()) throw new Error('La ruta no es una carpeta.')
  return resolved
}

function inside(root, candidate) {
  const rel = path.relative(root, candidate)
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

function repoId(repoPath) {
  return crypto.createHash('sha256').update(repoPath).digest('hex').slice(0, 20)
}

function githubName(url) {
  const value = String(url || '').trim().replace(/\/+$/, '').replace(/\.git$/i, '')
  const match =
    value.match(/^git@github\.com:([^/]+\/[^/]+)$/i) ||
    value.match(/^ssh:\/\/git@github\.com\/([^/]+\/[^/]+)$/i) ||
    value.match(/^https?:\/\/github\.com\/([^/]+\/[^/]+)$/i)
  return match ? match[1] : ''
}

async function git(cwd, args, options = {}) {
  try {
    const result = await execFileAsync('git', args, {
      cwd,
      encoding: 'utf8',
      timeout: options.timeout || 12000,
      maxBuffer: options.maxBuffer || MAX_OUTPUT,
      windowsHide: true,
      env: {
        ...process.env,
        GIT_OPTIONAL_LOCKS: '0',
        LC_ALL: 'C.UTF-8',
      },
    })
    return result.stdout
  } catch (error) {
    const message = cleanText(error.stderr || error.message, 1200)
    throw new Error(message || 'Git no pudo completar la consulta.')
  }
}

function sanitizeStored(raw) {
  const roots = Array.isArray(raw?.roots)
    ? raw.roots.filter((item) => typeof item === 'string').slice(0, 100)
    : []
  const repositories = Array.isArray(raw?.repositories)
    ? raw.repositories
        .filter((item) => item && typeof item.path === 'string')
        .slice(0, MAX_REPOS)
        .map((item) => ({
          path: item.path,
          name: cleanText(item.name || path.basename(item.path), 100),
          manual: !!item.manual,
          identity: cleanText(item.identity, 200),
        }))
    : []
  const links = {}
  if (raw?.links && typeof raw.links === 'object') {
    for (const [repoPath, notes] of Object.entries(raw.links)) {
      if (typeof repoPath !== 'string' || !Array.isArray(notes)) continue
      links[repoPath] = [...new Set(notes.filter((note) => typeof note === 'string'))].slice(0, 200)
    }
  }
  const folders = {}
  if (raw?.folders && typeof raw.folders === 'object') {
    for (const [repoPath, paths] of Object.entries(raw.folders)) {
      if (typeof repoPath !== 'string' || !Array.isArray(paths)) continue
      folders[repoPath] = [...new Set(paths.filter((folder) => typeof folder === 'string'))].slice(0, 200)
    }
  }
  return {
    roots,
    repositories,
    links,
    folders,
    activeRepository: typeof raw?.activeRepository === 'string' ? raw.activeRepository : '',
  }
}

function createGitWorkspace({ readConfig, writeConfig, validateNote, validateFolder }) {
  const readState = () => sanitizeStored(readConfig().gitWorkspace)
  const saveState = (state) => {
    const clean = sanitizeStored(state)
    writeConfig({ gitWorkspace: clean })
    return clean
  }

  const existingDirectory = (value) => {
    try {
      return realDirectory(value)
    } catch {
      return null
    }
  }

  const hydrated = () => {
    const state = readState()
    const roots = [...new Set(state.roots.map(existingDirectory).filter(Boolean))]
    const repositories = []
    const seen = new Set()
    for (const item of state.repositories) {
      const repoPath = existingDirectory(item.path)
      if (!repoPath || seen.has(repoPath)) continue
      seen.add(repoPath)
      repositories.push({ ...item, path: repoPath, id: repoId(repoPath) })
    }
    return { ...state, roots, repositories }
  }

  const findRepo = (id) => {
    const state = hydrated()
    const repo = state.repositories.find((item) => item.id === id)
    if (!repo) throw new Error('El repositorio no está registrado en Git Workspace.')
    const authorized =
      repo.manual || state.roots.some((root) => inside(root, repo.path))
    if (!authorized) throw new Error('La ruta ya no pertenece a una carpeta autorizada.')
    return { state, repo }
  }

  async function resolveRepository(input) {
    const selected = realDirectory(input)
    const top = cleanText(await git(selected, ['rev-parse', '--show-toplevel']), 4096)
    return realDirectory(top)
  }

  async function repositoryIdentity(repoPath) {
    try {
      const common = cleanText(await git(repoPath, ['rev-parse', '--git-common-dir']), 4096)
      const directory = fs.realpathSync.native(path.resolve(repoPath, common))
      const stat = fs.statSync(directory)
      return `${stat.dev}:${stat.ino}`
    } catch {
      return ''
    }
  }

  async function scanRoot(rootInput) {
    const root = realDirectory(rootInput)
    const found = []
    const queue = [root]
    let cursor = 0
    let visited = 0
    while (cursor < queue.length && found.length < MAX_REPOS && visited < MAX_SCAN_DIRS) {
      const current = queue[cursor]
      cursor += 1
      visited += 1
      let entries
      try {
        entries = await fs.promises.readdir(current, { withFileTypes: true })
      } catch {
        continue
      }
      if (entries.some((entry) => entry.name === '.git')) {
        try {
          found.push(await resolveRepository(current))
        } catch {
          // Una carpeta .git incompleta no entra al catálogo.
        }
        continue
      }
      for (const entry of entries) {
        if (!entry.isDirectory() || entry.isSymbolicLink() || IGNORED_DIRS.has(entry.name)) continue
        queue.push(path.join(current, entry.name))
      }
    }
    return [...new Set(found)]
  }

  async function registerRepository(input, manual = true) {
    const repoPath = await resolveRepository(input)
    const identity = await repositoryIdentity(repoPath)
    const state = readState()
    const previous = state.repositories.find((item) => {
      const current = existingDirectory(item.path)
      return current === repoPath || (identity && item.identity === identity)
    })
    if (!previous) {
      state.repositories.push({
        path: repoPath,
        name: path.basename(repoPath),
        manual,
        identity,
      })
    } else {
      if (previous.path !== repoPath) {
        state.links[repoPath] = [
          ...new Set([...(state.links[repoPath] || []), ...(state.links[previous.path] || [])]),
        ]
        delete state.links[previous.path]
        state.folders[repoPath] = [
          ...new Set([...(state.folders[repoPath] || []), ...(state.folders[previous.path] || [])]),
        ]
        delete state.folders[previous.path]
        if (state.activeRepository === previous.path) state.activeRepository = repoPath
        previous.path = repoPath
        previous.name = path.basename(repoPath)
      }
      if (identity) previous.identity = identity
      if (manual && !previous.manual) previous.manual = true
    }
    state.activeRepository = repoPath
    saveState(state)
    return catalog()
  }

  async function addRoot(input) {
    const root = realDirectory(input)
    const state = readState()
    if (!state.roots.some((item) => existingDirectory(item) === root)) state.roots.push(root)
    const found = await scanRoot(root)
    for (const repoPath of found) {
      const identity = await repositoryIdentity(repoPath)
      const previous = state.repositories.find(
        (item) => existingDirectory(item.path) === repoPath || (identity && item.identity === identity),
      )
      if (!previous) {
        state.repositories.push({
          path: repoPath,
          name: path.basename(repoPath),
          manual: false,
          identity,
        })
      } else {
        if (previous.path !== repoPath) {
          state.links[repoPath] = [
            ...new Set([...(state.links[repoPath] || []), ...(state.links[previous.path] || [])]),
          ]
          delete state.links[previous.path]
          state.folders[repoPath] = [
            ...new Set([...(state.folders[repoPath] || []), ...(state.folders[previous.path] || [])]),
          ]
          delete state.folders[previous.path]
          if (state.activeRepository === previous.path) state.activeRepository = repoPath
          previous.path = repoPath
          previous.name = path.basename(repoPath)
        }
        if (identity) previous.identity = identity
      }
    }
    if (!state.activeRepository && found[0]) state.activeRepository = found[0]
    saveState(state)
    return { ...(await catalog()), discovered: found.length }
  }

  async function refreshRoot(rootInput) {
    const root = realDirectory(rootInput)
    const state = hydrated()
    if (!state.roots.includes(root)) throw new Error('La carpeta no está autorizada.')
    return addRoot(root)
  }

  async function catalog() {
    const state = hydrated()
    const repositories = []
    for (const item of state.repositories) {
      let remote = remoteCache.get(item.path)
      if (remote === undefined) {
        try {
          remote = cleanText(await git(item.path, ['remote', 'get-url', 'origin']), 2000)
        } catch {
          remote = ''
        }
        remoteCache.set(item.path, remote)
      }
      repositories.push({
        id: item.id,
        path: item.path,
        name: item.name || path.basename(item.path),
        manual: item.manual,
        remote,
        githubFullName: githubName(remote),
        linkedNotes: state.links[item.path] || [],
        linkedFolders: state.folders[item.path] || [],
      })
    }
    return {
      roots: state.roots,
      activeRepositoryId:
        state.repositories.find((item) => item.path === state.activeRepository)?.id || '',
      repositories,
    }
  }

  async function setActive(id) {
    const { state, repo } = findRepo(id)
    state.activeRepository = repo.path
    saveState(state)
    return { ok: true, id: repo.id }
  }

  async function status(id) {
    const { repo } = findRepo(id)
    const [branchRaw, statusRaw, worktreesRaw] = await Promise.all([
      git(repo.path, ['branch', '--show-current']),
      git(repo.path, ['status', '--porcelain=v1', '-z', '--untracked-files=all']),
      git(repo.path, ['worktree', 'list', '--porcelain']),
    ])
    let commitRaw = ''
    try {
      commitRaw = await git(repo.path, [
        'log',
        '-1',
        '--date=iso-strict',
        '--format=%H%x1f%h%x1f%an%x1f%aI%x1f%s',
      ])
    } catch {
      // Un repositorio sin commits sigue siendo válido.
    }
    const files = parsePorcelainStatus(statusRaw)
    const [hash = '', shortHash = '', author = '', date = '', subject = ''] = commitRaw.trim().split('\x1f')
    const allowed = hydrated()
    const worktrees = worktreesRaw
      .split(/\n\n+/)
      .map((block) => {
        const values = Object.fromEntries(
          block
            .split('\n')
            .map((line) => [line.split(' ')[0], line.slice(line.indexOf(' ') + 1)])
            .filter(([key]) => key),
        )
        const worktreePath = existingDirectory(values.worktree)
        if (!worktreePath) return null
        const authorized =
          repo.manual && worktreePath === repo.path ||
          allowed.roots.some((root) => inside(root, worktreePath)) ||
          allowed.repositories.some((item) => item.manual && item.path === worktreePath)
        if (!authorized) return null
        return {
          path: worktreePath,
          branch: (values.branch || '').replace(/^refs\/heads\//, '') || (values.detached ? 'detached' : ''),
          head: values.HEAD || '',
          bare: 'bare' in values,
        }
      })
      .filter(Boolean)
    return {
      id: repo.id,
      path: repo.path,
      branch: branchRaw.trim() || 'HEAD separado',
      clean: files.length === 0,
      files,
      worktrees,
      lastCommit: { hash, shortHash, author, date, subject },
      refreshedAt: Date.now(),
    }
  }

  async function history(id, limitInput = 250, optionsInput = {}) {
    const { repo } = findRepo(id)
    const limit = Math.min(500, Math.max(1, Number(limitInput) || 250))
    const skip = Math.min(10000, Math.max(0, Number(optionsInput?.skip) || 0))
    const ref = cleanText(optionsInput?.ref, 250)
    if (ref && (ref.startsWith('-') || /[\u0000-\u0020~^:?*[\]\\]/.test(ref))) {
      throw new Error('La rama no es válida.')
    }
    let output
    try {
      const args = [
        'log',
        '--graph',
        '--date=iso-strict',
        '--decorate=short',
        `--max-count=${limit}`,
        `--skip=${skip}`,
        '--pretty=format:%x1e%H%x1f%h%x1f%P%x1f%an%x1f%ae%x1f%aI%x1f%s%x1f%D',
      ]
      if (ref) args.push(ref)
      else args.splice(1, 0, '--all')
      output = await git(repo.path, args)
    } catch (error) {
      try {
        const count = Number((await git(repo.path, ['rev-list', '--all', '--count'])).trim())
        if (count === 0) return []
      } catch {
        // Conserva el error original de git log.
      }
      throw error
    }
    const commits = []
    for (const line of output.split('\n')) {
      const separator = line.indexOf('\x1e')
      if (separator < 0) continue
      const graph = line.slice(0, separator)
      const [hash, shortHash, parents, author, email, date, subject, refs] = line
        .slice(separator + 1)
        .split('\x1f')
      commits.push({
        hash,
        shortHash,
        parents: (parents || '').split(' ').filter(Boolean),
        author,
        email,
        date,
        subject,
        refs: refs || '',
        graph: graph.slice(0, 80),
      })
    }
    return commits
  }

  async function branches(id) {
    const { repo } = findRepo(id)
    const output = await git(repo.path, [
      'for-each-ref',
      '--format=%(refname)%09%(refname:short)%09%(*objectname)%09%(objectname)',
      'refs/heads',
      'refs/remotes',
      'refs/tags',
    ])
    return output
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const [full = '', name = '', peeled = '', object = ''] = line.split('\t')
        return {
          name,
          hash: peeled || object,
          kind: full.startsWith('refs/tags/')
            ? 'tag'
            : full.startsWith('refs/remotes/')
              ? 'remote'
              : 'branch',
        }
      })
      .filter((item) => item.name && item.name !== 'origin/HEAD')
  }

  async function changes(id, commit = '') {
    const { repo } = findRepo(id)
    if (commit) validCommit(commit)
    if (!commit) return (await status(id)).files
    const output = await git(repo.path, [
      'show',
      '--format=',
      '--name-status',
      '--first-parent',
      '-M',
      commit,
    ])
    return parseNameStatus(output)
  }

  async function commit(id, hashInput) {
    const { repo } = findRepo(id)
    const hash = validCommit(hashInput)
    const output = await git(repo.path, [
      'show',
      '-s',
      '--date=iso-strict',
      '--decorate=short',
      '--format=%H%x1f%h%x1f%P%x1f%an%x1f%ae%x1f%aI%x1f%D%x1f%B',
      hash,
    ])
    const [fullHash, shortHash, parents, author, email, date, refs, ...messageParts] =
      output.split('\x1f')
    const message = messageParts.join('\x1f').trim()
    return {
      hash: fullHash,
      shortHash,
      parents: (parents || '').split(' ').filter(Boolean),
      author,
      email,
      date,
      refs: refs || '',
      subject: message.split('\n')[0] || '',
      message,
    }
  }

  async function compare(id, baseInput, targetInput, file = '', previousFile = '') {
    const { repo } = findRepo(id)
    const base = validCommit(baseInput, 'commit base')
    const target = validCommit(targetInput, 'commit de comparación')
    if (base === target) throw new Error('El commit base y el de comparación deben ser distintos.')
    const rel = String(file || '').replaceAll('\\', '/')
    const previousRel = String(previousFile || '').replaceAll('\\', '/')
    if (rel && (path.posix.isAbsolute(rel) || rel.split('/').includes('..'))) {
      throw new Error('La ruta del archivo no es válida.')
    }
    if (previousRel && (path.posix.isAbsolute(previousRel) || previousRel.split('/').includes('..'))) {
      throw new Error('La ruta del archivo anterior no es válida.')
    }
    const diffArgs = ['diff', '--no-ext-diff', '--unified=3', '-M', base, target]
    if (rel) diffArgs.push('--', rel)
    if (previousRel && previousRel !== rel) diffArgs.push(previousRel)
    const [nameStatus, diffText, counts, mergeBase] = await Promise.all([
      git(repo.path, ['diff', '--name-status', '-M', base, target]),
      git(repo.path, diffArgs, { timeout: 20_000 }),
      git(repo.path, ['rev-list', '--left-right', '--count', `${base}...${target}`]).catch(() => ''),
      git(repo.path, ['merge-base', base, target]).catch(() => ''),
    ])
    const [behindBy = 0, aheadBy = 0] = String(counts)
      .trim()
      .split(/\s+/)
      .map((value) => Number(value) || 0)
    return {
      base,
      target,
      status: aheadBy && behindBy ? 'divergentes' : behindBy ? 'detrás' : 'adelante',
      aheadBy,
      behindBy,
      totalCommits: aheadBy + behindBy,
      mergeBaseHash: cleanText(mergeBase, 64),
      files: parseNameStatus(nameStatus),
      diff: diffText.slice(0, MAX_OUTPUT),
    }
  }

  async function diff(id, { commit = '', file = '', previousFile = '' } = {}) {
    const { repo } = findRepo(id)
    if (commit) validCommit(commit)
    const rel = String(file || '').replaceAll('\\', '/')
    const previousRel = String(previousFile || '').replaceAll('\\', '/')
    if (rel && (path.posix.isAbsolute(rel) || rel.split('/').includes('..'))) {
      throw new Error('La ruta del archivo no es válida.')
    }
    if (previousRel && (path.posix.isAbsolute(previousRel) || previousRel.split('/').includes('..'))) {
      throw new Error('La ruta del archivo anterior no es válida.')
    }
    const args = commit
      ? ['show', '--format=', '--no-ext-diff', '--unified=3', '--first-parent', '-M', commit]
      : ['diff', 'HEAD', '--no-ext-diff', '--unified=3', '-M']
    if (rel) args.push('--', rel)
    if (previousRel && previousRel !== rel) args.push(previousRel)
    let output = ''
    try {
      output = await git(repo.path, args, { timeout: 18000 })
    } catch (error) {
      if (commit) throw error
      // Un repositorio sin HEAD puede contener únicamente archivos sin seguimiento.
    }
    if (!commit) {
      const current = await status(id)
      const untracked = current.files.filter((item) => item.code === '??')
      const requested = rel ? untracked.filter((item) => item.file === rel) : untracked
      const additions = requested.map((item) => addedFileDiff(repo.path, item.file)).filter(Boolean)
      if (additions.length) output = [output.trimEnd(), ...additions].filter(Boolean).join('\n\n')
    }
    return output.slice(0, MAX_OUTPUT)
  }

  function linkedForNote(note) {
    const state = hydrated()
    return state.repositories
      .filter((repo) => {
        if ((state.links[repo.path] || []).includes(note)) return true
        return (state.folders[repo.path] || []).some(
          (folder) => folder === '.' || note.startsWith(`${folder}/`),
        )
      })
      .map((repo) => ({ id: repo.id, name: repo.name, path: repo.path }))
  }

  function setLinks(id, addInput = [], removeInput = []) {
    const { state, repo } = findRepo(id)
    const notes = new Set(state.links[repo.path] || [])
    const add = [...new Set(Array.isArray(addInput) ? addInput : [])].slice(0, 200)
    const remove = [...new Set(Array.isArray(removeInput) ? removeInput : [])].slice(0, 200)
    for (const note of add) {
      validateNote(note)
      notes.add(note)
    }
    for (const note of remove) notes.delete(note)
    state.links[repo.path] = [...notes]
    saveState(state)
    return { ok: true, links: [...notes] }
  }

  function setLink(id, note, linked) {
    return setLinks(id, linked ? [note] : [], linked ? [] : [note])
  }

  function setFolders(id, addInput = [], removeInput = []) {
    const { state, repo } = findRepo(id)
    const folders = new Set(state.folders[repo.path] || [])
    const add = [...new Set(Array.isArray(addInput) ? addInput : [])].slice(0, 200)
    const remove = [...new Set(Array.isArray(removeInput) ? removeInput : [])].slice(0, 200)
    for (const folder of add) {
      validateFolder(folder)
      folders.add(folder)
    }
    for (const folder of remove) folders.delete(folder)
    state.folders[repo.path] = [...folders]
    saveState(state)
    return { ok: true, folders: [...folders] }
  }

  return {
    addRoot,
    branches,
    catalog,
    changes,
    commit,
    compare,
    diff,
    history,
    linkedForNote,
    githubName,
    refreshRoot,
    registerRepository,
    setActive,
    setLink,
    setLinks,
    setFolders,
    status,
    isRegisteredPath(input) {
      const candidate = existingDirectory(input)
      return !!candidate && hydrated().repositories.some((repo) => repo.path === candidate)
    },
  }
}

module.exports = { createGitWorkspace }
