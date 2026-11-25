import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowUpRight,
  CheckCircle2,
  FileCode2,
  FileText,
  FolderGit2,
  FolderPlus,
  GitFork as Github,
  GitBranch,
  GitCommitHorizontal,
  GitCompareArrows,
  Link2,
  LoaderCircle,
  Plus,
  RefreshCw,
  Search,
  SquareTerminal,
  Unlink,
  WifiOff,
} from 'lucide-react'
import Banner from '../components/Banner'
import { Empty } from '../components/Empty'
import GitHistoryGraph from '../components/GitHistoryGraph'
import GitDiffViewer from '../components/GitDiffViewer'

const TABS = [
  { id: 'projects', label: 'Proyectos', icon: FolderGit2 },
  { id: 'history', label: 'Historial', icon: GitCommitHorizontal },
  { id: 'changes', label: 'Cambios', icon: GitCompareArrows },
]

const dateText = (value) => {
  if (!value) return 'Sin fecha'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

const shortPath = (value = '') => value.replace(/^\/home\/[^/]+/, '~')

function ActionButton({ children, onClick, disabled, primary = false, title }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        primary
          ? 'border-accent/50 bg-accent text-ink hover:brightness-105'
          : 'border-white/12 bg-black/20 text-white/72 hover:bg-white/10 hover:text-white'
      }`}
    >
      {children}
    </button>
  )
}

const statusInfo = (code = '') => {
  const value = String(code).toLowerCase()
  if (value === '??' || value.includes('untracked')) {
    return { label: 'Sin seguimiento', className: 'text-sky-200/70' }
  }
  if (value.startsWith('r') || value.includes('renamed')) {
    return { label: 'Renombrado', className: 'text-violet-200/70' }
  }
  if (value.includes('a') || value.includes('added')) {
    return { label: 'Añadido', className: 'text-emerald-200/70' }
  }
  if (value.includes('d') || value.includes('removed') || value.includes('deleted')) {
    return { label: 'Eliminado', className: 'text-red-200/70' }
  }
  if (value.includes('binary')) {
    return { label: 'Binario', className: 'text-amber-200/70' }
  }
  return { label: 'Modificado', className: 'text-amber-200/70' }
}

function FileStatus({ file }) {
  const info = statusInfo(file.code)
  return (
    <span className={`w-[74px] shrink-0 truncate text-[8px] font-semibold uppercase ${info.className}`}>
      {info.label}
    </span>
  )
}

function CompareControls({
  commits,
  base,
  target,
  onBase,
  onTarget,
  onCompare,
  busy,
}) {
  const options = commits || []
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-white/8 bg-black/10 px-3 py-2">
      <span className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-white/30">
        <GitCompareArrows size={11} /> Comparar
      </span>
      <select
        value={base}
        onChange={(event) => onBase(event.target.value)}
        className="min-w-[180px] flex-1 rounded-lg border border-violet-300/15 bg-[#13161b] px-2 py-1.5 text-[9.5px] text-white/65 outline-none"
        title="Commit base"
      >
        <option value="">Elegir commit base…</option>
        {options.map((commit) => (
          <option key={`base-${commit.hash}`} value={commit.hash}>
            {commit.shortHash} · {commit.subject}
          </option>
        ))}
      </select>
      <span className="text-[10px] text-white/25">→</span>
      <select
        value={target}
        onChange={(event) => onTarget(event.target.value)}
        className="min-w-[180px] flex-1 rounded-lg border border-accent/15 bg-[#13161b] px-2 py-1.5 text-[9.5px] text-white/65 outline-none"
        title="Commit de comparación"
      >
        <option value="">Elegir comparación…</option>
        {options.map((commit) => (
          <option key={`target-${commit.hash}`} value={commit.hash}>
            {commit.shortHash} · {commit.subject}
          </option>
        ))}
      </select>
      <ActionButton
        onClick={onCompare}
        disabled={busy || !base || !target || base === target}
        primary
      >
        {busy ? <LoaderCircle size={11} className="animate-spin" /> : <GitCompareArrows size={11} />}
        Comparar
      </ActionButton>
    </div>
  )
}

function ChangeHeader({
  mode,
  commit,
  comparison,
  onCurrent,
  onDocumentation,
}) {
  const title =
    mode === 'compare'
      ? 'Comparación entre commits'
      : mode === 'commit'
        ? 'Cambios del commit'
        : 'Cambios actuales'
  return (
    <div className="border-b border-white/8 px-3 py-2.5">
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-[8px] font-bold uppercase tracking-[0.15em] text-white/28">
            {title}
          </span>
          {mode === 'compare' ? (
            <>
              <span className="mt-1 block truncate font-mono text-[9.5px] text-white/65">
                {comparison.base.slice(0, 8)} → {comparison.target.slice(0, 8)}
              </span>
              {(comparison.status || comparison.totalCommits) && (
                <span className="mt-0.5 block text-[8.5px] text-white/30">
                  {comparison.totalCommits || 0} commit(s) · {comparison.status || 'comparación directa'}
                </span>
              )}
            </>
          ) : commit ? (
            <>
              <strong className="mt-1 block truncate text-[10.5px] font-semibold text-white/70">
                {commit.subject || commit.hash.slice(0, 8)}
              </strong>
              <span className="mt-0.5 block truncate text-[8.5px] text-white/30">
                {commit.hash.slice(0, 8)} · {commit.author} · {dateText(commit.date)}
              </span>
            </>
          ) : (
            <span className="mt-1 block text-[9px] text-white/35">Working tree del repositorio local</span>
          )}
        </span>
        <span className="flex shrink-0 gap-2">
          {mode !== 'working' && onCurrent && (
            <button type="button" onClick={onCurrent} className="text-[9px] text-accent/70 hover:text-accent">
              Ver actuales
            </button>
          )}
          <button type="button" onClick={onDocumentation} className="text-[9px] text-sky-200/55 hover:text-sky-100/80">
            Documentación
          </button>
        </span>
      </div>
      {commit?.message && commit.message !== commit.subject && (
        <p className="mt-2 max-h-24 overflow-y-auto whitespace-pre-wrap border-t border-white/[0.06] pt-2 text-[9px] leading-relaxed text-white/42">
          {commit.message}
        </p>
      )}
      {commit && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[8px] text-white/28">
          {!!commit.refs && <span>refs: {commit.refs}</span>}
          {!!commit.parents?.length && <span>padres: {commit.parents.map((hash) => hash.slice(0, 8)).join(', ')}</span>}
          {!commit.parents?.length && <span>commit raíz</span>}
          {!!commit.email && <span>{commit.email}</span>}
        </div>
      )}
    </div>
  )
}

function DocumentationPicker({
  linkedNotes,
  linkedFolders,
  onApply,
  onApplyFolders,
  onClose,
  busy,
}) {
  const [mode, setMode] = useState('notes')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [selected, setSelected] = useState(() => new Set())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError('')
    const timer = window.setTimeout(() => {
      const request =
        mode === 'folders'
          ? window.aether.commands.listFolders(query.trim())
          : window.aether.vault.notePaths(query.trim())
      Promise.resolve(request)
        .then((items) => {
          if (!alive) return
          setResults(
            (items || [])
              .map((item) =>
                typeof item === 'string'
                  ? { rel: item, name: item.split('/').pop(), dir: item.split('/').slice(0, -1).join('/') }
                  : item,
              )
              .filter((item) => item?.rel),
          )
        })
        .catch((reason) =>
          alive &&
          setError(
            reason.message ||
              (mode === 'folders' ? 'No se pudieron buscar carpetas.' : 'No se pudieron buscar notas.'),
          ),
        )
        .finally(() => alive && setLoading(false))
    }, query ? 140 : 0)
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [mode, query])

  const linked = useMemo(
    () => new Set(mode === 'folders' ? linkedFolders || [] : linkedNotes || []),
    [linkedFolders, linkedNotes, mode],
  )
  const toggle = (rel) => {
    if (linked.has(rel)) return
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(rel)) next.delete(rel)
      else next.add(rel)
      return next
    })
  }

  return (
    <div className="mt-3 rounded-xl border border-white/10 bg-[#101216] p-2">
      <div className="mb-2 flex items-center gap-1">
        {[
          ['notes', 'Notas', FileText],
          ['folders', 'Carpetas', FolderGit2],
        ].map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setMode(id)
              setQuery('')
              setSelected(new Set())
            }}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[9.5px] font-semibold ${
              mode === id ? 'bg-white/10 text-white/80' : 'text-white/35 hover:text-white/65'
            }`}
          >
            <Icon size={11} /> {label}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-white/10 bg-black/25 px-3 py-2">
          <Search size={12} className="shrink-0 text-white/35" />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={
              mode === 'folders'
                ? 'Buscar carpeta por nombre o ruta…'
                : 'Buscar nota por nombre o ruta…'
            }
            className="min-w-0 flex-1 bg-transparent text-[11px] outline-none placeholder:text-white/30"
            style={{ userSelect: 'text' }}
          />
          {loading && <LoaderCircle size={12} className="animate-spin text-white/35" />}
        </label>
        <button type="button" onClick={onClose} className="rounded-lg px-2 py-2 text-[10px] text-white/40 hover:bg-white/8 hover:text-white/75">
          Cerrar
        </button>
      </div>
      {error && <p className="px-2 py-2 text-[10px] text-red-200/70">{error}</p>}
      <div className="mt-1 max-h-56 overflow-y-auto">
        {results.map((item) => {
          const alreadyLinked = linked.has(item.rel)
          const checked = alreadyLinked || selected.has(item.rel)
          return (
            <button
              key={item.rel}
              type="button"
              onClick={() => toggle(item.rel)}
              disabled={alreadyLinked}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-white/8 disabled:opacity-55"
            >
              <span className={`grid h-4 w-4 shrink-0 place-items-center rounded border ${checked ? 'border-accent/60 bg-accent/20 text-accent' : 'border-white/15 text-transparent'}`}>
                <CheckCircle2 size={10} />
              </span>
              <span className="min-w-0 flex-1">
                <strong className="block truncate text-[10.5px] font-medium text-white/70">{item.name || item.rel.split('/').pop()}</strong>
                <span className="block truncate text-[9px] text-white/32">{item.rel}</span>
              </span>
              {alreadyLinked && <span className="text-[8.5px] uppercase tracking-wide text-white/30">Vinculada</span>}
            </button>
          )
        })}
        {!loading && !results.length && (
          <p className="px-3 py-8 text-center text-[10.5px] text-white/35">
            No hay {mode === 'folders' ? 'carpetas' : 'notas'} que coincidan.
          </p>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between border-t border-white/8 px-1 pt-2">
        <span className="text-[9.5px] text-white/35">{selected.size} seleccionada{selected.size === 1 ? '' : 's'}</span>
        <ActionButton
          primary
          disabled={!selected.size || busy}
          onClick={() =>
            mode === 'folders' ? onApplyFolders([...selected]) : onApply([...selected])
          }
        >
          {busy ? <LoaderCircle size={11} className="animate-spin" /> : <Link2 size={11} />}
          Vincular {mode === 'folders' ? 'carpetas' : 'notas'}
        </ActionButton>
      </div>
    </div>
  )
}

function LinkedNotes({ notes, onOpenNote, onUnlink, busy, inherited = false }) {
  const [status, setStatus] = useState({})
  const noteKey = (notes || []).join('\u0000')

  useEffect(() => {
    let alive = true
    window.aether?.git
      ?.linkStatus(noteKey ? noteKey.split('\u0000') : [])
      .then((next) => alive && setStatus(next || {}))
      .catch(() => alive && setStatus({}))
    return () => {
      alive = false
    }
  }, [noteKey])

  if (!notes?.length) {
    return (
      <p className="py-6 text-center text-[11px] text-white/35">
        Los vínculos se guardan en la configuración local, no en Markdown.
      </p>
    )
  }

  return (
    <div className="space-y-2">
      {notes.map((rel) => {
        const exists = status[rel] !== false
        return (
          <div key={rel} className="flex items-center gap-2 rounded-xl border border-white/8 bg-black/18 p-2">
            <button
              type="button"
              onClick={() => exists && onOpenNote(rel)}
              disabled={!exists}
              className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:cursor-not-allowed"
            >
              <FileText size={12} className={exists ? 'shrink-0 text-sky-200/65' : 'shrink-0 text-amber-200/55'} />
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-[10.5px] ${exists ? 'text-white/72' : 'text-white/40 line-through'}`}>{rel}</span>
                {!exists && <span className="block text-[8.5px] text-amber-200/50">Ruta no disponible; el vínculo se conserva.</span>}
              </span>
              {exists && <ArrowUpRight size={10} className="shrink-0 text-white/30" />}
            </button>
            {inherited && exists && (
              <span className="shrink-0 text-[8px] uppercase tracking-wide text-white/25">Carpeta</span>
            )}
            {onUnlink && (
              <button
                type="button"
                onClick={() => onUnlink(rel)}
                disabled={busy}
                title="Desvincular"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-white/30 hover:bg-white/8 hover:text-white/75 disabled:opacity-40"
              >
                <Unlink size={11} />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}

function DocumentationLinks({
  directNotes,
  folders,
  onOpenNote,
  onUnlinkNote,
  onUnlinkFolder,
  busy,
}) {
  const [folderNotes, setFolderNotes] = useState([])
  const [folderStatus, setFolderStatus] = useState({})
  const [showAll, setShowAll] = useState(false)
  const folderKey = (folders || []).join('\u0000')

  useEffect(() => {
    let alive = true
    const values = folderKey ? folderKey.split('\u0000') : []
    if (!values.length) {
      setFolderNotes([])
      setFolderStatus({})
      return () => {
        alive = false
      }
    }
    Promise.all([
      window.aether.git.folderNotes(values),
      window.aether.git.folderStatus(values),
    ])
      .then(([notes, status]) => {
        if (!alive) return
        setFolderNotes(notes || [])
        setFolderStatus(status || {})
      })
      .catch(() => {
        if (!alive) return
        setFolderNotes([])
        setFolderStatus({})
      })
    return () => {
      alive = false
    }
  }, [folderKey])

  useEffect(() => {
    setShowAll(false)
  }, [folderKey])

  const direct = directNotes || []
  const directSet = new Set(direct)
  const inherited = [...new Set(folderNotes.map((note) => note.rel).filter((rel) => !directSet.has(rel)))]

  if (!direct.length && !folders?.length) {
    return (
      <p className="py-6 text-center text-[11px] text-white/35">
        Los vínculos se guardan en la configuración local, no en Markdown.
      </p>
    )
  }

  return (
    <div className="space-y-3">
      {!!folders?.length && (
        <div>
          <p className="mb-1.5 text-[8.5px] font-bold uppercase tracking-[0.15em] text-white/28">
            Carpetas dinámicas
          </p>
          <div className="space-y-1.5">
            {folders.map((folder) => {
              const exists = folderStatus[folder] !== false
              return (
                <div key={folder} className="flex items-center gap-2 rounded-xl border border-white/8 bg-black/18 p-2">
                  <FolderGit2 size={12} className={exists ? 'shrink-0 text-violet-200/65' : 'shrink-0 text-amber-200/55'} />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[10.5px] ${exists ? 'text-white/70' : 'text-white/40 line-through'}`}>{folder === '.' ? 'Raíz del vault' : folder}</span>
                    <span className="block text-[8.5px] text-white/28">
                      {exists ? 'Incluye notas de todas las subcarpetas' : 'Ruta no disponible; el vínculo se conserva'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onUnlinkFolder(folder)}
                    disabled={busy}
                    title="Desvincular carpeta"
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-white/30 hover:bg-white/8 hover:text-white/75 disabled:opacity-40"
                  >
                    <Unlink size={11} />
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}
      {!!direct.length && (
        <div>
          {!!folders?.length && (
            <p className="mb-1.5 text-[8.5px] font-bold uppercase tracking-[0.15em] text-white/28">
              Notas directas
            </p>
          )}
          <LinkedNotes
            notes={direct}
            onOpenNote={onOpenNote}
            onUnlink={onUnlinkNote}
            busy={busy}
          />
        </div>
      )}
      {!!folders?.length && (
        <div>
          <p className="mb-1.5 text-[8.5px] font-bold uppercase tracking-[0.15em] text-white/28">
            Notas incluidas · {inherited.length}
          </p>
          {inherited.length ? (
            <>
              <LinkedNotes
                notes={showAll ? inherited : inherited.slice(0, 200)}
                onOpenNote={onOpenNote}
                busy={busy}
                inherited
              />
              {!showAll && inherited.length > 200 && (
                <button
                  type="button"
                  onClick={() => setShowAll(true)}
                  className="mt-2 w-full rounded-lg border border-white/8 px-3 py-2 text-[9.5px] text-white/40 hover:bg-white/[0.05] hover:text-white/70"
                >
                  Mostrar {inherited.length - 200} notas más
                </button>
              )}
            </>
          ) : (
            <p className="rounded-xl border border-white/8 bg-black/18 px-3 py-4 text-center text-[10px] text-white/32">
              Esta carpeta no contiene notas Markdown.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

function LocalWorkspace({
  module,
  onOpenNote,
  onOpenTerminal,
  navigation,
  githubRepositories = [],
  onCatalogChange,
  onLinksChanged,
}) {
  const api = window.aether?.git
  const [catalog, setCatalog] = useState({ roots: [], repositories: [], activeRepositoryId: '' })
  const [selectedId, setSelectedId] = useState('')
  const [tab, setTab] = useState('projects')
  const [status, setStatus] = useState(null)
  const [history, setHistory] = useState([])
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const [historyHasMore, setHistoryHasMore] = useState(false)
  const [branches, setBranches] = useState([])
  const [branchesLoaded, setBranchesLoaded] = useState(false)
  const [branch, setBranch] = useState('')
  const [changes, setChanges] = useState([])
  const [selectedCommit, setSelectedCommit] = useState('')
  const [selectedCommitInfo, setSelectedCommitInfo] = useState(null)
  const [selectedFile, setSelectedFile] = useState('')
  const [diff, setDiff] = useState('')
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notePicker, setNotePicker] = useState(false)

  const selected = catalog.repositories.find((repo) => repo.id === selectedId) || null
  const selectedRemote = selected?.githubFullName
    ? githubRepositories.find(
        (repo) => repo.fullName.toLowerCase() === selected.githubFullName.toLowerCase(),
      )
    : null
  const linkedNotes = [
    ...new Set([...(selected?.linkedNotes || []), ...(selectedRemote?.linkedNotes || [])]),
  ]
  const linkedFolders = [
    ...new Set([...(selected?.linkedFolders || []), ...(selectedRemote?.linkedFolders || [])]),
  ]

  const loadCatalog = useCallback(async (preferred = '') => {
    if (!api) return
    const next = await api.catalog()
    setCatalog(next)
    onCatalogChange?.(next)
    setSelectedId((current) => {
      const candidate = preferred || current || next.activeRepositoryId
      return next.repositories.some((repo) => repo.id === candidate)
        ? candidate
        : next.repositories[0]?.id || ''
    })
  }, [api, onCatalogChange])

  const refreshStatus = useCallback(async () => {
    if (!selectedId) return
    setBusy('status')
    setError('')
    try {
      const next = await api.status(selectedId)
      setStatus(next)
      setChanges(next.files)
    } catch (reason) {
      setError(reason.message || 'No se pudo consultar el repositorio.')
    } finally {
      setBusy('')
    }
  }, [api, selectedId])

  useEffect(() => {
    loadCatalog().catch((reason) => setError(reason.message))
  }, [loadCatalog])

  useEffect(() => {
    setStatus(null)
    setHistory([])
    setHistoryLoaded(false)
    setHistoryHasMore(false)
    setBranches([])
    setBranchesLoaded(false)
    setBranch('')
    setChanges([])
    setSelectedCommit('')
    setSelectedCommitInfo(null)
    setSelectedFile('')
    setDiff('')
    setQuery('')
    setNotePicker(false)
    if (selectedId) refreshStatus()
  }, [selectedId, refreshStatus])

  useEffect(() => {
    if (!selectedId || tab !== 'history' || branchesLoaded) return
    setBranchesLoaded(true)
    api
      .branches(selectedId)
      .then(setBranches)
      .catch((reason) => setError(reason.message))
  }, [api, branchesLoaded, selectedId, tab])

  useEffect(() => {
    if (!selectedId || tab !== 'history' || historyLoaded) return
    setHistoryLoaded(true)
    setBusy('history')
    api
      .history(selectedId, 101, { ref: branch, skip: 0 })
      .then((items) => {
        setHistory(items.slice(0, 100))
        setHistoryHasMore(items.length > 100)
      })
      .catch((reason) => setError(reason.message))
      .finally(() => setBusy(''))
  }, [api, branch, historyLoaded, selectedId, tab])

  const filteredHistory = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('es')
    if (!needle) return history
    return history.filter((commit) =>
      `${commit.subject} ${commit.author} ${commit.email} ${commit.hash} ${commit.refs}`
        .toLocaleLowerCase('es')
        .includes(needle),
    )
  }, [history, query])

  const filteredChanges = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('es')
    if (!needle) return changes
    return changes.filter((file) => `${file.code} ${file.file}`.toLocaleLowerCase('es').includes(needle))
  }, [changes, query])

  const changeBranch = (value) => {
    setBranch(value)
    setHistory([])
    setHistoryLoaded(false)
    setHistoryHasMore(false)
    setSelectedCommit('')
    setSelectedCommitInfo(null)
    setSelectedFile('')
    setDiff('')
  }

  const loadMoreHistory = async () => {
    setBusy('history-more')
    setError('')
    try {
      const items = await api.history(selectedId, 101, { ref: branch, skip: history.length })
      setHistory((current) => [...current, ...items.slice(0, 100)])
      setHistoryHasMore(items.length > 100)
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy('')
    }
  }

  const chooseRoot = async () => {
    setBusy('catalog')
    setError('')
    try {
      const result = await api.chooseRoot()
      if (!result?.canceled) {
        setCatalog(result)
        setSelectedId(result.activeRepositoryId || result.repositories[0]?.id || '')
      }
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy('')
    }
  }

  const chooseRepository = async () => {
    setBusy('catalog')
    setError('')
    try {
      const result = await api.chooseRepository()
      if (!result?.canceled) {
        setCatalog(result)
        setSelectedId(result.activeRepositoryId || result.repositories.at(-1)?.id || '')
      }
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy('')
    }
  }

  const refreshRoot = async (root) => {
    setBusy('catalog')
    setError('')
    try {
      const result = await api.refreshRoot(root)
      setCatalog(result)
      setSelectedId((current) => current || result.activeRepositoryId || result.repositories[0]?.id || '')
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy('')
    }
  }

  const chooseRepo = (repo) => {
    setSelectedId(repo.id)
    api.setActive(repo.id).catch((reason) => setError(reason.message))
  }

  const openWorkingFile = async (file) => {
    setTab('changes')
    setSelectedCommit('')
    setSelectedCommitInfo(null)
    setSelectedFile(file.file)
    setChanges(status?.files || [])
    setQuery('')
    setBusy('diff')
    setError('')
    try {
      setDiff(await api.diff(selectedId, { file: file.file }))
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy('')
    }
  }

  const openCommit = async (commit) => {
    setSelectedCommit(commit.hash)
    setSelectedCommitInfo(commit)
    setSelectedFile('')
    setQuery('')
    setTab('changes')
    setBusy('changes')
    setError('')
    try {
      const next = await api.changes(selectedId, commit.hash)
      setChanges(next)
      setDiff(await api.diff(selectedId, { commit: commit.hash }))
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy('')
    }
  }

  const openFile = async (file) => {
    setSelectedFile(file.file)
    setBusy('diff')
    setError('')
    try {
      setDiff(await api.diff(selectedId, { commit: selectedCommit, file: file.file }))
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy('')
    }
  }

  const showWorkingChanges = async () => {
    setTab('changes')
    setSelectedCommit('')
    setSelectedCommitInfo(null)
    setSelectedFile('')
    setQuery('')
    setBusy('changes')
    setError('')
    try {
      const next = await api.changes(selectedId, '')
      setChanges(next)
      setDiff('')
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy('')
    }
  }

  const updateLinks = async (add = [], remove = []) => {
    setBusy('links')
    setError('')
    try {
      await api.setLinks(selectedId, add, remove)
      await loadCatalog(selectedId)
      await onLinksChanged?.()
      if (add.length) setNotePicker(false)
    } catch (reason) {
      setError(reason.message || 'No se pudo guardar el vínculo.')
    } finally {
      setBusy('')
    }
  }

  const updateFolders = async (add = [], remove = []) => {
    setBusy('links')
    setError('')
    try {
      await api.setFolders(selectedId, add, remove)
      await loadCatalog(selectedId)
      await onLinksChanged?.()
      if (add.length) setNotePicker(false)
    } catch (reason) {
      setError(reason.message || 'No se pudo guardar el vínculo de carpeta.')
    } finally {
      setBusy('')
    }
  }

  return (
    <main className="relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto px-[5.5%] pb-[112px] pt-1">
      <Banner
        module={module}
        eyebrow="Git local · solo lectura"
        title="Git Workspace"
        subtitle={
          selected
            ? `${selected.name} · ${shortPath(selected.path)}`
            : 'Registra repositorios o autoriza carpetas concretas'
        }
        actions={
          <>
            {navigation}
            <ActionButton onClick={chooseRoot} disabled={!!busy}>
              <FolderPlus size={13} /> Autorizar carpeta
            </ActionButton>
            <ActionButton onClick={chooseRepository} disabled={!!busy} primary>
              <Plus size={13} /> Registrar repo
            </ActionButton>
          </>
        }
      />

      {error && (
        <div className="mt-3 rounded-xl border border-red-300/15 bg-red-400/[0.07] px-4 py-2.5 text-[11.5px] text-red-100/80">
          {error}
        </div>
      )}

      <div className="mt-4 grid min-h-[520px] flex-1 grid-cols-[220px_minmax(0,1fr)] gap-4 max-lg:grid-cols-1">
        <aside className="glass rounded-2xl p-2.5">
          <div className="mb-2 flex items-center justify-between px-2 py-1">
            <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">
              Repositorios · {catalog.repositories.length}
            </span>
            {busy === 'catalog' && <LoaderCircle size={12} className="animate-spin text-accent" />}
          </div>
          <div className="space-y-1">
            {catalog.repositories.map((repo) => (
              <button
                key={repo.id}
                type="button"
                onClick={() => chooseRepo(repo)}
                className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors ${
                  repo.id === selectedId
                    ? 'border-accent/30 bg-accent/[0.10]'
                    : 'border-transparent hover:border-white/8 hover:bg-white/[0.05]'
                }`}
              >
                <span className="flex items-center gap-2 text-[12px] font-semibold text-white/85">
                  <FolderGit2 size={13} className="shrink-0 text-accent/75" />
                  <span className="truncate">{repo.name}</span>
                </span>
                <span className="mt-1 block truncate pl-5 text-[9.5px] text-white/35">
                  {shortPath(repo.path)}
                </span>
                {!!repo.linkedNotes.length && (
                  <span className="mt-1.5 flex items-center gap-1 pl-5 text-[9px] text-sky-200/55">
                    <Link2 size={9} /> {repo.linkedNotes.length} nota{repo.linkedNotes.length === 1 ? '' : 's'}
                  </span>
                )}
                {!!repo.linkedFolders?.length && (
                  <span className="mt-1.5 flex items-center gap-1 pl-5 text-[9px] text-violet-200/55">
                    <FolderGit2 size={9} /> {repo.linkedFolders.length} carpeta{repo.linkedFolders.length === 1 ? '' : 's'}
                  </span>
                )}
                {repo.githubFullName &&
                  githubRepositories.some(
                    (remote) => remote.fullName.toLowerCase() === repo.githubFullName.toLowerCase(),
                  ) && (
                    <span className="mt-1.5 flex items-center gap-1 pl-5 text-[9px] text-violet-200/55">
                      <Github size={9} /> {repo.githubFullName}
                    </span>
                  )}
              </button>
            ))}
          </div>
          {!catalog.repositories.length && (
            <p className="px-2 py-5 text-center text-[11px] leading-relaxed text-white/38">
              No se escanea el sistema. Autoriza una carpeta o registra un repositorio.
            </p>
          )}
          {!!catalog.roots.length && (
            <div className="mt-3 border-t border-white/8 px-2 pt-3">
              <span className="text-[8.5px] font-bold uppercase tracking-[0.16em] text-white/28">
                Carpetas autorizadas
              </span>
              <div className="mt-1.5 space-y-1">
                {catalog.roots.map((root) => (
                  <button
                    key={root}
                    type="button"
                    onClick={() => refreshRoot(root)}
                    disabled={!!busy}
                    title={`Detectar repositorios de nuevo en ${root}`}
                    className="flex w-full items-center gap-1.5 rounded-lg px-1 py-1.5 text-left text-[9px] text-white/35 hover:bg-white/[0.05] hover:text-white/65 disabled:opacity-40"
                  >
                    <RefreshCw size={9} className="shrink-0" />
                    <span className="truncate">{shortPath(root)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        <section className="flex min-w-0 flex-col">
          <div className="glass flex flex-wrap items-center gap-1 rounded-xl p-1.5">
            {TABS.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-semibold transition-colors ${
                    tab === item.id ? 'bg-white/10 text-white' : 'text-white/45 hover:text-white/80'
                  }`}
                >
                  <Icon size={13} /> {item.label}
                </button>
              )
            })}
            {tab === 'history' && (
              <select
                value={branch}
                onChange={(event) => changeBranch(event.target.value)}
                className="ml-auto max-w-[190px] rounded-lg border border-white/10 bg-[#13161b] px-2 py-1.5 text-[10px] text-white/65 outline-none"
                title="Filtrar historial por rama"
              >
                <option value="">Todas las ramas</option>
                {branches
                  .filter((item) => item.kind !== 'tag')
                  .map((item) => (
                    <option key={`${item.kind}-${item.name}`} value={item.name}>
                      {item.name}
                    </option>
                  ))}
              </select>
            )}
            {(tab === 'history' || tab === 'changes') && (
              <label className={`${tab === 'changes' ? 'ml-auto' : ''} flex min-w-[190px] items-center gap-2 rounded-lg border border-white/10 bg-black/20 px-2.5 py-1.5`}>
                <Search size={12} className="text-white/35" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={tab === 'history' ? 'Autor, mensaje o hash…' : 'Filtrar archivos…'}
                  className="min-w-0 flex-1 bg-transparent text-[10.5px] text-white/80 outline-none placeholder:text-white/28"
                  style={{ userSelect: 'text' }}
                />
              </label>
            )}
          </div>

          {!selected ? (
            <div className="glass mt-3 grid flex-1 place-items-center rounded-2xl">
              <Empty>Registra un repositorio para comenzar.</Empty>
            </div>
          ) : tab === 'projects' ? (
            <div className="mt-3 grid grid-cols-2 gap-3 max-xl:grid-cols-1">
              <div className="glass rounded-2xl p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">
                      Estado actual
                    </p>
                    <h2 className="mt-1.5 font-display text-xl font-bold">{selected.name}</h2>
                    <p className="mt-1 break-all font-mono text-[10px] text-white/38">{selected.path}</p>
                  </div>
                  <ActionButton onClick={refreshStatus} disabled={!!busy} title="Actualizar bajo demanda">
                    <RefreshCw size={12} className={busy === 'status' ? 'animate-spin' : ''} />
                    Actualizar
                  </ActionButton>
                </div>
                {status && (
                  <div className="mt-5 grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-white/8 bg-black/18 p-3">
                      <span className="flex items-center gap-1.5 text-[9px] uppercase tracking-wider text-white/35">
                        <GitBranch size={11} /> Rama
                      </span>
                      <strong className="mt-1.5 block truncate text-[12px] text-white/85">{status.branch}</strong>
                    </div>
                    <div className="rounded-xl border border-white/8 bg-black/18 p-3">
                      <span className="flex items-center gap-1.5 text-[9px] uppercase tracking-wider text-white/35">
                        {status.clean ? <CheckCircle2 size={11} /> : <FileCode2 size={11} />} Estado
                      </span>
                      <strong className={`mt-1.5 block text-[12px] ${status.clean ? 'text-emerald-200/80' : 'text-amber-200/80'}`}>
                        {status.clean ? 'Limpio' : `${status.files.length} cambio${status.files.length === 1 ? '' : 's'}`}
                      </strong>
                    </div>
                  </div>
                )}
                {status?.lastCommit?.hash && (
                  <div className="mt-3 rounded-xl border border-white/8 bg-black/18 p-3">
                    <span className="font-mono text-[10px] text-accent/70">{status.lastCommit.shortHash}</span>
                    <p className="mt-1 text-[12px] text-white/78">{status.lastCommit.subject}</p>
                    <p className="mt-1 text-[9.5px] text-white/35">
                      {status.lastCommit.author} · {dateText(status.lastCommit.date)}
                    </p>
                  </div>
                )}
                {!!status?.files?.length && (
                  <div className="mt-3 rounded-xl border border-white/8 bg-black/18 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[9px] uppercase tracking-wider text-white/35">
                        <FileCode2 size={11} /> Archivos modificados
                      </span>
                      <button
                        type="button"
                        onClick={showWorkingChanges}
                        className="text-[9.5px] text-accent/70 hover:text-accent"
                      >
                        Ver todos
                      </button>
                    </div>
                    <div className="mt-2 space-y-0.5">
                      {status.files.slice(0, 8).map((file) => (
                        <button
                          key={file.file}
                          type="button"
                          onClick={() => openWorkingFile(file)}
                          className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-white/[0.06]"
                        >
                          <span className="w-6 shrink-0 font-mono text-[9px] text-amber-200/70">{file.code}</span>
                          <span className="truncate font-mono text-[9.5px] text-white/58">{file.file}</span>
                        </button>
                      ))}
                      {status.files.length > 8 && (
                        <span className="block px-1.5 pt-1 text-[9px] text-white/30">
                          y {status.files.length - 8} más
                        </span>
                      )}
                    </div>
                  </div>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <ActionButton onClick={() => onOpenTerminal(selected.path)}>
                    <SquareTerminal size={12} /> Abrir terminal
                  </ActionButton>
                  <ActionButton onClick={() => setNotePicker((value) => !value)}>
                    <Link2 size={12} /> Vincular documentación
                  </ActionButton>
                </div>
              </div>

              <div className="glass rounded-2xl p-5">
                <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">
                  Documentación vinculada
                </p>
                <div className="mt-3">
                  <DocumentationLinks
                    directNotes={linkedNotes}
                    folders={linkedFolders}
                    onOpenNote={onOpenNote}
                    onUnlinkNote={(rel) => updateLinks([], [rel])}
                    onUnlinkFolder={(folder) => updateFolders([], [folder])}
                    busy={busy === 'links'}
                  />
                </div>
                {notePicker && (
                  <DocumentationPicker
                    linkedNotes={linkedNotes}
                    linkedFolders={linkedFolders}
                    onApply={(rels) => updateLinks(rels, [])}
                    onApplyFolders={(folders) => updateFolders(folders, [])}
                    onClose={() => setNotePicker(false)}
                    busy={busy === 'links'}
                  />
                )}
              </div>

              {!!status?.worktrees?.length && (
                <div className="glass col-span-full rounded-2xl p-5">
                  <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">
                    Worktrees autorizados · {status.worktrees.length}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2 max-xl:grid-cols-1">
                    {status.worktrees.map((worktree) => (
                      <div key={worktree.path} className="rounded-xl border border-white/8 bg-black/18 p-3">
                        <span className="flex items-center gap-2 text-[11px] text-white/75">
                          <GitBranch size={11} className="text-accent/65" /> {worktree.branch}
                        </span>
                        <span className="mt-1 block truncate font-mono text-[9px] text-white/32">
                          {shortPath(worktree.path)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : tab === 'history' ? (
            <div className="glass mt-3 min-h-0 flex-1 overflow-hidden rounded-2xl">
              <GitHistoryGraph
                commits={filteredHistory}
                busy={busy === 'history' || busy === 'history-more'}
                selectedHash={selectedCommit}
                onSelect={openCommit}
                hasMore={!query && historyHasMore}
                onLoadMore={loadMoreHistory}
                disconnected={!!query}
                emptyText={
                  query
                    ? 'Ningún commit coincide con la búsqueda.'
                    : 'Este repositorio todavía no tiene commits.'
                }
              />
            </div>
          ) : (
            <div className="mt-3 grid min-h-0 flex-1 grid-cols-[280px_minmax(0,1fr)] gap-3 max-xl:grid-cols-1">
              <div className="glass min-h-0 overflow-hidden rounded-2xl">
                <div className="flex items-center justify-between border-b border-white/8 px-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate text-[10px] font-semibold text-white/60">
                      {selectedCommitInfo?.subject || (selectedCommit ? `Commit ${selectedCommit.slice(0, 8)}` : 'Árbol de trabajo')}
                    </span>
                    {selectedCommitInfo && (
                      <span className="mt-0.5 block truncate text-[8.5px] text-white/30">
                        {selectedCommit.slice(0, 8)} · {selectedCommitInfo.author} · {dateText(selectedCommitInfo.date)}
                      </span>
                    )}
                  </span>
                  {selectedCommit && (
                    <button
                      type="button"
                      onClick={showWorkingChanges}
                      className="text-[9.5px] text-accent/70 hover:text-accent"
                    >
                      Ver actuales
                    </button>
                  )}
                </div>
                <div className="max-h-[520px] overflow-y-auto p-1.5">
                  {filteredChanges.map((file, index) => (
                    <button
                      key={`${file.file}-${index}`}
                      type="button"
                      onClick={() => openFile(file)}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left ${
                        selectedFile === file.file ? 'bg-accent/[0.10]' : 'hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="w-6 shrink-0 font-mono text-[9px] text-amber-200/70">{file.code}</span>
                      <span className="truncate font-mono text-[9.5px] text-white/62">{file.file}</span>
                    </button>
                  ))}
                  {!filteredChanges.length && !busy && (
                    <p className="px-3 py-8 text-center text-[10.5px] text-white/35">No hay archivos para mostrar.</p>
                  )}
                </div>
              </div>
              <div className="glass min-h-[420px] overflow-auto rounded-2xl">
                {busy === 'diff' || busy === 'changes' ? (
                  <div className="grid h-full place-items-center text-white/40">
                    <LoaderCircle size={20} className="animate-spin" />
                  </div>
                ) : (
                  <GitDiffViewer text={diff} />
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}

function WorkspaceSwitch({ view, onChange }) {
  return (
    <div className="flex items-center rounded-lg border border-white/10 bg-black/20 p-0.5">
      {[
        ['local', 'Locales', FolderGit2],
        ['github', 'GitHub', Github],
        ['linked', 'Vinculados', Link2],
      ].map(([id, label, Icon]) => (
        <button
          key={id}
          type="button"
          onClick={() => onChange(id)}
          className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[10px] font-semibold transition-colors ${
            view === id ? 'bg-white/12 text-white' : 'text-white/45 hover:text-white/75'
          }`}
        >
          <Icon size={11} /> {label}
        </button>
      ))}
    </div>
  )
}

function GitHubWorkspace({
  module,
  catalog,
  localRepositories,
  onOpenNote,
  onRefresh,
  navigation,
}) {
  const api = window.aether?.github
  const repositories = catalog.repositories || []
  const [selectedId, setSelectedId] = useState(catalog.activeRepositoryId || repositories[0]?.id || '')
  const [tab, setTab] = useState('projects')
  const [history, setHistory] = useState([])
  const [branches, setBranches] = useState([])
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const [historyHasMore, setHistoryHasMore] = useState(false)
  const [branchesLoaded, setBranchesLoaded] = useState(false)
  const [branch, setBranch] = useState('')
  const [changes, setChanges] = useState([])
  const [selectedCommit, setSelectedCommit] = useState('')
  const [selectedCommitInfo, setSelectedCommitInfo] = useState(null)
  const [selectedFile, setSelectedFile] = useState('')
  const [diff, setDiff] = useState('')
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notePicker, setNotePicker] = useState(false)

  const selected =
    repositories.find((repo) => repo.id === selectedId) ||
    repositories.find((repo) => repo.id === catalog.activeRepositoryId) ||
    repositories[0] ||
    null
  const localMatch = selected
    ? localRepositories.find(
        (repo) => repo.githubFullName?.toLowerCase() === selected.fullName.toLowerCase(),
      )
    : null
  const linkedNotes = [
    ...new Set([...(selected?.linkedNotes || []), ...(localMatch?.linkedNotes || [])]),
  ]
  const linkedFolders = [
    ...new Set([...(selected?.linkedFolders || []), ...(localMatch?.linkedFolders || [])]),
  ]

  useEffect(() => {
    if (!repositories.some((repo) => repo.id === selectedId)) {
      setSelectedId(catalog.activeRepositoryId || repositories[0]?.id || '')
    }
  }, [catalog.activeRepositoryId, repositories, selectedId])

  useEffect(() => {
    setHistory([])
    setBranches([])
    setHistoryLoaded(false)
    setHistoryHasMore(false)
    setBranchesLoaded(false)
    setBranch(selected?.defaultBranch || '')
    setChanges([])
    setSelectedCommit('')
    setSelectedCommitInfo(null)
    setSelectedFile('')
    setDiff('')
    setQuery('')
    setNotePicker(false)
  }, [selected?.id, selected?.defaultBranch])

  useEffect(() => {
    if (!selected || (tab !== 'projects' && tab !== 'history') || branchesLoaded) return
    const showBusy = tab === 'projects'
    setBranchesLoaded(true)
    if (showBusy) setBusy('branches')
    api
      .branches(selected.fullName, false)
      .then(setBranches)
      .catch((reason) => setError(reason.message))
      .finally(() => {
        if (showBusy) setBusy('')
      })
  }, [api, branchesLoaded, selected, tab])

  useEffect(() => {
    if (!selected || tab !== 'history' || historyLoaded) return
    setHistoryLoaded(true)
    setBusy('history')
    setError('')
    api
      .history(selected.fullName, branch || selected.defaultBranch, 100, false)
      .then((items) => {
        setHistory(items)
        setHistoryHasMore(items.length === 100)
      })
      .catch((reason) => setError(reason.message))
      .finally(() => setBusy(''))
  }, [api, branch, historyLoaded, selected, tab])

  const chooseRepo = (repo) => {
    setSelectedId(repo.id)
    window.aether?.git?.setActive(repo.id).catch((reason) => setError(reason.message))
  }

  const refreshRepository = async () => {
    if (!selected) return
    setBusy('refresh')
    setError('')
    try {
      const [nextBranches, nextHistory] = await Promise.all([
        api.branches(selected.fullName, true),
        api.history(selected.fullName, branch || selected.defaultBranch, 100, true),
      ])
      setBranches(nextBranches)
      setBranchesLoaded(true)
      setHistory(nextHistory)
      setHistoryLoaded(true)
      setHistoryHasMore(nextHistory.length === 100)
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy('')
    }
  }

  const changeBranch = (value) => {
    setBranch(value)
    setHistory([])
    setHistoryLoaded(false)
    setHistoryHasMore(false)
    setChanges([])
    setSelectedCommit('')
    setSelectedCommitInfo(null)
    setSelectedFile('')
    setDiff('')
  }

  const openCommit = async (commit) => {
    setSelectedCommit(commit.hash)
    setSelectedCommitInfo(commit)
    setSelectedFile('')
    setQuery('')
    setTab('changes')
    setBusy('changes')
    setError('')
    try {
      const [next, text] = await Promise.all([
        api.changes(selected.fullName, commit.hash, false),
        api.diff(selected.fullName, commit.hash, '', false),
      ])
      setChanges(next)
      setDiff(text)
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy('')
    }
  }

  const loadMoreHistory = async () => {
    setBusy('history-more')
    setError('')
    try {
      const items = await api.history(
        selected.fullName,
        branch || selected.defaultBranch,
        100,
        false,
        history.length,
      )
      setHistory((current) => [...current, ...items])
      setHistoryHasMore(items.length === 100)
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy('')
    }
  }

  const openFile = async (file) => {
    setSelectedFile(file.file)
    setBusy('diff')
    setError('')
    try {
      setDiff(await api.diff(selected.fullName, selectedCommit, file.file, false))
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy('')
    }
  }

  const updateLinks = async (add = [], remove = []) => {
    setBusy('links')
    setError('')
    try {
      await window.aether.git.setLinks(selected.id, add, remove)
      await onRefresh(false)
      if (add.length) setNotePicker(false)
    } catch (reason) {
      setError(reason.message || 'No se pudo guardar el vínculo.')
    } finally {
      setBusy('')
    }
  }

  const updateFolders = async (add = [], remove = []) => {
    setBusy('links')
    setError('')
    try {
      await window.aether.git.setFolders(selected.id, add, remove)
      await onRefresh(false)
      if (add.length) setNotePicker(false)
    } catch (reason) {
      setError(reason.message || 'No se pudo guardar el vínculo de carpeta.')
    } finally {
      setBusy('')
    }
  }

  const filteredHistory = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('es')
    if (!needle) return history
    return history.filter((commit) =>
      `${commit.subject} ${commit.author} ${commit.email} ${commit.hash}`
        .toLocaleLowerCase('es')
        .includes(needle),
    )
  }, [history, query])

  const filteredChanges = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('es')
    if (!needle) return changes
    return changes.filter((file) =>
      `${file.code} ${file.file}`.toLocaleLowerCase('es').includes(needle),
    )
  }, [changes, query])

  const auth = catalog.auth || {}
  const authInstructions = auth.instructions || []

  return (
    <main className="relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto px-[5.5%] pb-[112px] pt-1">
      <Banner
        module={module}
        eyebrow="GitHub CLI · API de solo lectura"
        title="Git Workspace"
        subtitle={
          auth.authenticated
            ? `${auth.account || catalog.account} · ${repositories.length} repositorios accesibles`
            : 'GitHub CLI necesita una sesión autenticada'
        }
        actions={
          <>
            {navigation}
            <ActionButton onClick={() => onRefresh(true)} disabled={!!busy}>
              <RefreshCw size={12} className={busy === 'catalog' ? 'animate-spin' : ''} />
              Actualizar GitHub
            </ActionButton>
          </>
        }
      />

      {error && (
        <div className="mt-3 rounded-xl border border-red-300/15 bg-red-400/[0.07] px-4 py-2.5 text-[11.5px] text-red-100/80">
          {error}
        </div>
      )}

      {!auth.authenticated && !repositories.length ? (
        <div className="glass mt-4 grid min-h-[420px] place-items-center rounded-2xl p-8 text-center">
          <div className="max-w-xl">
            <WifiOff size={30} className="mx-auto text-white/35" />
            <h2 className="mt-4 font-display text-xl font-bold text-white/85">
              {auth.installed ? 'GitHub CLI no está conectado' : 'GitHub CLI no está instalado'}
            </h2>
            <p className="mt-2 text-[11px] leading-relaxed text-white/45">
              Aether no instala paquetes ni modifica la autenticación. Ejecuta estas instrucciones en una terminal y después pulsa Actualizar GitHub.
            </p>
            <div className="mt-4 space-y-2 text-left">
              {authInstructions.map((instruction) => (
                <code key={instruction} className="block rounded-lg bg-black/30 px-3 py-2 text-[10.5px] text-accent/75">
                  {instruction}
                </code>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-4 grid min-h-[520px] flex-1 grid-cols-[240px_minmax(0,1fr)] gap-4 max-lg:grid-cols-1">
          <aside className="glass rounded-2xl p-2.5">
            <div className="mb-2 flex items-center justify-between px-2 py-1">
              <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">
                GitHub · {repositories.length}
              </span>
              {catalog.refreshedAt > 0 && (
                <span title={dateText(catalog.refreshedAt)} className="text-[8.5px] text-white/25">
                  caché
                </span>
              )}
            </div>
            <div className="space-y-1">
              {repositories.map((repo) => {
                const matched = localRepositories.some(
                  (local) => local.githubFullName?.toLowerCase() === repo.fullName.toLowerCase(),
                )
                return (
                  <button
                    key={repo.id}
                    type="button"
                    onClick={() => chooseRepo(repo)}
                    className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      repo.id === selected?.id
                        ? 'border-violet-300/30 bg-violet-300/[0.09]'
                        : 'border-transparent hover:border-white/8 hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-[11.5px] font-semibold text-white/85">
                      <Github size={13} className="shrink-0 text-violet-200/70" />
                      <span className="truncate">{repo.fullName}</span>
                    </span>
                    <span className="mt-1 flex gap-2 pl-5 text-[8.5px] uppercase tracking-wide text-white/32">
                      <span>{repo.visibility}</span>
                      {matched && <span className="text-emerald-200/55">también local</span>}
                      {!!repo.linkedNotes?.length && <span>{repo.linkedNotes.length} nota(s)</span>}
                      {!!repo.linkedFolders?.length && <span>{repo.linkedFolders.length} carpeta(s)</span>}
                    </span>
                  </button>
                )
              })}
            </div>
          </aside>

          <section className="flex min-w-0 flex-col">
            <div className="glass flex flex-wrap items-center gap-1 rounded-xl p-1.5">
              {TABS.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-semibold ${
                      tab === item.id ? 'bg-white/10 text-white' : 'text-white/45 hover:text-white/80'
                    }`}
                  >
                    <Icon size={13} /> {item.label}
                  </button>
                )
              })}
              {tab === 'history' && (
                <select
                  value={branch}
                  onChange={(event) => changeBranch(event.target.value)}
                  className="ml-auto rounded-lg border border-white/10 bg-[#13161b] px-2 py-1.5 text-[10px] text-white/65 outline-none"
                >
                  {(branches.length ? branches : [{ name: selected?.defaultBranch || branch }]).map((item) => (
                    <option key={item.name} value={item.name}>{item.name}</option>
                  ))}
                </select>
              )}
              {(tab === 'history' || tab === 'changes') && (
                <label className={`${tab === 'changes' ? 'ml-auto' : ''} flex min-w-[180px] items-center gap-2 rounded-lg border border-white/10 bg-black/20 px-2.5 py-1.5`}>
                  <Search size={12} className="text-white/35" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={tab === 'history' ? 'Autor, mensaje o hash…' : 'Filtrar archivos…'}
                    className="min-w-0 flex-1 bg-transparent text-[10.5px] outline-none placeholder:text-white/28"
                    style={{ userSelect: 'text' }}
                  />
                </label>
              )}
            </div>

            {!selected ? (
              <div className="glass mt-3 grid flex-1 place-items-center rounded-2xl">
                <Empty>No hay repositorios en la caché. Pulsa Actualizar GitHub.</Empty>
              </div>
            ) : tab === 'projects' ? (
              <div className="mt-3 grid grid-cols-2 gap-3 max-xl:grid-cols-1">
                <div className="glass rounded-2xl p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-violet-200/45">
                        Repositorio remoto
                      </p>
                      <h2 className="mt-1.5 truncate font-display text-xl font-bold">{selected.fullName}</h2>
                      <p className="mt-2 text-[11px] leading-relaxed text-white/45">
                        {selected.description || 'Sin descripción.'}
                      </p>
                    </div>
                    <ActionButton onClick={refreshRepository} disabled={!!busy}>
                      <RefreshCw size={12} className={busy === 'refresh' ? 'animate-spin' : ''} /> Actualizar
                    </ActionButton>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-white/8 bg-black/18 p-3">
                      <span className="text-[9px] uppercase tracking-wider text-white/35">Rama principal</span>
                      <strong className="mt-1 block text-[12px] text-white/80">{selected.defaultBranch}</strong>
                    </div>
                    <div className="rounded-xl border border-white/8 bg-black/18 p-3">
                      <span className="text-[9px] uppercase tracking-wider text-white/35">Visibilidad</span>
                      <strong className="mt-1 block text-[12px] capitalize text-white/80">{selected.visibility}</strong>
                    </div>
                    <div className="rounded-xl border border-white/8 bg-black/18 p-3">
                      <span className="text-[9px] uppercase tracking-wider text-white/35">Lenguaje</span>
                      <strong className="mt-1 block text-[12px] text-white/80">{selected.language || '—'}</strong>
                    </div>
                    <div className="rounded-xl border border-white/8 bg-black/18 p-3">
                      <span className="text-[9px] uppercase tracking-wider text-white/35">Ramas</span>
                      <strong className="mt-1 block text-[12px] text-white/80">{busy === 'branches' ? '…' : branches.length}</strong>
                    </div>
                  </div>
                  {localMatch && (
                    <div className="mt-3 rounded-xl border border-emerald-300/12 bg-emerald-300/[0.05] p-3">
                      <span className="text-[9px] uppercase tracking-wide text-emerald-200/55">Copia local detectada</span>
                      <p className="mt-1 truncate font-mono text-[9.5px] text-white/48">{localMatch.path}</p>
                    </div>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <ActionButton onClick={() => window.aether.vault.openExternal(selected.url)}>
                      <ArrowUpRight size={12} /> Abrir en GitHub
                    </ActionButton>
                    <ActionButton onClick={() => setNotePicker((value) => !value)}>
                      <Link2 size={12} /> Vincular documentación
                    </ActionButton>
                  </div>
                </div>

                <div className="glass rounded-2xl p-5">
                  <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">
                    Documentación vinculada
                  </p>
                  <div className="mt-3">
                    <DocumentationLinks
                      directNotes={linkedNotes}
                      folders={linkedFolders}
                      onOpenNote={onOpenNote}
                      onUnlinkNote={(rel) => updateLinks([], [rel])}
                      onUnlinkFolder={(folder) => updateFolders([], [folder])}
                      busy={busy === 'links'}
                    />
                  </div>
                  {notePicker && (
                    <DocumentationPicker
                      linkedNotes={linkedNotes}
                      linkedFolders={linkedFolders}
                      onApply={(rels) => updateLinks(rels, [])}
                      onApplyFolders={(folders) => updateFolders(folders, [])}
                      onClose={() => setNotePicker(false)}
                      busy={busy === 'links'}
                    />
                  )}
                </div>
              </div>
            ) : tab === 'history' ? (
              <div className="glass mt-3 min-h-0 flex-1 overflow-hidden rounded-2xl">
                <GitHistoryGraph
                  commits={filteredHistory}
                  busy={busy === 'history' || busy === 'history-more'}
                  selectedHash={selectedCommit}
                  onSelect={openCommit}
                hasMore={!query && historyHasMore}
                onLoadMore={loadMoreHistory}
                disconnected={!!query}
                  emptyText={query ? 'Ningún commit coincide con la búsqueda.' : 'No hay commits para mostrar.'}
                />
              </div>
            ) : (
              <div className="mt-3 grid min-h-0 flex-1 grid-cols-[290px_minmax(0,1fr)] gap-3 max-xl:grid-cols-1">
                <div className="glass min-h-0 overflow-hidden rounded-2xl">
                  <div className="border-b border-white/8 px-3 py-2">
                    <span className="block truncate text-[10px] font-semibold text-white/60">
                      {selectedCommitInfo?.subject || (selectedCommit ? `Commit ${selectedCommit.slice(0, 8)} · GitHub` : 'Elige un commit en Historial')}
                    </span>
                    {selectedCommitInfo && (
                      <span className="mt-0.5 block truncate text-[8.5px] text-white/30">
                        {selectedCommit.slice(0, 8)} · {selectedCommitInfo.author} · {dateText(selectedCommitInfo.date)}
                      </span>
                    )}
                  </div>
                  <div className="max-h-[520px] overflow-y-auto p-1.5">
                    {filteredChanges.map((file, index) => (
                      <button key={`${file.file}-${index}`} type="button" onClick={() => openFile(file)} className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left ${selectedFile === file.file ? 'bg-violet-300/[0.10]' : 'hover:bg-white/[0.05]'}`}>
                        <span className="w-14 shrink-0 truncate text-[8.5px] uppercase text-amber-200/65">{file.code}</span>
                        <span className="truncate font-mono text-[9.5px] text-white/62">{file.file}</span>
                      </button>
                    ))}
                    {!filteredChanges.length && !busy && <p className="px-3 py-8 text-center text-[10.5px] text-white/35">No hay archivos para mostrar.</p>}
                  </div>
                </div>
                <div className="glass min-h-[420px] overflow-auto rounded-2xl">
                  {busy === 'diff' || busy === 'changes' ? (
                    <div className="grid h-full place-items-center"><LoaderCircle size={20} className="animate-spin text-white/40" /></div>
                  ) : <GitDiffViewer text={diff} />}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  )
}

function LinkedWorkspace({
  module,
  localCatalog,
  githubCatalog,
  onOpenNote,
  onSelect,
  onRefresh,
  navigation,
}) {
  const [busyProject, setBusyProject] = useState('')
  const [error, setError] = useState('')
  const remoteByName = new Map(
    (githubCatalog.repositories || []).map((repo) => [repo.fullName.toLowerCase(), repo]),
  )
  const consumed = new Set()
  const projects = []
  for (const local of localCatalog.repositories || []) {
    const remote = local.githubFullName ? remoteByName.get(local.githubFullName.toLowerCase()) : null
    if (remote) consumed.add(remote.id)
    const linkedNotes = [...new Set([...(local.linkedNotes || []), ...(remote?.linkedNotes || [])])]
    const linkedFolders = [
      ...new Set([...(local.linkedFolders || []), ...(remote?.linkedFolders || [])]),
    ]
    if (linkedNotes.length || linkedFolders.length) {
      projects.push({ id: local.id, local, remote, linkedNotes, linkedFolders })
    }
  }
  for (const remote of githubCatalog.repositories || []) {
    if (
      consumed.has(remote.id) ||
      (!remote.linkedNotes?.length && !remote.linkedFolders?.length)
    ) continue
    projects.push({
      id: remote.id,
      local: null,
      remote,
      linkedNotes: remote.linkedNotes || [],
      linkedFolders: remote.linkedFolders || [],
    })
  }

  const unlink = async (project, rel) => {
    setBusyProject(project.id)
    setError('')
    try {
      await window.aether.git.setLinks(project.id, [], [rel])
      await onRefresh(false)
    } catch (reason) {
      setError(reason.message || 'No se pudo desvincular la nota.')
    } finally {
      setBusyProject('')
    }
  }

  const unlinkFolder = async (project, folder) => {
    setBusyProject(project.id)
    setError('')
    try {
      await window.aether.git.setFolders(project.id, [], [folder])
      await onRefresh(false)
    } catch (reason) {
      setError(reason.message || 'No se pudo desvincular la carpeta.')
    } finally {
      setBusyProject('')
    }
  }

  return (
    <main className="relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto px-[5.5%] pb-[112px] pt-1">
      <Banner
        module={module}
        eyebrow="Documentación del vault · local y remota"
        title="Git Workspace"
        subtitle={`${projects.length} proyecto${projects.length === 1 ? '' : 's'} con documentación vinculada`}
        actions={navigation}
      />
      {error && (
        <div className="mt-3 rounded-xl border border-red-300/15 bg-red-400/[0.07] px-4 py-2.5 text-[11px] text-red-100/80">
          {error}
        </div>
      )}
      <div className="mt-4 grid grid-cols-3 gap-3 max-xl:grid-cols-2 max-md:grid-cols-1">
        {projects.map((project) => {
          const title = project.remote?.fullName || project.local?.name
          return (
            <div key={project.id} className="glass rounded-2xl p-4">
              <button type="button" onClick={() => onSelect(project)} className="w-full text-left">
                <span className="flex items-center gap-2">
                  {project.remote ? <Github size={14} className="text-violet-200/70" /> : <FolderGit2 size={14} className="text-accent/70" />}
                  <strong className="min-w-0 flex-1 truncate text-[12px] text-white/82">{title}</strong>
                  <ArrowUpRight size={11} className="text-white/30" />
                </span>
                <span className="mt-2 flex gap-2 text-[8.5px] uppercase tracking-wide text-white/30">
                  {project.local && <span>local</span>}
                  {project.remote && <span>GitHub</span>}
                </span>
              </button>
              <div className="mt-3 border-t border-white/8 pt-3">
                <DocumentationLinks
                  directNotes={project.linkedNotes}
                  folders={project.linkedFolders}
                  onOpenNote={onOpenNote}
                  onUnlinkNote={(rel) => unlink(project, rel)}
                  onUnlinkFolder={(folder) => unlinkFolder(project, folder)}
                  busy={busyProject === project.id}
                />
              </div>
            </div>
          )
        })}
      </div>
      {!projects.length && <div className="glass mt-4 grid min-h-[360px] place-items-center rounded-2xl"><Empty>No hay repositorios vinculados con notas.</Empty></div>}
    </main>
  )
}

export default function GitWorkspace({ module, onOpenNote, onOpenTerminal, initialView = '' }) {
  const requestedView = ['local', 'github', 'linked'].includes(initialView) ? initialView : 'local'
  const [view, setView] = useState(requestedView)
  const [localCatalog, setLocalCatalog] = useState({ roots: [], repositories: [], activeRepositoryId: '' })
  const [githubCatalog, setGithubCatalog] = useState({ auth: {}, repositories: [], activeRepositoryId: '', refreshedAt: 0 })
  const [error, setError] = useState('')

  const loadCatalogs = useCallback(async (refreshGithub = false) => {
    setError('')
    const [localResult, remoteResult] = await Promise.allSettled([
        window.aether.git.catalog(),
        refreshGithub ? window.aether.github.refresh() : window.aether.github.catalog(),
      ])
    if (localResult.status === 'fulfilled') setLocalCatalog(localResult.value)
    if (remoteResult.status === 'fulfilled') {
      setGithubCatalog(remoteResult.value)
    } else {
      setError(remoteResult.reason?.message || 'No se pudo consultar GitHub.')
      const auth = await window.aether.github.authStatus().catch(() => ({}))
      setGithubCatalog((current) => ({ ...current, auth }))
    }
    if (localResult.status === 'rejected') {
      setError(localResult.reason?.message || 'No se pudo consultar los repositorios locales.')
    }
  }, [])

  useEffect(() => {
    loadCatalogs(false)
  }, [loadCatalogs])

  useEffect(() => {
    if (['local', 'github', 'linked'].includes(initialView)) setView(initialView)
  }, [initialView])

  const navigation = <WorkspaceSwitch view={view} onChange={setView} />

  if (view === 'github') {
    return (
      <GitHubWorkspace
        module={module}
        catalog={githubCatalog}
        localRepositories={localCatalog.repositories || []}
        onOpenNote={onOpenNote}
        onRefresh={loadCatalogs}
        navigation={navigation}
      />
    )
  }

  if (view === 'linked') {
    return (
      <LinkedWorkspace
        module={module}
        localCatalog={localCatalog}
        githubCatalog={githubCatalog}
        onOpenNote={onOpenNote}
        onRefresh={loadCatalogs}
        navigation={navigation}
        onSelect={(project) => {
          const target = project.local?.id || project.remote?.id
          window.aether.git.setActive(target).catch(() => {})
          setView(project.local ? 'local' : 'github')
        }}
      />
    )
  }

  return (
    <>
      {error && (
        <div className="fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-xl border border-red-300/15 bg-[#30191d] px-4 py-2 text-[11px] text-red-100/80">
          {error}
        </div>
      )}
      <LocalWorkspace
        module={module}
        onOpenNote={onOpenNote}
        onOpenTerminal={onOpenTerminal}
        navigation={navigation}
        githubRepositories={githubCatalog.repositories || []}
        onCatalogChange={setLocalCatalog}
        onLinksChanged={loadCatalogs}
      />
    </>
  )
}
