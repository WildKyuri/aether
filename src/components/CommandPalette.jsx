import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Bookmark,
  BookmarkPlus,
  BookmarkX,
  Check,
  Command,
  Copy,
  CornerDownLeft,
  FileOutput,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  GitBranch,
  LoaderCircle,
  Pencil,
  Search,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { vault } from '../lib/api'

const ACTIONS = [
  {
    id: 'open-git-workspace',
    label: 'Abrir Git Workspace',
    detail: 'Proyectos, historial y cambios locales',
    icon: GitBranch,
    operation: 'navigate-git',
    keywords: 'git repositorios proyectos historial cambios',
  },
  {
    id: 'create-note',
    label: 'Crear una nota nueva',
    detail: 'Elige la carpeta, escribe el nombre y ábrela en Aether',
    icon: FilePlus2,
    mode: 'folders',
    operation: 'create',
    keywords: 'crear nueva nota onew carpeta obsidian',
  },
  {
    id: 'rename-entry',
    label: 'Renombrar archivo o carpeta',
    detail: 'Elige un elemento y escribe su nuevo nombre',
    icon: Pencil,
    mode: 'entries',
    operation: 'rename',
    keywords: 'renombrar cambiar nombre nota archivo carpeta',
  },
  {
    id: 'move-entry',
    label: 'Mover archivo o carpeta',
    detail: 'Elige un elemento y su carpeta de destino',
    icon: FolderOpen,
    mode: 'entries',
    operation: 'move',
    keywords: 'mover trasladar nota archivo carpeta',
  },
  {
    id: 'delete-note',
    label: 'Mover una nota o archivo a .trash',
    detail: 'Elige el archivo y confirma antes de enviarlo a la papelera',
    icon: Trash2,
    mode: 'delete',
    operation: 'delete',
    keywords: 'eliminar borrar nota archivo odel trash papelera',
  },
  {
    id: 'bookmark-add',
    label: 'Añadir un marcador en la posición actual',
    detail: 'Guarda la nota o el PDF y su posición de lectura',
    icon: BookmarkPlus,
    current: true,
    operation: 'bookmark-add',
    keywords: 'marcador bookmark guardar posicion lectura pdf pagina',
  },
  {
    id: 'bookmark-open',
    label: 'Abrir un marcador',
    detail: 'Salta a la nota o PDF y a la posición guardada',
    icon: Bookmark,
    mode: 'bookmarks',
    operation: 'bookmark-open',
    keywords: 'marcador bookmark abrir ir saltar',
  },
  {
    id: 'bookmark-delete',
    label: 'Eliminar un marcador',
    detail: 'Elige el marcador que se quitará de la lista',
    icon: BookmarkX,
    mode: 'bookmarks',
    operation: 'bookmark-delete',
    keywords: 'marcador bookmark eliminar borrar quitar',
  },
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

export default function CommandPalette({
  open,
  onClose,
  currentNote,
  currentPdf,
  onOpenNote,
  bookmarks = [],
  onAddBookmark,
  onOpenBookmark,
  onDeleteBookmark,
  onNavigate,
  onRelocate,
}) {
  const [mode, setMode] = useState('commands')
  const [operation, setOperation] = useState(null)
  const [query, setQuery] = useState('')
  const [notes, setNotes] = useState([])
  const [folders, setFolders] = useState([])
  const [files, setFiles] = useState([])
  const [selectedFolder, setSelectedFolder] = useState(null)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [selectedEntry, setSelectedEntry] = useState(null)
  const [cursor, setCursor] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const inputRef = useRef(null)
  const confirmRelocationRef = useRef(null)

  const reset = useCallback(() => {
    setMode('commands')
    setOperation(null)
    setQuery('')
    setNotes([])
    setFolders([])
    setFiles([])
    setSelectedFolder(null)
    setPendingDelete(null)
    setSelectedEntry(null)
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

  const filteredBookmarks = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('es')
    if (!q) return bookmarks
    return bookmarks.filter((bookmark) =>
      `${bookmark.title || ''} ${bookmark.heading || ''} ${bookmark.page ? `página ${bookmark.page}` : ''} ${bookmark.rel}`
        .toLocaleLowerCase('es')
        .includes(q),
    )
  }, [bookmarks, query])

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

  const movingRel = operation === 'move' ? selectedEntry?.rel : undefined
  useEffect(() => {
    if (!open || !['folders', 'delete', 'entries'].includes(mode)) return
    let alive = true
    const id = window.setTimeout(() => {
      setBusy(true)
      const request =
        mode === 'folders'
          ? window.aether.commands.listFolders(query.trim(), movingRel)
          : mode === 'entries'
            ? window.aether.commands.listRelocatable(query.trim())
            : window.aether.commands.listDeletable(query.trim())
      Promise.resolve(request)
        .then((result) => {
          if (!alive) return
          if (mode === 'folders') setFolders(result || [])
          else setFiles(result || [])
          setCursor(0)
        })
        .catch((error) => {
          if (alive) {
            setMessage({
              type: 'error',
              text: error.message || 'No se pudieron listar las rutas del vault.',
            })
          }
        })
        .finally(() => alive && setBusy(false))
    }, query ? 140 : 0)
    return () => {
      alive = false
      window.clearTimeout(id)
    }
  }, [open, mode, query, movingRel])

  const list =
    mode === 'commands'
      ? commands
      : mode === 'notes'
        ? notes
        : mode === 'folders'
          ? folders
          : mode === 'delete' || mode === 'entries'
            ? files
            : mode === 'bookmarks'
              ? filteredBookmarks
              : []

  const runOnNote = useCallback(
    async (action, rel) => {
      if (!rel && action !== 'bookmark-add') {
        setMessage({ type: 'error', text: 'Abre o elige una nota primero.' })
        return
      }
      setBusy(true)
      setMessage(null)
      try {
        if (action === 'bookmark-add') {
          const entry = await onAddBookmark?.()
          if (!entry) throw new Error('Abre una nota o un PDF y espera a que cargue antes de crear el marcador.')
          setMessage({
            type: 'ok',
            text: `Marcador guardado: ${entry.title || noteName(entry.rel)}${
              entry.page ? ` · página ${entry.page}` : entry.heading ? ` · ${entry.heading}` : ''
            }`,
          })
        } else if (action === 'copy') {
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
    [onAddBookmark, onClose, onOpenNote],
  )

  const chooseCommand = useCallback(
    (command) => {
      if (!command || busy) return
      if (
        command.current &&
        !currentNote &&
        !(command.operation === 'bookmark-add' && currentPdf)
      ) {
        setMessage({ type: 'error', text: 'Esta acción necesita una nota abierta.' })
        return
      }
      if (command.operation === 'navigate-git') {
        onNavigate?.('git')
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
      if (command.mode) {
        setMode(command.mode)
        setOperation(command.operation)
        if (command.mode === 'entries') setFiles([])
        setQuery('')
        setCursor(0)
        setMessage(null)
        window.setTimeout(() => inputRef.current?.focus(), 0)
        return
      }
      runOnNote(command.operation, currentNote)
    },
    [busy, currentNote, currentPdf, onNavigate, runOnNote],
  )

  const createNote = useCallback(async () => {
    if (!selectedFolder || busy) return
    const name = query.trim()
    if (!name) {
      setMessage({ type: 'error', text: 'Escribe el nombre de la nota.' })
      return
    }
    setBusy(true)
    setMessage({ type: 'busy', text: `Creando ${name}…` })
    try {
      const result = await window.aether.commands.createNote(selectedFolder.rel, name)
      onOpenNote(result.rel)
      setMode('commands')
      setOperation(null)
      setSelectedFolder(null)
      setQuery('')
      setCursor(0)
      setMessage({
        type: 'ok',
        text: result.existing
          ? `La nota ya existía; se abrió en Aether: ${result.rel}`
          : `Nota creada y abierta en Aether: ${result.rel}`,
      })
    } catch (error) {
      setMessage({ type: 'error', text: error?.message || 'No se pudo crear la nota.' })
    } finally {
      setBusy(false)
    }
  }, [busy, onOpenNote, query, selectedFolder])

  const trashFile = useCallback(async () => {
    if (!pendingDelete || busy) return
    setBusy(true)
    setMessage({ type: 'busy', text: `Moviendo ${pendingDelete.name} a .trash…` })
    try {
      const result = await window.aether.commands.trashFile(pendingDelete.rel)
      setMode('commands')
      setOperation(null)
      setPendingDelete(null)
      setQuery('')
      setCursor(0)
      setMessage({ type: 'ok', text: `Movido a .trash: ${result.rel}` })
    } catch (error) {
      setMessage({
        type: 'error',
        text: error?.message || 'No se pudo mover el archivo a .trash.',
      })
    } finally {
      setBusy(false)
    }
  }, [busy, pendingDelete])

  const renaming = mode === 'rename'
  const confirmingMove = mode === 'confirm-move'
  const relocating = renaming || confirmingMove
  const targetName = renaming ? query.trim() : selectedEntry?.name
  const targetFolder = renaming ? selectedEntry?.parent : selectedFolder?.rel
  const targetPath = targetFolder && targetFolder !== '.' ? `${targetFolder}/${targetName}` : targetName
  const relocate = useCallback(async () => {
    if (busy || !selectedEntry || !targetName || targetPath === selectedEntry.rel) return
    setBusy(true)
    setMessage({ type: 'busy', text: `${renaming ? 'Renombrando' : 'Moviendo'} ${selectedEntry.name}…` })
    try {
      const options = renaming ? { name: targetName } : { folder: targetFolder }
      const result = await window.aether.commands.relocateEntry(selectedEntry.rel, options)
      reset()
      setMessage({ type: 'ok', text: `${renaming ? 'Renombrado' : 'Movido'}: ${result.rel}` })
      onRelocate?.(selectedEntry.rel, result.rel)
      window.setTimeout(() => inputRef.current?.focus(), 0)
    } catch (error) {
      setMessage({ type: 'error', text: error?.message || 'No se pudo cambiar la ruta.' })
    } finally {
      setBusy(false)
    }
  }, [busy, onRelocate, renaming, reset, selectedEntry, targetFolder, targetName, targetPath])

  const goBack = useCallback(() => {
    if (busy) return
    if (mode === 'create') {
      setMode('folders')
      setSelectedFolder(null)
    } else if (mode === 'confirm-delete') {
      setMode('delete')
      setPendingDelete(null)
    } else if (mode === 'confirm-move') {
      setMode('folders')
      setSelectedFolder(null)
      setFolders([])
    } else if (mode === 'rename' || (mode === 'folders' && operation === 'move')) {
      setMode('entries')
      setSelectedEntry(null)
      setFiles([])
    } else {
      setMode('commands')
      setOperation(null)
    }
    setQuery('')
    setCursor(0)
    setMessage(null)
    window.setTimeout(() => inputRef.current?.focus(), 0)
  }, [busy, mode, operation])

  const choose = useCallback(
    (item) => {
      if (mode === 'commands') chooseCommand(item)
      else if (mode === 'notes' && item) runOnNote(operation, item.rel)
      else if (mode === 'folders' && item) {
        setSelectedFolder(item)
        setMode(operation === 'move' ? 'confirm-move' : 'create')
        setQuery('')
        setMessage(null)
        if (operation !== 'move') window.setTimeout(() => inputRef.current?.focus(), 0)
      } else if (mode === 'entries' && item) {
        setSelectedEntry(item)
        setMode(operation === 'rename' ? 'rename' : 'folders')
        setQuery(operation === 'rename' ? item.name : '')
        setFolders([])
        setMessage(null)
        window.setTimeout(() => {
          const input = inputRef.current
          if (!input) return
          input.focus()
          if (operation === 'rename') {
            const dot = item.name.lastIndexOf('.')
            input.setSelectionRange(0, !item.isFolder && dot > 0 ? dot : item.name.length)
          }
        }, 0)
      } else if (mode === 'delete' && item) {
        setPendingDelete(item)
        setMode('confirm-delete')
        setQuery('')
        setMessage(null)
      } else if (mode === 'bookmarks' && item) {
        if (operation === 'bookmark-delete') {
          onDeleteBookmark?.(item.id)
          setCursor(0)
          setMessage({
            type: 'ok',
            text: `Marcador eliminado: ${item.title || noteName(item.rel)}`,
          })
        } else {
          onOpenBookmark?.(item)
          onClose()
        }
      }
    },
    [chooseCommand, mode, onClose, onDeleteBookmark, onOpenBookmark, operation, runOnNote],
  )

  useEffect(() => {
    if (!open) return
    const onKey = (event) => {
      if (event.isComposing) return
      if (event.key === 'Escape') {
        event.preventDefault()
        if (mode === 'confirm-delete') goBack()
        else onClose()
      } else if (event.key === 'ArrowDown') {
        event.preventDefault()
        setCursor((value) => Math.min(value + 1, Math.max(list.length - 1, 0)))
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        setCursor((value) => Math.max(value - 1, 0))
      } else if (event.key === 'Enter' && !busy && mode === 'create') {
        event.preventDefault()
        createNote()
      } else if (event.key === 'Enter' && relocating) {
        if (!busy && (event.target === inputRef.current || event.target === confirmRelocationRef.current)) {
          event.preventDefault()
          relocate()
        }
      } else if (event.key === 'Enter' && !busy && mode !== 'confirm-delete') {
        event.preventDefault()
        choose(list[cursor])
      } else if (
        event.key === 'Backspace' &&
        ['notes', 'folders', 'delete', 'create', 'bookmarks', 'entries', 'rename', 'confirm-move'].includes(mode) &&
        !query
      ) {
        event.preventDefault()
        goBack()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, choose, createNote, cursor, goBack, list, mode, onClose, open, query, relocate, relocating])

  if (!open) return null

  const pickerTitle = {
    entries: 'Elige un archivo o una carpeta',
    rename: `Renombrar: ${selectedEntry?.rel}`,
    'confirm-move': `Mover: ${selectedEntry?.rel}`,
    bookmarks: operation === 'bookmark-delete' ? 'Elige el marcador que se eliminará' : 'Elige un marcador',
    folders: operation === 'move' ? `Elige el destino de ${selectedEntry?.name}` : 'Elige la carpeta de la nota nueva',
    create: `Crear en ${selectedFolder?.rel === '.' ? 'la raíz del vault' : selectedFolder?.rel}`,
    delete: 'Elige el archivo que se moverá a .trash',
    'confirm-delete': 'Confirmar movimiento a .trash',
    notes: {
      copy: 'Elegir nota para copiar',
      'open-aether': 'Elegir nota para abrir',
    }[operation] || 'Elegir nota para exportar',
  }[mode]
  const placeholder = {
    commands: 'Escribe un comando…',
    bookmarks: 'Busca un marcador por nota, encabezado o ruta…',
    folders: 'Busca una carpeta por nombre o ruta…',
    create: 'Nombre de la nota…',
    rename: 'Nombre nuevo…',
    entries: 'Busca un archivo o una carpeta por nombre o ruta…',
    delete: 'Busca un archivo por nombre o ruta…',
    'confirm-move': targetPath,
    'confirm-delete': pendingDelete?.rel,
  }[mode] || 'Busca una nota por nombre o ruta…'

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
          {mode !== 'commands' ? (
            <button
              onClick={goBack}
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
            disabled={mode === 'confirm-delete' || confirmingMove || (!renaming && busy && message?.type === 'busy')}
            readOnly={renaming && busy}
            onChange={(event) => {
              setQuery(event.target.value)
              setCursor(0)
              setMessage(null)
              if (mode === 'entries') setFiles([])
              if (mode === 'folders' && operation === 'move') setFolders([])
            }}
            placeholder={placeholder}
            aria-label={renaming ? 'Nombre nuevo' : undefined}
            className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-white/30 disabled:opacity-45"
            style={{ userSelect: 'text' }}
          />
          <kbd className="rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 text-[9.5px] text-white/40">
            Esc
          </kbd>
        </div>

        {mode !== 'commands' && (
          <div className="border-b border-white/[0.07] px-4 py-2 text-[10px] font-semibold text-white/40">
            {pickerTitle}
          </div>
        )}

        <div className="max-h-[54vh] min-h-[180px] overflow-y-auto p-1.5">
          {relocating ? (
            <div className="flex min-h-[180px] flex-col items-center justify-center gap-3 px-6 text-center">
              <p className="break-all text-[12.5px] font-semibold text-white/90">
                {targetName ? `Destino: ${targetPath}` : 'Escribe el nombre nuevo.'}
              </p>
              <p className="text-[10.5px] text-white/45">Los enlaces y marcadores existentes no se actualizarán.</p>
              <button
                ref={confirmRelocationRef}
                autoFocus={confirmingMove}
                onClick={relocate}
                disabled={busy || !targetName || targetPath === selectedEntry?.rel}
                className="rounded-lg border border-accent/30 bg-accent/15 px-4 py-2 text-[11px] font-semibold text-accent hover:bg-accent/20 disabled:opacity-35"
              >
                {renaming ? 'Confirmar nombre nuevo' : 'Confirmar movimiento'}
              </button>
            </div>
          ) : mode === 'create' ? (
            <div className="flex min-h-[180px] flex-col items-center justify-center gap-4 px-6 text-center">
              <div className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04]">
                <FilePlus2 size={18} className="text-accent/80" />
              </div>
              <div>
                <p className="text-[13px] font-semibold text-white/90">
                  {query.trim() ? query.trim().replace(/\.md$/, '') || '.md' : 'Nota nueva'}
                </p>
                <p className="mt-1 text-[10.5px] text-white/40">
                  {selectedFolder?.rel === '.' ? 'Raíz del vault' : selectedFolder?.rel}
                </p>
              </div>
              <button
                onClick={createNote}
                disabled={busy || !query.trim()}
                className="rounded-lg border border-accent/30 bg-accent/15 px-4 py-2 text-[11px] font-semibold text-accent transition-colors hover:bg-accent/20 disabled:cursor-not-allowed disabled:opacity-35"
              >
                Crear y abrir en Aether
              </button>
            </div>
          ) : mode === 'confirm-delete' ? (
            <div className="flex min-h-[220px] flex-col items-center justify-center px-8 text-center">
              <div className="grid h-12 w-12 place-items-center rounded-full border border-red-400/25 bg-red-400/10">
                <TriangleAlert size={20} className="text-red-300/90" />
              </div>
              <p className="mt-4 text-[13px] font-semibold text-white/90">
                ¿Mover este archivo a .trash?
              </p>
              <p className="mt-2 max-w-[520px] break-all text-[10.5px] leading-relaxed text-white/50">
                {pendingDelete?.rel}
              </p>
              <p className="mt-3 text-[10px] text-white/35">
                No se eliminará permanentemente. Aether lo moverá a la papelera local.
              </p>
              <div className="mt-5 flex items-center gap-2">
                <button
                  onClick={goBack}
                  disabled={busy}
                  className="rounded-lg border border-white/12 bg-white/[0.04] px-4 py-2 text-[11px] text-white/70 hover:bg-white/[0.08] disabled:opacity-35"
                >
                  Cancelar
                </button>
                <button
                  onClick={trashFile}
                  disabled={busy}
                  className="rounded-lg border border-red-400/30 bg-red-400/15 px-4 py-2 text-[11px] font-semibold text-red-200 hover:bg-red-400/20 disabled:opacity-35"
                >
                  Mover a .trash
                </button>
              </div>
            </div>
          ) : list.map((item, index) => {
            const Icon =
              mode === 'commands'
                ? item.icon
                : mode === 'bookmarks'
                  ? operation === 'bookmark-delete'
                    ? Trash2
                    : Bookmark
                  : mode === 'folders' || item.isFolder
                    ? Folder
                    : mode === 'delete'
                      ? Trash2
                      : FileText
            const disabled =
              mode === 'commands' &&
              item.current &&
              !currentNote &&
              !(item.operation === 'bookmark-add' && currentPdf)
            return (
              <button
                key={mode === 'commands' || mode === 'bookmarks' ? item.id : item.rel}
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
                     {mode === 'commands'
                       ? item.label
                       : mode === 'bookmarks'
                         ? item.title || noteName(item.rel)
                         : mode === 'folders' && item.rel === '.'
                           ? 'Raíz del vault'
                           : item.name}
                  </p>
                  <p className="mt-0.5 truncate text-[10px] text-white/35">
                    {mode === 'commands'
                      ? disabled
                        ? 'Necesita una nota abierta'
                        : item.detail
                      : mode === 'bookmarks'
                        ? [item.page ? `Página ${item.page}` : item.heading, item.rel]
                            .filter(Boolean)
                            .join(' · ')
                         : mode === 'folders' || mode === 'entries'
                           ? item.rel === '.' ? 'Raíz del vault' : item.rel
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

          {!busy && !relocating && !['create', 'confirm-delete'].includes(mode) && list.length === 0 && (
            <div className="grid min-h-[180px] place-items-center text-center text-[12px] text-white/35">
              <div>
                <Search size={18} className="mx-auto mb-2 text-white/25" />
                {mode === 'bookmarks' && !query
                  ? 'Todavía no hay marcadores. Usa «Añadir un marcador en la posición actual».'
                  : `Nada coincide con «${query}».`}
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
              <span>
                {{
                  commands: `${commands.length} comandos`,
                  bookmarks: `${filteredBookmarks.length} marcadores`,
                  folders: `${folders.length} carpetas`,
                  entries: `${files.length} rutas`,
                  delete: `${files.length} archivos`,
                  create: 'La extensión .md es opcional',
                  'confirm-delete': 'Confirmación obligatoria',
                  rename: 'Confirma para aplicar el cambio',
                  'confirm-move': 'Confirma para aplicar el cambio',
                  notes: `${notes.length} notas`,
                }[mode]}
              </span>
            )}
          </div>
          <span className="flex shrink-0 items-center gap-2">
            {mode !== 'commands' && <span>Retroceso volver</span>}
            {!relocating && !['create', 'confirm-delete'].includes(mode) && <span>↑↓ mover</span>}
            {mode !== 'confirm-delete' && <span>Enter ejecutar</span>}
          </span>
        </div>
      </div>
    </div>
  )
}
