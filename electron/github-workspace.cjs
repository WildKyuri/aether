const { execFile } = require('node:child_process')
const { promisify } = require('node:util')

const execFileAsync = promisify(execFile)
const MAX_OUTPUT = 12 * 1024 * 1024
const MAX_REPOS = 1000
const CACHE_TTL = 30_000
const AUTH_DEVICE_URL = 'https://github.com/login/device'

const cleanText = (value, max = 500) =>
  String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .trim()
    .slice(0, max)

const validName = (value) => {
  const name = String(value || '')
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(name)) {
    throw new Error('El repositorio de GitHub no es válido.')
  }
  return name
}

const validRef = (value, fallback = '') => {
  const ref = String(value || fallback)
  if (!ref || ref.length > 250 || ref.startsWith('-') || /[\u0000-\u0020~^:?*[\]\\]/.test(ref)) {
    throw new Error('La referencia de GitHub no es válida.')
  }
  return ref
}

const remoteName = (url) => {
  const value = String(url || '').trim().replace(/\/+$/, '').replace(/\.git$/i, '')
  const match =
    value.match(/^git@github\.com:([^/]+\/[^/]+)$/i) ||
    value.match(/^ssh:\/\/git@github\.com\/([^/]+\/[^/]+)$/i) ||
    value.match(/^https?:\/\/github\.com\/([^/]+\/[^/]+)$/i)
  return match ? match[1] : ''
}

// La API devuelve el parche sin las cabeceras de archivo; se reconstruyen para
// que el visor distinga añadidos, eliminados y renombrados igual que Git local.
const diffHeader = (item) => {
  const code = String(item.code || '').toLowerCase()
  const oldPath = code === 'added' ? '/dev/null' : `a/${item.previousFile || item.file}`
  const newPath = code === 'removed' ? '/dev/null' : `b/${item.file}`
  const header = `diff --git a/${item.previousFile || item.file} b/${item.file}\n--- ${oldPath}\n+++ ${newPath}`
  const meta = code === 'added'
    ? '\nnew file mode 100644'
    : code === 'removed'
      ? '\ndeleted file mode 100644'
      : code === 'renamed'
        ? `\nrename from ${item.previousFile || item.file}\nrename to ${item.file}`
        : ''
  return item.patch
    ? `${header}${meta}\n${item.patch}`
    : `${header}${meta}\nArchivo binario o diff no disponible mediante la API.`
}

// GitHub no devuelve el parche cuando el commit de comparación es anterior al
// base (`behind`). Para mostrar la diferencia igual que Git local se consulta
// el sentido contrario y se invierte el parche: se intercambian altas y bajas,
// los números de línea del hunk y las rutas de un renombrado.
const reversePatch = (patch) => {
  if (!patch) return ''
  return patch
    .split('\n')
    .map((line) => {
      if (line.startsWith('+')) return `-${line.slice(1)}`
      if (line.startsWith('-')) return `+${line.slice(1)}`
      const hunk = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/)
      if (!hunk) return line
      const oldStart = hunk[1]
      const oldCount = hunk[2] ?? '1'
      const newStart = hunk[3]
      const newCount = hunk[4] ?? '1'
      return `@@ -${newStart},${newCount} +${oldStart},${oldCount} @@${hunk[5]}`
    })
    .join('\n')
}

const reverseFile = (item) => {
  const code = String(item.code || '').toLowerCase()
  const nextCode = code === 'added' ? 'removed' : code === 'removed' ? 'added' : item.code
  return {
    ...item,
    code: nextCode,
    file: code === 'renamed' ? item.previousFile || item.file : item.file,
    previousFile: code === 'renamed' ? item.file : item.previousFile,
    additions: Number(item.deletions) || 0,
    deletions: Number(item.additions) || 0,
    patch: reversePatch(item.patch),
  }
}

async function runGh(args, options = {}) {
  try {
    const result = await execFileAsync('gh', args, {
      encoding: 'utf8',
      timeout: options.timeout || 20_000,
      maxBuffer: options.maxBuffer || MAX_OUTPUT,
      windowsHide: true,
      signal: options.signal,
      env: { ...process.env, GH_PROMPT_DISABLED: '1', NO_COLOR: '1' },
    })
    return result.stdout
  } catch (error) {
    if (error.name === 'AbortError' || error.code === 'ABORT_ERR') {
      throw new Error('Autenticación de GitHub cancelada.')
    }
    if (options.allowFailure && error.stdout) return error.stdout
    const message = cleanText(error.stderr || error.message, 1400)
    throw new Error(message || 'GitHub CLI no pudo completar la consulta.')
  }
}

function sanitizeRepository(repo) {
  if (!repo || typeof repo.fullName !== 'string') return null
  try {
    const fullName = validName(repo.fullName)
    return {
      id: `github:${fullName.toLowerCase()}`,
      databaseId: Number(repo.databaseId) || 0,
      fullName,
      name: cleanText(repo.name || fullName.split('/')[1], 120),
      owner: cleanText(repo.owner || fullName.split('/')[0], 120),
      description: cleanText(repo.description, 800),
      visibility: ['public', 'private', 'internal'].includes(repo.visibility)
        ? repo.visibility
        : repo.private
          ? 'private'
          : 'public',
      private: !!repo.private,
      fork: !!repo.fork,
      archived: !!repo.archived,
      defaultBranch: cleanText(repo.defaultBranch || 'main', 250),
      language: cleanText(repo.language, 100),
      url: cleanText(repo.url, 1000),
      sshUrl: cleanText(repo.sshUrl, 1000),
      updatedAt: cleanText(repo.updatedAt, 80),
      pushedAt: cleanText(repo.pushedAt, 80),
    }
  } catch {
    return null
  }
}

function createGitHubWorkspace({
  readConfig,
  writeConfig,
  validateNote,
  validateFolder,
  runCommand = runGh,
  openExternal,
}) {
  let authCache = null
  let authCheckedAt = 0
  let loginPromise = null
  let authController = null
  let authOperationPending = false
  let authCancelRequested = false
  const responseCache = new Map()

  const readState = () => {
    const raw = readConfig().githubWorkspace || {}
    const repositories = Array.isArray(raw.repositories)
      ? raw.repositories.map(sanitizeRepository).filter(Boolean).slice(0, MAX_REPOS)
      : []
    const links = {}
    if (raw.links && typeof raw.links === 'object') {
      for (const [name, notes] of Object.entries(raw.links)) {
        try {
          links[validName(name)] = Array.isArray(notes)
            ? [...new Set(notes.filter((note) => typeof note === 'string'))].slice(0, 200)
            : []
        } catch {
          // Ignora entradas antiguas o manipuladas.
        }
      }
    }
    const folders = {}
    if (raw.folders && typeof raw.folders === 'object') {
      for (const [name, paths] of Object.entries(raw.folders)) {
        try {
          folders[validName(name)] = Array.isArray(paths)
            ? [...new Set(paths.filter((folder) => typeof folder === 'string'))].slice(0, 200)
            : []
        } catch {
          // Ignora entradas antiguas o manipuladas.
        }
      }
    }
    return {
      repositories,
      links,
      folders,
      account: cleanText(raw.account, 120),
      refreshedAt: Number(raw.refreshedAt) || 0,
      activeRepository: cleanText(raw.activeRepository, 300),
    }
  }

  const saveState = (state) => {
    const clean = {
      repositories: (state.repositories || []).map(sanitizeRepository).filter(Boolean).slice(0, MAX_REPOS),
      links: state.links || {},
      folders: state.folders || {},
      account: cleanText(state.account, 120),
      refreshedAt: Number(state.refreshedAt) || 0,
      activeRepository: cleanText(state.activeRepository, 300),
    }
    writeConfig({ githubWorkspace: clean })
    return clean
  }

  async function authStatus(force = false) {
    if (!force && authCache && Date.now() - authCheckedAt < CACHE_TTL) return authCache
    let installed = false
    let version = ''
    try {
      version = cleanText(await runCommand(['--version']), 200).split('\n')[0]
      installed = true
    } catch {
      authCache = {
        installed: false,
        authenticated: false,
        instructions: ['Instala GitHub CLI desde los repositorios de Arch: sudo pacman -S github-cli', 'Después ejecuta: gh auth login'],
      }
      authCheckedAt = Date.now()
      return authCache
    }

    try {
      const output = await runCommand(['auth', 'status', '--json', 'hosts'], {
        allowFailure: true,
      })
      const hosts = JSON.parse(output).hosts?.['github.com'] || []
      const active = hosts.find((item) => item.active && item.state === 'success') ||
        hosts.find((item) => item.state === 'success')
      const accounts = hosts
        .filter((item) => item.state === 'success' && item.login)
        .map((item) => ({
          login: cleanText(item.login, 120),
          active: item === active,
          gitProtocol: cleanText(item.gitProtocol, 20),
          tokenSource: cleanText(item.tokenSource, 80),
        }))
      authCache = {
        installed,
        authenticated: !!active,
        version,
        account: cleanText(active?.login, 120),
        host: 'github.com',
        gitProtocol: cleanText(active?.gitProtocol, 20),
        tokenSource: cleanText(active?.tokenSource, 80),
        scopes: cleanText(active?.scopes, 500),
        accounts,
        instructions: active
          ? []
          : ['Ejecuta en una terminal: gh auth login', 'Elige GitHub.com y completa la conexión; Aether volverá a comprobarla al actualizar.'],
      }
    } catch {
      authCache = {
        installed,
        authenticated: false,
        version,
        instructions: ['Ejecuta en una terminal: gh auth login', 'Elige GitHub.com y completa la conexión; Aether no modificará la autenticación.'],
      }
    }
    authCheckedAt = Date.now()
    return authCache
  }

  const requireAuth = async () => {
    const auth = await authStatus()
    if (!auth.installed) throw new Error('GitHub CLI no está instalado. Ejecuta: sudo pacman -S github-cli')
    if (!auth.authenticated) throw new Error('GitHub CLI no está autenticado. Ejecuta: gh auth login')
    return auth
  }

  const runBrowserAuth = async (args) => {
    if (authCancelRequested) throw new Error('Autenticación de GitHub cancelada.')
    // `gh` sin TTY y con GH_PROMPT_DISABLED copia el código, pero no abre la
    // página aunque reciba `--web`. Se inicia primero para que prepare el
    // código y Aether abre explícitamente el destino oficial en el navegador.
    const controller = new AbortController()
    authController = controller
    const request = runCommand(args, {
      timeout: 15 * 60_000,
      signal: controller.signal,
    })
    try {
      if (typeof openExternal === 'function') await openExternal(AUTH_DEVICE_URL)
    } catch {
      controller.abort()
      await request.catch(() => {})
      throw new Error(
        `No se pudo abrir el navegador. Abre manualmente: ${AUTH_DEVICE_URL}`,
      )
    }
    try {
      return await request
    } finally {
      if (authController === controller) authController = null
    }
  }

  function cancelAuth() {
    if (!authOperationPending && !authController) return { ok: true, cancelled: false }
    authCancelRequested = true
    if (authController) authController.abort()
    return { ok: true, cancelled: true }
  }

  async function loginWeb() {
    if (loginPromise) return loginPromise
    if (authOperationPending) throw new Error('Ya hay una autenticación de GitHub en curso.')
    authOperationPending = true
    authCancelRequested = false
    loginPromise = (async () => {
      let protocol = 'https'
      try {
        const configured = cleanText(
          await runCommand(['config', 'get', 'git_protocol', '--host', 'github.com']),
          20,
        )
        if (configured === 'ssh' || configured === 'https') protocol = configured
      } catch {
        // La primera conexión usa HTTPS; no crea ni sube claves SSH.
      }
      await runBrowserAuth(
        [
          'auth',
          'login',
          '--hostname',
          'github.com',
          '--git-protocol',
          protocol,
          '--skip-ssh-key',
          '--web',
          '--clipboard',
        ],
      )
      authCache = null
      authCheckedAt = 0
      const auth = await authStatus(true)
      if (!auth.authenticated) {
        throw new Error('GitHub CLI terminó el inicio de sesión, pero la cuenta no quedó conectada.')
      }
      responseCache.clear()
      return auth
    })()
    try {
      return await loginPromise
    } finally {
      loginPromise = null
      authController = null
      authOperationPending = false
      authCancelRequested = false
    }
  }

  async function refreshAuth() {
    if (authOperationPending) throw new Error('Ya hay una autenticación de GitHub en curso.')
    authOperationPending = true
    authCancelRequested = false
    try {
      const current = await authStatus(true)
      if (!current.installed) {
        throw new Error('GitHub CLI no está instalado.')
      }
      if (!current.authenticated) {
        throw new Error('No hay una cuenta activa para reautenticar.')
      }
      await runBrowserAuth(
        [
          'auth',
          'refresh',
          '--hostname',
          'github.com',
          '--clipboard',
        ],
      )
      authCache = null
      authCheckedAt = 0
      responseCache.clear()
      const auth = await authStatus(true)
      if (!auth.authenticated) {
        throw new Error('GitHub CLI terminó la reautenticación, pero la cuenta no quedó conectada.')
      }
      return auth
    } finally {
      authController = null
      authOperationPending = false
      authCancelRequested = false
    }
  }

  async function switchAccount(loginInput) {
    const login = cleanText(loginInput, 120)
    if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(login)) {
      throw new Error('La cuenta de GitHub no es válida.')
    }
    const current = await authStatus(true)
    if (!current.accounts?.some((account) => account.login === login)) {
      throw new Error('La cuenta no está guardada en GitHub CLI.')
    }
    await runCommand([
      'auth',
      'switch',
      '--hostname',
      'github.com',
      '--user',
      login,
    ])
    authCache = null
    authCheckedAt = 0
    responseCache.clear()
    return authStatus(true)
  }

  async function refreshRepositories() {
    const auth = await requireAuth()
    const output = await runCommand(
      [
        'api',
        '--paginate',
        '--slurp',
        'user/repos?per_page=100&affiliation=owner,collaborator,organization_member&sort=updated',
      ],
      { timeout: 60_000 },
    )
    const pages = JSON.parse(output)
    const rows = (Array.isArray(pages) ? pages.flat() : []).slice(0, MAX_REPOS)
    const repositories = rows
      .map((repo) =>
        sanitizeRepository({
          fullName: repo.full_name,
          databaseId: repo.id,
          name: repo.name,
          owner: repo.owner?.login,
          description: repo.description,
          visibility: repo.visibility,
          private: repo.private,
          fork: repo.fork,
          archived: repo.archived,
          defaultBranch: repo.default_branch,
          language: repo.language,
          url: repo.html_url,
          sshUrl: repo.ssh_url,
          updatedAt: repo.updated_at,
          pushedAt: repo.pushed_at,
        }),
      )
      .filter(Boolean)
    const previous = readState()
    const previousById = new Map(
      previous.repositories
        .filter((repo) => repo.databaseId)
        .map((repo) => [repo.databaseId, repo]),
    )
    const links = { ...previous.links }
    const folders = { ...previous.folders }
    let activeRepository = previous.activeRepository
    for (const repo of repositories) {
      const old = previousById.get(repo.databaseId)
      if (!old || old.fullName === repo.fullName) continue
      links[repo.fullName] = [
        ...new Set([...(links[repo.fullName] || []), ...(links[old.fullName] || [])]),
      ].slice(0, 200)
      delete links[old.fullName]
      folders[repo.fullName] = [
        ...new Set([...(folders[repo.fullName] || []), ...(folders[old.fullName] || [])]),
      ].slice(0, 200)
      delete folders[old.fullName]
      if (activeRepository === old.fullName) activeRepository = repo.fullName
    }
    const state = saveState({
      ...previous,
      repositories,
      links,
      folders,
      activeRepository,
      account: auth.account,
      refreshedAt: Date.now(),
    })
    responseCache.clear()
    return catalog(false, state)
  }

  async function catalog(autoRefresh = true, suppliedState = null) {
    const auth = await authStatus()
    let state = suppliedState || readState()
    if (autoRefresh && auth.authenticated && !state.repositories.length && !state.refreshedAt) {
      return refreshRepositories()
    }
    return {
      auth,
      repositories: state.repositories.map((repo) => ({
        ...repo,
        linkedNotes: state.links[repo.fullName] || [],
        linkedFolders: state.folders[repo.fullName] || [],
      })),
      refreshedAt: state.refreshedAt,
      account: state.account || auth.account || '',
      activeRepositoryId: state.activeRepository
        ? `github:${state.activeRepository.toLowerCase()}`
        : '',
      cached: true,
    }
  }

  const cached = async (key, loader) => {
    if (responseCache.has(key)) return responseCache.get(key)
    const value = await loader()
    responseCache.set(key, value)
    return value
  }

  async function branches(fullName, refresh = false) {
    await requireAuth()
    const name = validName(fullName)
    const key = `branches:${name}`
    if (refresh) responseCache.delete(key)
    return cached(key, async () => {
      const output = await runCommand(['api', '--paginate', '--slurp', `repos/${name}/branches?per_page=100`])
      return JSON.parse(output)
        .flat()
        .slice(0, 1000)
        .map((branch) => ({
          name: cleanText(branch.name, 250),
          hash: cleanText(branch.commit?.sha, 64),
          protected: !!branch.protected,
        }))
    })
  }

  async function tags(fullName, refresh = false) {
    await requireAuth()
    const name = validName(fullName)
    const key = `tags:${name}`
    if (refresh) responseCache.delete(key)
    return cached(key, async () => {
      const output = await runCommand(['api', '--paginate', '--slurp', `repos/${name}/tags?per_page=100`])
      return JSON.parse(output)
        .flat()
        .slice(0, 1000)
        .map((tag) => ({
          name: cleanText(tag.name, 250),
          hash: cleanText(tag.commit?.sha, 64),
          kind: 'tag',
        }))
    })
  }

  async function history(fullName, ref = '', limitInput = 100, refresh = false, skipInput = 0) {
    await requireAuth()
    const name = validName(fullName)
    const state = readState()
    const repo = state.repositories.find((item) => item.fullName.toLowerCase() === name.toLowerCase())
    const branch = validRef(ref, repo?.defaultBranch || 'HEAD')
    const limit = Math.min(300, Math.max(1, Number(limitInput) || 100))
    const skip = Math.min(10000, Math.max(0, Number(skipInput) || 0))
    const page = Math.floor(skip / 100) + 1
    const key = `history:${name}:${branch}:${limit}:${page}`
    if (refresh) responseCache.delete(key)
    return cached(key, async () => {
      const [output, branchRefs, tagRefs] = await Promise.all([
        runCommand([
          'api',
          `repos/${name}/commits?sha=${encodeURIComponent(branch)}&per_page=${Math.min(limit, 100)}&page=${page}`,
        ]),
        branches(name, refresh),
        tags(name, refresh),
      ])
      const refsByHash = new Map()
      for (const item of [...branchRefs, ...tagRefs]) {
        const label = item.kind === 'tag' ? `tag: ${item.name}` : item.name
        refsByHash.set(item.hash, [...(refsByHash.get(item.hash) || []), label])
      }
      return JSON.parse(output).slice(0, limit).map((commit) => {
        const hash = cleanText(commit.sha, 64)
        return {
          hash,
          shortHash: hash.slice(0, 7),
          parents: (commit.parents || []).map((parent) => cleanText(parent.sha, 64)),
          author: cleanText(commit.commit?.author?.name || commit.author?.login, 200),
          email: cleanText(commit.commit?.author?.email, 300),
          date: cleanText(commit.commit?.author?.date, 80),
          subject: cleanText(String(commit.commit?.message || '').split('\n')[0], 1000),
          refs: (refsByHash.get(hash) || []).join(', '),
          graph: '',
          url: cleanText(commit.html_url, 1000),
        }
      })
    })
  }

  async function commit(fullName, hash, refresh = false) {
    await requireAuth()
    const name = validName(fullName)
    const ref = validRef(hash)
    const key = `commit:${name}:${ref}`
    if (refresh) responseCache.delete(key)
    return cached(key, async () => {
      const output = await runCommand(['api', `repos/${name}/commits/${encodeURIComponent(ref)}`])
      const data = JSON.parse(output)
      return {
        hash: cleanText(data.sha, 64),
        shortHash: cleanText(data.sha, 64).slice(0, 7),
        message: cleanText(data.commit?.message, 20_000),
        subject: cleanText(String(data.commit?.message || '').split('\n')[0], 1000),
        author: cleanText(data.commit?.author?.name || data.author?.login, 200),
        email: cleanText(data.commit?.author?.email, 300),
        date: cleanText(data.commit?.author?.date, 80),
        parents: (data.parents || []).map((parent) => cleanText(parent.sha, 64)),
        stats: data.stats || { additions: 0, deletions: 0, total: 0 },
        files: (data.files || []).slice(0, 3000).map((file) => ({
          code: cleanText(file.status, 30),
          file: cleanText(file.filename, 2000),
          previousFile: cleanText(file.previous_filename, 2000),
          additions: Number(file.additions) || 0,
          deletions: Number(file.deletions) || 0,
          patch: typeof file.patch === 'string' ? file.patch.slice(0, 500_000) : '',
        })),
      }
    })
  }

  async function changes(fullName, hash, refresh = false) {
    return (await commit(fullName, hash, refresh)).files.map(({ patch, ...file }) => file)
  }

  async function diff(fullName, hash, file = '', refresh = false) {
    const details = await commit(fullName, hash, refresh)
    const selected = file ? details.files.filter((item) => item.file === file) : details.files
    if (!selected.length) return 'No hay diferencias disponibles para este archivo.'
    return selected
      .map((item) => diffHeader(item))
      .join('\n\n')
      .slice(0, MAX_OUTPUT)
  }

  async function compare(fullName, baseInput, targetInput, file = '', refresh = false) {
    await requireAuth()
    const name = validName(fullName)
    const base = validRef(baseInput)
    const target = validRef(targetInput)
    if (base === target) throw new Error('El commit base y el de comparación deben ser distintos.')
    const key = `compare:${name}:${base}:${target}`
    if (refresh) responseCache.delete(key)
    const data = await cached(key, async () => {
      const fetchCompare = async (from, to) => {
        const output = await runCommand([
          'api',
          `repos/${name}/compare/${encodeURIComponent(from)}...${encodeURIComponent(to)}`,
        ])
        const raw = JSON.parse(output)
        return {
          base: from,
          target: to,
          status: cleanText(raw.status, 40),
          aheadBy: Number(raw.ahead_by) || 0,
          behindBy: Number(raw.behind_by) || 0,
          totalCommits: (Number(raw.ahead_by) || 0) + (Number(raw.behind_by) || 0),
          mergeBaseHash: cleanText(raw.merge_base_commit?.sha, 64),
          files: (raw.files || []).slice(0, 3000).map((item) => ({
            code: cleanText(item.status, 30),
            file: cleanText(item.filename, 2000),
            previousFile: cleanText(item.previous_filename, 2000),
            additions: Number(item.additions) || 0,
            deletions: Number(item.deletions) || 0,
            patch: typeof item.patch === 'string' ? item.patch.slice(0, 500_000) : '',
          })),
        }
      }
      const forward = await fetchCompare(base, target)
      if (forward.status !== 'behind' || forward.files.length) {
        return { ...forward, base, target }
      }
      const inverse = await fetchCompare(target, base)
      return {
        ...forward,
        base,
        target,
        totalCommits: forward.aheadBy + forward.behindBy,
        files: inverse.files.map(reverseFile),
        reversed: true,
      }
    })
    const selected = file ? data.files.filter((item) => item.file === file) : data.files
    const diffText = selected
      .map((item) => diffHeader(item))
      .join('\n\n')
      .slice(0, MAX_OUTPUT)
    return {
      ...data,
      files: data.files.map(({ patch, ...item }) => item),
      diff: diffText || 'No hay diferencias disponibles para esta comparación.',
    }
  }

  function setLinks(fullName, addInput = [], removeInput = []) {
    const name = validName(fullName)
    const state = readState()
    if (!state.repositories.some((repo) => repo.fullName.toLowerCase() === name.toLowerCase())) {
      throw new Error('El repositorio de GitHub no está en el catálogo.')
    }
    const notes = new Set(state.links[name] || [])
    const add = [...new Set(Array.isArray(addInput) ? addInput : [])].slice(0, 200)
    const remove = [...new Set(Array.isArray(removeInput) ? removeInput : [])].slice(0, 200)
    for (const note of add) {
      validateNote(note)
      notes.add(note)
    }
    for (const note of remove) notes.delete(note)
    state.links[name] = [...notes]
    saveState(state)
    return { ok: true, links: [...notes] }
  }

  function setLink(fullName, note, linked) {
    return setLinks(fullName, linked ? [note] : [], linked ? [] : [note])
  }

  function setFolders(fullName, addInput = [], removeInput = []) {
    const name = validName(fullName)
    const state = readState()
    if (!state.repositories.some((repo) => repo.fullName.toLowerCase() === name.toLowerCase())) {
      throw new Error('El repositorio de GitHub no está en el catálogo.')
    }
    const folders = new Set(state.folders[name] || [])
    const add = [...new Set(Array.isArray(addInput) ? addInput : [])].slice(0, 200)
    const remove = [...new Set(Array.isArray(removeInput) ? removeInput : [])].slice(0, 200)
    for (const folder of add) {
      validateFolder(folder)
      folders.add(folder)
    }
    for (const folder of remove) folders.delete(folder)
    state.folders[name] = [...folders]
    saveState(state)
    return { ok: true, folders: [...folders] }
  }

  function setActive(id) {
    const state = readState()
    const name = validName(String(id || '').replace(/^github:/, ''))
    const repo = state.repositories.find((item) => item.fullName.toLowerCase() === name.toLowerCase())
    if (!repo) throw new Error('El repositorio de GitHub no está en el catálogo.')
    state.activeRepository = repo.fullName
    saveState(state)
    return { ok: true, id: repo.id }
  }

  function linkedForNote(note) {
    const state = readState()
    return state.repositories
      .filter((repo) => {
        if ((state.links[repo.fullName] || []).includes(note)) return true
        return (state.folders[repo.fullName] || []).some(
          (folder) => folder === '.' || note.startsWith(`${folder}/`),
        )
      })
      .map((repo) => ({
        id: repo.id,
        source: 'github',
        name: repo.fullName,
        fullName: repo.fullName,
        url: repo.url,
      }))
  }

  return {
    authStatus,
    branches,
    cancelAuth,
    catalog,
    changes,
    commit,
    compare,
    diff,
    history,
    linkedForNote,
    loginWeb,
    refreshAuth,
    refreshRepositories,
    remoteName,
    setActive,
    setLink,
    setLinks,
    setFolders,
    switchAccount,
    tags,
  }
}

module.exports = { createGitHubWorkspace, remoteName }
