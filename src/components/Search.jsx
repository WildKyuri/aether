import { useEffect, useMemo, useRef, useState } from 'react'
import { CornerDownLeft, FileText, Search as SearchIcon } from 'lucide-react'
import { vault } from '../lib/api'
import { relativeTime } from '../lib/date'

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

export default function Search({ open, onClose, onOpenNote, recents = [], sections = [], onNavigate }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [busy, setBusy] = useState(false)
  const [cursor, setCursor] = useState(0)
  const input = useRef(null)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setResults([])
    setCursor(0)
    window.setTimeout(() => input.current?.focus(), 30)
  }, [open])

  useEffect(() => {
    if (!open) return
    const q = query.trim()
    if (q.length < 2) {
      setResults([])
      setBusy(false)
      return
    }
    let alive = true
    setBusy(true)
    const id = window.setTimeout(() => {
      vault
        .search(q)
        .then((r) => {
          if (!alive) return
          setResults(r || [])
          setCursor(0)
        })
        .finally(() => alive && setBusy(false))
    }, 160)
    return () => {
      alive = false
      window.clearTimeout(id)
    }
  }, [query, open])

  const list = useMemo(() => {
    if (query.trim().length < 2) {
      return recents.map((r) => ({ ...r, snippet: '', kind: 'recent' }))
    }
    return results
  }, [query, results, recents])

  useEffect(() => {
    if (!open) return
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      } else if (event.key === 'ArrowDown') {
        event.preventDefault()
        setCursor((c) => Math.min(c + 1, Math.max(list.length - 1, 0)))
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        setCursor((c) => Math.max(c - 1, 0))
      } else if (event.key === 'Enter') {
        event.preventDefault()
        const hit = list[cursor]
        if (hit) {
          onOpenNote(hit.rel)
          onClose()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, list, cursor, onClose, onOpenNote])

  if (!open) return null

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
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar en 800+ notas del vault…"
            className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-white/30"
            style={{ userSelect: 'text' }}
          />
          <kbd className="rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 text-[9.5px] text-white/40">Esc</kbd>
        </div>

        <div className="max-h-[54vh] overflow-y-auto p-1.5">
          {query.trim().length < 2 && (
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

          {query.trim().length >= 2 && list.length === 0 && !busy && (
            <p className="px-3 py-8 text-center text-[12px] text-white/35">Nada coincide con «{query.trim()}».</p>
          )}

          {list.map((hit, i) => (
            <button
              key={`${hit.rel}-${i}`}
              onMouseEnter={() => setCursor(i)}
              onClick={() => {
                onOpenNote(hit.rel)
                onClose()
              }}
              className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                i === cursor ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
              }`}
            >
              <div className="mt-[1px] grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04]">
                <FileText size={12} className="text-white/45" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <p className="truncate text-[12.5px] font-semibold text-white/90">{highlight(hit.name, query.trim())}</p>
                  <span className="shrink-0 text-[9.5px] text-white/30">{hit.dir === '.' ? 'raíz' : hit.dir}</span>
                </div>
                {hit.snippet && (
                  <p className="mt-0.5 line-clamp-2 text-[10.8px] leading-relaxed text-white/40">
                    {highlight(hit.snippet, query.trim())}
                  </p>
                )}
                {!hit.snippet && hit.kind === 'recent' && (
                  <p className="mt-0.5 text-[10px] text-white/30">Modificada {relativeTime(hit.mtimeMs)}</p>
                )}
              </div>
              {i === cursor && <CornerDownLeft size={12} className="mt-1.5 shrink-0 text-accent/70" />}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.07] px-4 py-2 text-[9.5px] text-white/30">
          <span>{busy ? 'Buscando…' : `${list.length} resultado${list.length === 1 ? '' : 's'}`}</span>
          <span className="flex items-center gap-2">
            <span>↑↓ mover</span>
            <span>Enter abrir</span>
            <span>Esc cerrar</span>
          </span>
        </div>
      </div>
    </div>
  )
}
