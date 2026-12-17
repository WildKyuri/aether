import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CornerDownLeft,
  FileImage,
  FileText,
  Folder,
  FolderOpen,
  ReplaceAll,
  Search as SearchIcon,
  TextSearch,
} from 'lucide-react'
import { vault } from '../lib/api'
import { modules } from '../modules'
import { relativeTime } from '../lib/date'
import { formatBytes } from '../lib/format'

const MODES = [
  { id: 'notes', label: 'Notas', icon: FileText, action: 'Busca por nombre o ruta' },
  { id: 'paths', label: 'Rutas', icon: FolderOpen, action: 'Abre la carpeta o el archivo' },
  { id: 'media', label: 'Imágenes y PDF', icon: FileImage, action: 'Busca imágenes y PDFs por nombre o ruta' },
  { id: 'text', label: 'Texto', icon: TextSearch, action: 'Busca con ripgrep dentro del vault' },
  { id: 'replace', label: 'Reemplazar', icon: ReplaceAll, action: 'Vista previa antes de modificar' },
]

function highlight(text, q) {
  if (!q) return text
  const i = text.toLowerCase().indexOf(q.toLowerCase())
  if (i === -1) return text
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  )
}

// Una carpeta hereda la sección del dock si pertenece a su rama; así se
// conservan el banner y las notas fijas de esa sección.
function routeForFolder(rel = '') {
  let best = null
  for (const m of modules) {
    if (!m.folder) continue
    if (rel === m.folder || rel.startsWith(`${m.folder}/`)) {
      if (!best || m.folder.length > best.folder.length) best = m
    }
  }
  if (best) {
    const sub = rel.slice(best.folder.length).replace(/^\//, '')
    return sub ? `${best.id}/${sub}` : best.id
  }
  return `carpeta/${rel}`
}

const kindLabel = (kind) => (kind === 'folder' ? 'carpeta' : kind === 'pdf' ? 'PDF' : 'imagen')

export default function Search({
  open,
  onClose,
  onOpenNote,
  onOpenText,
  recents = [],
  sections = [],
  onNavigate,
}) {
  const [mode, setMode] = useState('notes')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [paths, setPaths] = useState({ folders: [], files: [] })
  const [mediaResults, setMediaResults] = useState([])
  const [textResults, setTextResults] = useState([])
  const [replacement, setReplacement] = useState('')
  const [replaceFiles, setReplaceFiles] = useState([])
  const [selectedFiles, setSelectedFiles] = useState(new Set())
  const [replaceConfirm, setReplaceConfirm] = useState(false)
  const [replaceResult, setReplaceResult] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [cursor, setCursor] = useState(0)
  const input = useRef(null)

  const switchMode = useCallback(
    (next) => {
      if (next === mode) return
      setMode(next)
      setCursor(0)
      setError('')
      setReplaceConfirm(false)
    },
    [mode]
  )

  useEffect(() => {
    if (!open) return
    setQuery('')
    setResults([])
    setPaths({ folders: [], files: [] })
    setMediaResults([])
    setTextResults([])
    setReplacement('')
    setReplaceFiles([])
    setSelectedFiles(new Set())
    setReplaceConfirm(false)
    setReplaceResult(null)
    setError('')
    setMode('notes')
    setCursor(0)
    window.setTimeout(() => input.current?.focus(), 30)
  }, [open])

  useEffect(() => {
    if (!open) return
    const q = query.trim()
    let alive = true
    let id

    if (mode === 'notes') {
      if (!q) {
        setResults([])
        setBusy(false)
        return
      }
      setBusy(true)
      id = window.setTimeout(() => {
        Promise.resolve(vault.notePaths?.(q))
          .then((r) => {
            if (!alive) return
            setResults(r || [])
            setCursor(0)
          })
          .catch((reason) => alive && setError(reason?.message || 'No se pudieron buscar notas.'))
          .finally(() => alive && setBusy(false))
      }, 160)
    } else if (mode === 'paths') {
      // En rutas la consulta vacía vale: devuelve las carpetas de la raíz.
      setBusy(true)
      id = window.setTimeout(() => {
        Promise.resolve(vault.paths?.(q))
          .then((r) => {
            if (!alive) return
            setPaths(r || { folders: [], files: [] })
            setCursor(0)
          })
          .catch(() => alive && setPaths({ folders: [], files: [] }))
          .finally(() => alive && setBusy(false))
      }, q ? 160 : 0)
    } else if (mode === 'media') {
      if (!q) {
        setMediaResults([])
        setBusy(false)
        return
      }
      setBusy(true)
      id = window.setTimeout(() => {
        Promise.resolve(vault.paths?.(q))
          .then((r) => {
            if (!alive) return
            setMediaResults(r?.files || [])
            setCursor(0)
          })
          .catch((reason) => {
            if (!alive) return
            setMediaResults([])
            setError(reason?.message || 'No se pudieron buscar imágenes ni PDFs.')
          })
          .finally(() => alive && setBusy(false))
      }, 160)
    } else if (mode === 'text') {
      if (q.length < 2) {
        setTextResults([])
        setBusy(false)
        return
      }
      setBusy(true)
      id = window.setTimeout(() => {
        Promise.resolve(vault.textSearch?.(q))
          .then((r) => {
            if (!alive) return
            setTextResults(r || [])
            setCursor(0)
          })
          .catch((reason) => {
            if (!alive) return
            setTextResults([])
            setError(reason?.message || 'No se pudo buscar texto con ripgrep.')
          })
          .finally(() => alive && setBusy(false))
      }, 160)
    } else {
      if (q.length < 2) {
        setReplaceFiles([])
        setSelectedFiles(new Set())
        setBusy(false)
        return
      }
      setBusy(true)
      setReplaceConfirm(false)
      setReplaceResult(null)
      id = window.setTimeout(() => {
        Promise.resolve(vault.replacePreview?.(q, replacement))
          .then((r) => {
            if (!alive) return
            const files = r || []
            setReplaceFiles(files)
            setSelectedFiles(new Set(files.map((item) => item.rel)))
          })
          .catch((reason) => {
            if (!alive) return
            setReplaceFiles([])
            setSelectedFiles(new Set())
            setError(reason?.message || 'No se pudo preparar el reemplazo.')
          })
          .finally(() => alive && setBusy(false))
      }, 220)
    }

    return () => {
      alive = false
      window.clearTimeout(id)
    }
  }, [query, replacement, open, mode])

  const list = useMemo(() => {
    if (mode === 'replace') return []
    if (mode === 'text') {
      return textResults.map((hit) => ({
        ...hit,
        kind: 'text',
        route: `nota/${hit.rel}`,
        subtitle: `${hit.dir === '.' ? 'raíz' : hit.dir} · línea ${hit.line}`,
      }))
    }
    if (mode === 'paths') {
      const folders = (paths.folders || []).map((f) => ({
        ...f,
        kind: 'folder',
        route: routeForFolder(f.rel),
        subtitle: [
          f.parent === '.' ? 'raíz' : f.parent,
          f.count ? `${f.count} ${f.count === 1 ? 'nota' : 'notas'}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
      }))
      const files = (paths.files || []).map((f) => ({
        ...f,
        kind: f.kind,
        route: `${f.kind === 'pdf' ? 'pdf' : 'imagen'}/${f.rel}`,
        subtitle: [
          f.dir === '.' ? 'raíz' : f.dir,
          formatBytes(f.size),
        ]
          .filter(Boolean)
          .join(' · '),
      }))
      return [...folders, ...files]
    }
    if (mode === 'media') {
      return mediaResults.map((f) => ({
        ...f,
        kind: f.kind,
        route: `${f.kind === 'pdf' ? 'pdf' : 'imagen'}/${f.rel}`,
        subtitle: [f.dir === '.' ? 'raíz del vault' : f.dir, formatBytes(f.size)]
          .filter(Boolean)
          .join(' · '),
      }))
    }

    const q = query.trim()
    if (!q) {
      return recents.map((r) => ({
        ...r,
        snippet: '',
        kind: 'recent',
        route: `nota/${r.rel}`,
      }))
    }
    return results.map((r) => ({
      ...r,
      kind: 'note',
      route: `nota/${r.rel}`,
      subtitle: r.dir === '.' ? 'raíz del vault' : r.dir,
    }))
  }, [mode, paths, mediaResults, query, results, recents, textResults])

  const selectedReplaceCount = replaceFiles
    .filter((item) => selectedFiles.has(item.rel))
    .reduce((total, item) => total + item.count, 0)

  const applyReplacement = useCallback(async () => {
    if (!replaceConfirm) {
      setReplaceConfirm(true)
      return
    }
    setBusy(true)
    setError('')
    try {
      const result = await vault.replaceText(
        query.trim(),
        replacement,
        [...selectedFiles],
      )
      setReplaceResult(result)
      setReplaceFiles([])
      setSelectedFiles(new Set())
      setReplaceConfirm(false)
    } catch (reason) {
      setError(reason?.message || 'No se pudo aplicar el reemplazo.')
    } finally {
      setBusy(false)
    }
  }, [query, replacement, replaceConfirm, selectedFiles])

  const q = query.trim()
  const firstFile = list.findIndex((hit) => hit.kind === 'pdf' || hit.kind === 'image')

  const openHit = useCallback(
    (hit) => {
      if (!hit) return
      if (hit.kind === 'text') onOpenText?.(hit, q)
      else if (hit.kind === 'note' || hit.kind === 'recent') onOpenNote(hit.rel)
      else onNavigate(hit.route)
      onClose()
    },
    [onOpenNote, onOpenText, onNavigate, onClose, q]
  )

  useEffect(() => {
    if (!open) return
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      } else if (event.key === 'Tab') {
        event.preventDefault()
        const at = MODES.findIndex((item) => item.id === mode)
        const step = event.shiftKey ? -1 : 1
        switchMode(MODES[(at + step + MODES.length) % MODES.length].id)
      } else if (event.key === 'ArrowDown') {
        if (mode === 'replace') return
        event.preventDefault()
        setCursor((c) => Math.min(c + 1, Math.max(list.length - 1, 0)))
      } else if (event.key === 'ArrowUp') {
        if (mode === 'replace') return
        event.preventDefault()
        setCursor((c) => Math.max(c - 1, 0))
      } else if (event.key === 'Enter') {
        if (mode === 'replace') return
        event.preventDefault()
        openHit(list[cursor])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, list, cursor, mode, onClose, openHit, switchMode])

  if (!open) return null

  const activeMode = MODES.find((m) => m.id === mode) || MODES[0]

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-black/55 px-6 pt-[9vh] backdrop-blur-[3px]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="animate-pop w-full max-w-[720px] overflow-hidden rounded-2xl border border-white/12 bg-[#121316]/92 shadow-2xl shadow-black/60 backdrop-blur-2xl">
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3">
          <SearchIcon size={16} className="shrink-0 text-white/40" />
          <input
            ref={input}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setError('')
            }}
            placeholder={
              mode === 'notes'
                ? 'Buscar una nota por nombre o ruta…'
                : mode === 'paths'
                  ? 'Buscar carpetas, PDF e imágenes del vault…'
                  : mode === 'media'
                    ? 'Buscar imágenes o PDFs por nombre o ruta…'
                    : mode === 'text'
                      ? 'Buscar texto dentro de todas las notas con ripgrep…'
                      : 'Texto que se reemplazará en las notas…'
            }
            className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-white/30"
            style={{ userSelect: 'text' }}
          />
          <kbd className="rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 text-[9.5px] text-white/40">Esc</kbd>
        </div>

        <div className="flex items-center gap-2 border-b border-white/[0.07] px-3 py-2">
          <div className="flex overflow-hidden rounded-lg border border-white/10 bg-white/[0.04] p-0.5">
            {MODES.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => switchMode(id)}
                aria-pressed={mode === id}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-[10.5px] font-semibold transition-colors ${
                  mode === id ? 'bg-white/12 text-white' : 'text-white/45 hover:text-white/75'
                }`}
              >
                <Icon size={11} />
                {label}
              </button>
            ))}
          </div>
          <span className="ml-auto truncate text-[9.5px] text-white/30">{activeMode.action}</span>
        </div>

        {mode === 'replace' && (
          <div className="flex items-center gap-3 border-b border-white/[0.07] px-4 py-2.5">
            <ReplaceAll size={14} className="shrink-0 text-accent/70" />
            <input
              value={replacement}
              onChange={(event) => {
                setReplacement(event.target.value)
                setError('')
              }}
              placeholder="Reemplazar por… (puede quedar vacío)"
              aria-label="Texto de reemplazo"
              className="min-w-0 flex-1 bg-transparent text-[12.5px] outline-none placeholder:text-white/25"
              style={{ userSelect: 'text' }}
            />
          </div>
        )}

        <div className="max-h-[54vh] overflow-y-auto p-1.5">
          {mode === 'notes' && !q && (
            <div className="px-3 pb-2 pt-3">
              <p className="mb-2 text-[9px] font-bold uppercase tracking-[0.16em] text-white/30">Recientes</p>
              <div className="flex flex-wrap gap-1.5">
                {sections.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      onNavigate(s.id)
                      onClose()
                    }}
                    className="rounded-lg border border-white/10 bg-white/[0.045] px-2.5 py-1.5 text-[11px] text-white/60 transition-colors hover:bg-white/[0.09] hover:text-white"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode === 'paths' && !q && list.length > 0 && (
            <p className="px-3 pb-1 pt-3 text-[9px] font-bold uppercase tracking-[0.16em] text-white/30">
              Carpetas de la raíz
            </p>
          )}

          {mode === 'media' && !q && (
            <p className="px-3 py-10 text-center text-[12px] text-white/35">
              Escribe el nombre o la ruta de una imagen o un PDF.
            </p>
          )}

          {error && !busy && (
            <p className="px-3 py-8 text-center text-[12px] text-red-300/80">{error}</p>
          )}

          {!error &&
            mode !== 'replace' &&
            q.length >= (mode === 'text' ? 2 : 1) &&
            list.length === 0 &&
            !busy && (
            <p className="px-3 py-8 text-center text-[12px] text-white/35">
              {mode === 'notes'
                ? `Nada coincide con «${q}».`
                : mode === 'paths'
                  ? `Ninguna carpeta o archivo coincide con «${q}».`
                  : mode === 'media'
                    ? `Ninguna imagen o PDF coincide con «${q}».`
                    : `ripgrep no encontró «${q}» en las notas.`}
            </p>
          )}

          {list.map((hit, i) => {
            const Icon =
              hit.kind === 'folder' ? Folder : hit.kind === 'image' ? FileImage : FileText
            return (
              <div key={`${hit.rel}-${i}`}>
                {mode === 'paths' && i === firstFile && firstFile > 0 && (
                  <p className="px-3 pb-1 pt-2 text-[9px] font-bold uppercase tracking-[0.16em] text-white/30">
                    Archivos
                  </p>
                )}
                <button
                  onMouseEnter={() => setCursor(i)}
                  onClick={() => openHit(hit)}
                  className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                    i === cursor ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="mt-[1px] grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04]">
                    <Icon size={12} className="text-white/45" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <p className="truncate text-[12.5px] font-semibold text-white/90">
                        {highlight(hit.name, q)}
                      </p>
                      <span className="shrink-0 text-[9.5px] text-white/30">
                        {mode === 'paths' || mode === 'media'
                          ? kindLabel(hit.kind)
                          : hit.kind === 'text'
                            ? `línea ${hit.line}`
                            : hit.dir === '.'
                              ? 'raíz'
                              : hit.dir}
                      </span>
                    </div>
                    {hit.snippet && (
                      <p className="mt-0.5 line-clamp-2 text-[10.8px] leading-relaxed text-white/40">
                        {highlight(hit.snippet, q)}
                      </p>
                    )}
                    {!hit.snippet && hit.subtitle && (
                      <p className="mt-0.5 truncate text-[10px] text-white/30">{hit.subtitle}</p>
                    )}
                    {!hit.snippet && !hit.subtitle && hit.kind === 'recent' && (
                      <p className="mt-0.5 text-[10px] text-white/30">Modificada {relativeTime(hit.mtimeMs)}</p>
                    )}
                  </div>
                  {i === cursor && <CornerDownLeft size={12} className="mt-1.5 shrink-0 text-accent/70" />}
                </button>
              </div>
            )
          })}

          {mode === 'replace' && !error && q.length < 2 && (
            <p className="px-3 py-10 text-center text-[12px] text-white/35">
              Escribe al menos dos caracteres para preparar la vista previa.
            </p>
          )}

          {mode === 'replace' && !error && q.length >= 2 && !busy && replaceFiles.length === 0 && !replaceResult && (
            <p className="px-3 py-10 text-center text-[12px] text-white/35">
              No hay coincidencias para reemplazar.
            </p>
          )}

          {mode === 'replace' && replaceResult && (
            <div className="m-2 rounded-xl border border-emerald-400/20 bg-emerald-400/8 px-4 py-4 text-center">
              <p className="text-[13px] font-semibold text-emerald-200">
                {replaceResult.replacements} reemplazos en {replaceResult.files} notas
              </p>
              <p className="mt-1 text-[10.5px] text-white/40">El índice del vault ya fue actualizado.</p>
            </div>
          )}

          {mode === 'replace' && replaceFiles.map((file) => {
            const checked = selectedFiles.has(file.rel)
            return (
              <section key={file.rel} className="m-1.5 rounded-xl border border-white/[0.08] bg-white/[0.025]">
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      setReplaceConfirm(false)
                      setSelectedFiles((current) => {
                        const next = new Set(current)
                        if (next.has(file.rel)) next.delete(file.rel)
                        else next.add(file.rel)
                        return next
                      })
                    }}
                    className="accent-[var(--accent)]"
                  />
                  <FileText size={13} className="text-white/40" />
                  <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-white/85">{file.rel}</span>
                  <span className="text-[9.5px] text-white/35">{file.count} coincidencias</span>
                </label>
                {checked && (
                  <div className="space-y-2 border-t border-white/[0.06] px-3 py-2.5">
                    {file.changes.map((change) => (
                      <div key={`${file.rel}-${change.line}`} className="font-mono text-[9.5px] leading-relaxed">
                        <p className="mb-0.5 text-white/25">línea {change.line}</p>
                        <p className="truncate text-red-200/55">− {change.before}</p>
                        <p className="truncate text-emerald-200/65">+ {change.after}</p>
                      </div>
                    ))}
                    {file.truncated && <p className="text-[9px] text-white/25">Vista previa parcial; se reemplazarán todas.</p>}
                  </div>
                )}
              </section>
            )
          })}
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.07] px-4 py-2 text-[9.5px] text-white/30">
          <span>
            {busy
              ? 'Buscando…'
              : mode === 'replace'
                ? `${selectedFiles.size} notas · ${selectedReplaceCount} reemplazos`
              : mode === 'paths' && !q
                ? `${list.length} carpeta${list.length === 1 ? '' : 's'}`
                : mode === 'media' && !q
                  ? 'Escribe para buscar imágenes o PDFs'
                  : mode === 'notes' && !q
                    ? `${list.length} reciente${list.length === 1 ? '' : 's'}`
                    : mode === 'text' && q.length < 2
                      ? 'Escribe al menos 2 caracteres'
                      : `${list.length} resultado${list.length === 1 ? '' : 's'}`}
          </span>
          {mode === 'replace' ? (
            <div className="flex items-center gap-2">
              {replaceConfirm && <span className="text-amber-200/70">Confirma la modificación</span>}
              <button
                onClick={applyReplacement}
                disabled={busy || selectedFiles.size === 0 || q.length < 2}
                className={`rounded-lg px-3 py-1.5 text-[10px] font-semibold transition-colors disabled:opacity-30 ${
                  replaceConfirm
                    ? 'bg-red-400/20 text-red-100 hover:bg-red-400/30'
                    : 'border border-white/10 bg-white/[0.06] text-white/70 hover:bg-white/[0.1]'
                }`}
              >
                {replaceConfirm ? `Confirmar ${selectedReplaceCount} reemplazos` : 'Reemplazar seleccionadas'}
              </button>
            </div>
          ) : (
            <span className="flex items-center gap-2">
              <span>Tab modo</span>
              <span>↑↓ mover</span>
              <span>Enter abrir</span>
              <span>Esc cerrar</span>
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
