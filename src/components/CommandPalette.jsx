import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  Command,
  Copy,
  CornerDownLeft,
  ExternalLink,
  FileOutput,
  FileText,
  FolderOpen,
  LoaderCircle,
  Search,
} from 'lucide-react'
import { vault } from '../lib/api'

const ACTIONS = [
  {
    id: 'copy-current',
    label: 'Copiar la nota abierta',
    detail: 'Markdown completo, incluido el frontmatter',
    icon: Copy,
    current: true,
    operation: 'copy',
    keywords: 'copiar nota actual markdown contenido',
  },
  {
    id: 'export-current',
    label: 'Exportar la nota abierta a PDF',
    detail: 'Better Export PDF · conserva el tema',
    icon: FileOutput,
    current: true,
    operation: 'export',
    keywords: 'pdf exportar oexport tema',
  },
  {
    id: 'export-current-print',
    label: 'Exportar la nota abierta a PDF sin tema',
    detail: 'Better Export PDF · papel blanco y texto negro',
    icon: FileOutput,
    current: true,
    operation: 'export-print',
    keywords: 'pdf exportar oexport impresion blanco',
  },
  {
    id: 'copy-note',
    label: 'Elegir una nota y copiarla',
    detail: 'Busca por nombre o ruta',
    icon: Copy,
    pick: true,
    operation: 'copy',
    keywords: 'copiar elegir nota markdown contenido',
  },
  {
    id: 'export-note',
    label: 'Elegir una nota y exportarla a PDF',
    detail: 'Better Export PDF · conserva el tema',
    icon: FileOutput,
    pick: true,
    operation: 'export',
    keywords: 'pdf exportar elegir oexport tema',
  },
  {
    id: 'export-note-print',
    label: 'Elegir una nota y exportarla sin tema',
    detail: 'Better Export PDF · papel blanco y texto negro',
    icon: FileOutput,
    pick: true,
    operation: 'export-print',
    keywords: 'pdf exportar elegir oexport impresion blanco',
  },
  {
    id: 'open-note',
    label: 'Elegir una nota y abrirla en Aether',
    detail: 'Busca por nombre o ruta',
    icon: FileText,
    pick: true,
    operation: 'open-aether',
    keywords: 'abrir elegir aether',
  },
  {
    id: 'obsidian-current',
    label: 'Abrir la nota actual en Obsidian',
    detail: 'Usa Obsidian CLI',
    icon: ExternalLink,
    current: true,
    operation: 'open-obsidian',
    keywords: 'obsidian cli abrir',
  },
  {
    id: 'reveal-current',
    label: 'Mostrar la nota actual en su carpeta',
    detail: 'Abre el gestor de archivos',
    icon: FolderOpen,
    current: true,
    operation: 'reveal',
    keywords: 'carpeta revelar archivo',
  },
]

const noteName = (rel = '') => rel.split('/').pop()?.replace(/\.md$/i, '') || rel

export default function CommandPalette({ open, onClose, currentNote, onOpenNote }) {
  const [mode, setMode] = useState('commands')
  const [operation, setOperation] = useState(null)
  const [query, setQuery] = useState('')
  const [notes, setNotes] = useState([])
  const [cursor, setCursor] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const inputRef = useRef(null)

  const reset = useCallback(() => {
    setMode('commands')
    setOperation(null)
    setQuery('')
    setNotes([])
    setCursor(0)
    setBusy(false)
    setMessage(null)
  }, [])

  useEffect(() => {
    if (!open) return
    reset()
    window.setTimeout(() => inputRef.current?.focus(), 30)
  }, [open, reset])

  const commands = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('es')
    if (!q) return ACTIONS
    return ACTIONS.filter((action) =>
      `${action.label} ${action.detail} ${action.keywords}`.toLocaleLowerCase('es').includes(q),
    )
  }, [query])

  useEffect(() => {
    if (!open || mode !== 'notes') return
    let alive = true
    const id = window.setTimeout(() => {
      setBusy(true)
      Promise.resolve(vault.notePaths?.(query.trim()))
        .then((result) => {
          if (!alive) return
          setNotes(result || [])
          setCursor(0)
        })
        .catch((error) => {
          if (alive) setMessage({ type: 'error', text: error.message || 'No se pudieron listar las notas.' })
        })
        .finally(() => alive && setBusy(false))
    }, query ? 140 : 0)
    return () => {
      alive = false
      window.clearTimeout(id)
    }
  }, [open, mode, query])

  const list = mode === 'commands' ? commands : notes

  const runOnNote = useCallback(
    async (action, rel) => {
      if (!rel) {
        setMessage({ type: 'error', text: 'Abre o elige una nota primero.' })
        return
      }
      setBusy(true)
      setMessage(null)
      try {
        if (action === 'copy') {
          const data = await vault.note(rel)
          await navigator.clipboard.writeText(data.raw)
          setMessage({ type: 'ok', text: `Copiada: ${data.title || noteName(rel)}` })
        } else if (action === 'export' || action === 'export-print') {
          setMessage({ type: 'busy', text: `Exportando ${noteName(rel)}… Obsidian puede abrirse en segundo plano.` })
          const result = await window.aether.commands.exportPdf(rel, {
            withTheme: action === 'export',
          })
          setMessage({
            type: 'ok',
            text: result.output ? `PDF creado: ${result.output}` : `PDF creado: ${noteName(rel)}`,
          })
        } else if (action === 'open-aether') {
          onOpenNote(rel)
          onClose()
          return
        } else if (action === 'open-obsidian') {
          const result = await vault.open(rel)
          if (!result?.ok) throw new Error(result?.error || 'No se pudo abrir Obsidian.')
          setMessage({ type: 'ok', text: `Abierta en Obsidian: ${noteName(rel)}` })
        } else if (action === 'reveal') {
          await vault.reveal(rel)
          setMessage({ type: 'ok', text: `Mostrada en su carpeta: ${noteName(rel)}` })
        }
      } catch (error) {
        setMessage({ type: 'error', text: error?.message || 'La acción no se pudo completar.' })
      } finally {
        setBusy(false)
      }
    },
    [onClose, onOpenNote],
  )

  const chooseCommand = useCallback(
    (command) => {
      if (!command || busy) return
      if (command.current && !currentNote) {
        setMessage({ type: 'error', text: 'Esta acción necesita una nota abierta.' })
        return
      }
      if (command.pick) {
        setMode('notes')
        setOperation(command.operation)
        setQuery('')
        setCursor(0)
        setMessage(null)
        window.setTimeout(() => inputRef.current?.focus(), 0)
        return
      }
      runOnNote(command.operation, currentNote)
    },
    [busy, currentNote, runOnNote],
  )

  const choose = useCallback(
    (item) => {
      if (mode === 'commands') chooseCommand(item)
      else if (item) runOnNote(operation, item.rel)
    },
    [chooseCommand, mode, operation, runOnNote],
  )

  useEffect(() => {
    if (!open) return
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      } else if (event.key === 'ArrowDown') {
        event.preventDefault()
        setCursor((value) => Math.min(value + 1, Math.max(list.length - 1, 0)))
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        setCursor((value) => Math.max(value - 1, 0))
      } else if (event.key === 'Enter' && !busy) {
        event.preventDefault()
        choose(list[cursor])
      } else if (event.key === 'Backspace' && mode === 'notes' && !query) {
        event.preventDefault()
        setMode('commands')
        setOperation(null)
        setCursor(0)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, choose, cursor, list, mode, onClose, open, query])

  if (!open) return null

  const pickerTitle =
    operation === 'copy'
      ? 'Elegir nota para copiar'
      : operation === 'open-aether'
        ? 'Elegir nota para abrir'
        : 'Elegir nota para exportar'

  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center bg-black/60 px-6 pt-[9vh] backdrop-blur-[4px]"
      onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Paleta de comandos"
        className="animate-pop w-full max-w-[680px] overflow-hidden rounded-2xl border border-white/12 bg-[#121316]/95 shadow-2xl shadow-black/65 backdrop-blur-2xl"
      >
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3">
          {mode === 'notes' ? (
            <button
              onClick={() => {
                setMode('commands')
                setOperation(null)
                setQuery('')
                setCursor(0)
              }}
              aria-label="Volver a los comandos"
              className="rounded-lg p-1 text-white/45 transition-colors hover:bg-white/10 hover:text-white"
            >
              <ArrowLeft size={15} />
            </button>
          ) : (
            <Command size={16} className="shrink-0 text-accent/80" />
          )}
          <input
            ref={inputRef}
            value={query}
            disabled={busy && message?.type === 'busy'}
            onChange={(event) => {
              setQuery(event.target.value)
              setCursor(0)
              setMessage(null)
            }}
            placeholder={mode === 'commands' ? 'Escribe un comando…' : 'Busca una nota por nombre o ruta…'}
            className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-white/30 disabled:opacity-45"
            style={{ userSelect: 'text' }}
          />
          <kbd className="rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 text-[9.5px] text-white/40">
            Esc
          </kbd>
        </div>

        {mode === 'notes' && (
          <div className="border-b border-white/[0.07] px-4 py-2 text-[10px] font-semibold text-white/40">
            {pickerTitle}
          </div>
        )}

        <div className="max-h-[54vh] min-h-[180px] overflow-y-auto p-1.5">
          {list.map((item, index) => {
            const Icon = mode === 'commands' ? item.icon : FileText
            const disabled = mode === 'commands' && item.current && !currentNote
            return (
              <button
                key={mode === 'commands' ? item.id : item.rel}
                disabled={busy || disabled}
                onMouseEnter={() => setCursor(index)}
                onClick={() => choose(item)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed ${
                  index === cursor ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
                } ${disabled ? 'opacity-35' : ''}`}
              >
                <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04]">
                  <Icon size={13} className="text-white/50" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-semibold text-white/90">
                    {mode === 'commands' ? item.label : item.name}
                  </p>
                  <p className="mt-0.5 truncate text-[10px] text-white/35">
                    {mode === 'commands'
                      ? disabled
                        ? 'Necesita una nota abierta'
                        : item.detail
                      : item.dir === '.'
                        ? 'raíz del vault'
                        : item.dir}
                  </p>
                </div>
                {index === cursor && !disabled && (
                  <CornerDownLeft size={12} className="shrink-0 text-accent/70" />
                )}
              </button>
            )
          })}

          {!busy && list.length === 0 && (
            <div className="grid min-h-[180px] place-items-center text-center text-[12px] text-white/35">
              <div>
                <Search size={18} className="mx-auto mb-2 text-white/25" />
                Nada coincide con «{query}».
              </div>
            </div>
          )}
        </div>

        <div className="flex min-h-[38px] items-center justify-between gap-3 border-t border-white/[0.07] px-4 py-2 text-[9.5px] text-white/30">
          <div className="min-w-0 flex-1">
            {message ? (
              <p
                className={`truncate ${
                  message.type === 'error'
                    ? 'text-red-300/90'
                    : message.type === 'ok'
                      ? 'text-emerald-300/85'
                      : 'text-accent/80'
                }`}
                title={message.text}
              >
                {message.type === 'busy' && <LoaderCircle size={10} className="mr-1.5 inline animate-spin" />}
                {message.type === 'ok' && <Check size={10} className="mr-1.5 inline" />}
                {message.text}
              </p>
            ) : (
              <span>{mode === 'commands' ? `${commands.length} comandos` : `${notes.length} notas`}</span>
            )}
          </div>
          <span className="flex shrink-0 items-center gap-2">
            {mode === 'notes' && <span>Retroceso volver</span>}
            <span>↑↓ mover</span>
            <span>Enter ejecutar</span>
          </span>
        </div>
      </div>
    </div>
  )
}
