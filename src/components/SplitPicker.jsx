import { useEffect, useRef, useState } from 'react'
import { CornerDownLeft, FileText, LoaderCircle, PanelRightOpen, Search, X } from 'lucide-react'
import { vault } from '../lib/api'

export default function SplitPicker({ open, currentNote, replacing = false, onClose, onSelect }) {
  const [query, setQuery] = useState('')
  const [notes, setNotes] = useState([])
  const [cursor, setCursor] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef(null)
  const resultsRef = useRef(null)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setNotes([])
    setCursor(0)
    setError('')
    setBusy(true)
    window.setTimeout(() => inputRef.current?.focus(), 30)
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    let alive = true
    const timer = window.setTimeout(() => {
      setBusy(true)
      vault
        .notePaths(query.trim())
        .then((items) => {
          if (!alive) return
          setNotes((items || []).filter((item) => item.rel !== currentNote))
          setCursor(0)
        })
        .catch((reason) => {
          if (alive) setError(reason?.message || 'No se pudieron listar las notas.')
        })
        .finally(() => alive && setBusy(false))
    }, query ? 140 : 0)
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [currentNote, open, query])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      } else if (event.key === 'ArrowDown') {
        event.preventDefault()
        setCursor((value) => Math.min(value + 1, Math.max(notes.length - 1, 0)))
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        setCursor((value) => Math.max(value - 1, 0))
      } else if (event.key === 'Enter' && notes[cursor]) {
        event.preventDefault()
        onSelect(notes[cursor].rel)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [cursor, notes, onClose, onSelect, open])

  useEffect(() => {
    resultsRef.current
      ?.querySelector(`[data-split-index="${cursor}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [cursor])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[82] flex items-start justify-center bg-black/60 px-6 pt-[9vh] backdrop-blur-[4px]"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={replacing ? 'Reemplazar segunda nota' : 'Elegir segunda nota'}
        className="animate-pop w-full max-w-[680px] overflow-hidden rounded-2xl border border-white/12 bg-[#121316]/95 shadow-2xl shadow-black/65 backdrop-blur-2xl"
      >
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3">
          <PanelRightOpen size={16} className="shrink-0 text-accent/80" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setCursor(0)
              setError('')
            }}
            placeholder="Busca la segunda nota por nombre o ruta…"
            className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-white/30"
            style={{ userSelect: 'text' }}
          />
          <button
            onClick={onClose}
            aria-label="Cerrar selector"
            className="grid h-7 w-7 place-items-center rounded-lg text-white/40 hover:bg-white/10 hover:text-white"
          >
            <X size={14} />
          </button>
        </div>

        <div className="border-b border-white/[0.07] px-4 py-2 text-[10px] font-semibold text-white/40">
          {replacing ? 'Reemplazar la nota de la derecha' : 'Elegir nota para abrir a la derecha'}
        </div>

        <div ref={resultsRef} className="max-h-[54vh] min-h-[220px] overflow-y-auto p-1.5">
          {notes.map((note, index) => (
            <button
              key={note.rel}
              data-split-index={index}
              aria-selected={index === cursor}
              onMouseEnter={() => setCursor(index)}
              onClick={() => onSelect(note.rel)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                index === cursor ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
              }`}
            >
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04]">
                <FileText size={13} className="text-white/50" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-semibold text-white/90">{note.name}</p>
                <p className="mt-0.5 truncate text-[10px] text-white/35">
                  {note.dir === '.' ? 'raíz del vault' : note.dir}
                </p>
              </div>
              {index === cursor && <CornerDownLeft size={12} className="text-accent/70" />}
            </button>
          ))}

          {!busy && notes.length === 0 && (
            <div className="grid min-h-[220px] place-items-center text-center text-[12px] text-white/35">
              <div>
                <Search size={18} className="mx-auto mb-2 text-white/25" />
                {error || (query ? `Nada coincide con «${query}».` : 'No hay otra nota disponible.')}
              </div>
            </div>
          )}
        </div>

        <footer className="flex min-h-[38px] items-center justify-between border-t border-white/[0.07] px-4 py-2 text-[9.5px] text-white/30">
          <span>
            {busy && <LoaderCircle size={10} className="mr-1.5 inline animate-spin" />}
            {busy ? 'Buscando…' : `${notes.length} notas`}
          </span>
          <span className="flex gap-2">
            <span>↑↓ mover</span>
            <span>Enter abrir</span>
            <span>Esc cancelar</span>
          </span>
        </footer>
      </div>
    </div>
  )
}
