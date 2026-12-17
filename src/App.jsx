import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Folder } from 'lucide-react'
import {
  dockCombo,
  getModule,
  moduleForNote,
  modules,
  carouselModules,
  sectionsForOverview,
  folderPalette,
  moduleForFolder,
  FOLDER_COVER,
} from './modules'
import { useVault, useVaultData } from './lib/vault'
import { hasVault, vault } from './lib/api'
import Ambient from './components/Ambient'
import Header from './components/Header'
import Dock from './components/Dock'
import Setup from './components/Setup'
import { DEFAULT_SHORTCUTS, formatCombo, matches, resolveShortcuts } from './lib/shortcuts'
import { DEFAULT_APPEARANCE, resolveAppearance } from './lib/appearance'
import { readReadingPosition } from './lib/bookmarks'
import { rememberGeneralRoute } from './lib/routeHistory'
import { getSession, invalidateTerminalConfig, startSession, writeSession } from './lib/terminal'
import Page from './components/Page'
import { Empty, Loading } from './components/Empty'

const Search = lazy(() => import('./components/Search'))
const CommandPalette = lazy(() => import('./components/CommandPalette'))
const SplitPicker = lazy(() => import('./components/SplitPicker'))
const Settings = lazy(() => import('./components/Settings'))
const Home = lazy(() => import('./screens/Home'))
const Tasks = lazy(() => import('./screens/Tasks'))
const Browse = lazy(() => import('./screens/Browse'))
const Inbox = lazy(() => import('./screens/Inbox'))
const Note = lazy(() => import('./screens/Note'))
const Pdf = lazy(() => import('./screens/Pdf'))
const ImageViewer = lazy(() => import('./screens/Image'))
const TerminalScreen = lazy(() => import('./screens/Terminal'))
const GitWorkspace = lazy(() => import('./screens/GitWorkspace'))
const Manuals = lazy(() => import('./screens/Manuals'))

const safeDecode = (s) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

function parseHash(raw = window.location.hash) {
  const hash = raw.replace(/^#/, '')
  if (!hash) return { view: 'module', id: 'inicio', sub: '' }
  if (hash.startsWith('nota/')) return { view: 'note', path: safeDecode(hash.slice(5)) }
  if (hash.startsWith('carpeta/')) {
    return { view: 'browse', path: hash.slice(8).split('/').map(safeDecode).join('/') }
  }
  if (hash.startsWith('pdf/')) {
    return { view: 'pdf', path: hash.slice(4).split('/').map(safeDecode).join('/') }
  }
  if (hash.startsWith('imagen/')) {
    return { view: 'image', path: hash.slice(7).split('/').map(safeDecode).join('/') }
  }
  const parts = hash.split('/')
  const id = parts[0]
  if (!modules.some((m) => m.id === id)) return { view: 'module', id: 'inicio', sub: '' }
  const sub = parts.slice(1).map(safeDecode).join('/')
  return { view: 'module', id, sub }
}

function hashOf(route) {
  if (route.view === 'note') return `#nota/${encodeURIComponent(route.path)}`
  if (route.view === 'browse') {
    return `#carpeta/${route.path.split('/').map(encodeURIComponent).join('/')}`
  }
  if (route.view === 'pdf' || route.view === 'image') {
    const kind = route.view === 'pdf' ? 'pdf' : 'imagen'
    return `#${kind}/${route.path.split('/').map(encodeURIComponent).join('/')}`
  }
  if (route.sub) return `#${route.id}/${route.sub.split('/').map(encodeURIComponent).join('/')}`
  return `#${route.id}`
}

function basename(rel = '') {
  return rel.split('/').pop()?.replace(/\.md$/i, '') || rel
}

// Convierte el destino que usa la interfaz (`nota/...`, `carpeta/...`, un id de
// sección…) en una ruta. Devuelve null si no es válido.
function resolveTarget(target) {
  if (!target) return null
  if (typeof target === 'object') return target
  if (target.startsWith('nota/')) return { view: 'note', path: safeDecode(target.slice(5)) }
  if (target.startsWith('carpeta/')) return { view: 'browse', path: target.slice(8) }
  if (target.startsWith('pdf/') || target.startsWith('imagen/')) {
    const [kind, ...rest] = target.split('/')
    return { view: kind === 'pdf' ? 'pdf' : 'image', path: rest.map(safeDecode).join('/') }
  }
  const parts = target.split('/').map(safeDecode)
  if (!modules.some((m) => m.id === parts[0])) return null
  return { view: 'module', id: parts[0], sub: parts.slice(1).join('/') }
}

export default function App() {
  const { covers, refresh, root, ready } = useVault()
  const [route, setRoute] = useState(parseHash)
  const [searchOpen, setSearchOpen] = useState(false)
  const [commandsOpen, setCommandsOpen] = useState(false)
  const [splitPickerOpen, setSplitPickerOpen] = useState(false)
  const [splitRel, setSplitRel] = useState(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [shortcuts, setShortcuts] = useState(DEFAULT_SHORTCUTS)
  const [terminal, setTerminal] = useState({ shell: 'auto', profile: 'auto' })
  const [terminalProfiles, setTerminalProfiles] = useState([])
  const [terminalActive, setTerminalActive] = useState(null)
  const [appearance, setAppearance] = useState(DEFAULT_APPEARANCE)
  const [bookmarks, setBookmarks] = useState([])
  const [focusMode, setFocusMode] = useState(false)
  const [scrollRequest, setScrollRequest] = useState(null)
  const [pdfPageRequest, setPdfPageRequest] = useState(null)
  const [noteFindRequest, setNoteFindRequest] = useState(null)
  const [noteFindOpen, setNoteFindOpen] = useState(false)
  const [presentationOpen, setPresentationOpen] = useState(false)

  const bookmarksRef = useRef([])
  bookmarksRef.current = bookmarks

  const persistBookmarks = useCallback((next) => {
    const value = Array.isArray(next) ? next : []
    setBookmarks(value)
    window.aether?.settings?.setBookmarks?.(value)?.catch?.(() => {})
  }, [])

  // Toma la posición actual del lector. Si aún no hay nota o PDF montado
  // devuelve null y la paleta muestra el aviso sin escribir nada.
  const addBookmark = useCallback(async () => {
    const position = await readReadingPosition()
    if (!position?.rel) return null
    const now = Date.now()
    const id = globalThis.crypto?.randomUUID?.() || `${now}-${Math.random().toString(36).slice(2, 8)}`
    const page = Number.isInteger(position.page) && position.page > 0 ? position.page : 0
    const entry = {
      id,
      rel: position.rel,
      title: position.title || '',
      heading: page ? '' : position.heading || '',
      scroll: page ? 0 : Math.max(0, Math.round(position.scroll || 0)),
      createdAt: now,
    }
    if (page) entry.page = page
    const next = [
      entry,
      ...bookmarksRef.current.filter(
        (item) =>
          !(
            item.rel === entry.rel &&
            (page ? item.page === page : Math.abs((item.scroll || 0) - entry.scroll) < 40)
          ),
      ),
    ].slice(0, 500)
    persistBookmarks(next)
    return entry
  }, [persistBookmarks])

  const removeBookmark = useCallback(
    (id) => {
      const next = bookmarksRef.current.filter((item) => item.id !== id)
      persistBookmarks(next)
      return next
    },
    [persistBookmarks],
  )

  const consumeNoteFindRequest = useCallback(() => {
    setNoteFindRequest(null)
  }, [])

  useEffect(() => {
    let alive = true
    window.aether?.settings
      ?.get?.()
      ?.then((data) => {
        if (!alive) return
        setShortcuts(resolveShortcuts(data?.shortcuts))
        if (data?.terminal) setTerminal(data.terminal)
        setAppearance(resolveAppearance(data?.appearance))
        if (Array.isArray(data?.bookmarks)) setBookmarks(data.bookmarks)
        if (Array.isArray(data?.profiles)) setTerminalProfiles(data.profiles)
        if (data?.terminalActive) setTerminalActive(data.terminalActive)
      })
      ?.catch?.(() => {})
    return () => {
      alive = false
    }
  }, [])

  const changeShortcuts = useCallback((next) => {
    const resolved = resolveShortcuts(next)
    setShortcuts(resolved)
    const pending = window.aether?.settings?.setShortcuts?.(resolved)
    pending?.catch?.(() => {})
  }, [])

  // El shell y la apariencia nuevos se aplican al abrir o reiniciar la terminal.
  const changeTerminal = useCallback((next) => {
    const value = {
      shell: next?.shell || 'auto',
      profile: next?.profile || 'auto',
    }
    setTerminal(value)
    invalidateTerminalConfig()
    window.aether?.settings?.setTerminal?.(value).catch?.(() => {})
    window.aether?.terminal
      ?.config?.()
      ?.then((config) => config && setTerminalActive({ profile: config.profile, shell: config.shell, font: config.font }))
      ?.catch?.(() => {})
  }, [])

  const changeAppearance = useCallback((next) => {
    const value = resolveAppearance(next)
    setAppearance(value)
    window.aether?.settings?.setAppearance?.(value).catch?.(() => {})
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('aether-opaque', !appearance.transparency)
    return () => document.documentElement.classList.remove('aether-opaque')
  }, [appearance.transparency])

  const overviewData = useVaultData(() => vault.overview(sectionsForOverview), [])
  const overview = overviewData.data

  // Historial de notas: solo se guardan los saltos de nota a nota, para que
  // Ctrl+← / Ctrl+→ recorran lecturas y no carpetas o secciones intermedias.
  const routeRef = useRef(route)
  const backRef = useRef([])
  const forwardRef = useRef([])
  // Historial general de pantallas. Las notas consecutivas se agrupan para que
  // Alt+← vuelva a la carpeta/sección anterior; Ctrl+←/→ conserva cada lectura.
  const backRoutesRef = useRef([])
  const forwardRoutesRef = useRef([])
  routeRef.current = route

  const rememberRoute = useCallback((currentHash, nextHash) => {
    rememberGeneralRoute(
      backRoutesRef.current,
      forwardRoutesRef.current,
      currentHash,
      nextHash,
    )
  }, [])

  const navigate = useCallback((target) => {
    const next = resolveTarget(target)
    if (!next) return
    const current = routeRef.current
    const currentHash = hashOf(current)
    const nextHash = hashOf(next)
    if (nextHash === currentHash) return
    if (current.view === 'note' && next.view === 'note') {
      const stack = backRef.current
      if (stack[stack.length - 1] !== currentHash) stack.push(currentHash)
    }
    rememberRoute(currentHash, nextHash)
    forwardRef.current = []
    window.location.hash = nextHash
    setRoute(next)
  }, [rememberRoute])

  const openTerminalAt = useCallback(
    async (cwd) => {
      const session = getSession('main')
      if (session.running) {
        if (session.cwd !== cwd) {
          const quoted = `'${String(cwd).replaceAll("'", "'\\''")}'`
          session.cwd = cwd
          session.cwdRel = cwd
          writeSession('main', `cd -- ${quoted}\r`)
        }
      } else {
        await startSession('main', { cwd })
      }
      navigate('terminal')
    },
    [navigate],
  )

  // Vuelve o avanza en el historial sin registrar el salto como navegación.
  const goHistory = useCallback((direction) => {
    const source = direction === 'back' ? backRef : forwardRef
    const target = source.current.pop()
    if (!target) return false
    const current = routeRef.current
    if (current.view === 'note') {
      const other = direction === 'back' ? forwardRef : backRef
      other.current.push(hashOf(current))
    }
    // El historial de pantalla agrupa los saltos entre notas.
    rememberRoute(hashOf(current), target)
    const next = parseHash(target)
    window.location.hash = target
    setRoute(next)
    return true
  }, [rememberRoute])

  // Historial general de rutas. A diferencia del historial de notas, incluye
  // secciones, carpetas y visores, y no toca Ctrl+← / Ctrl+→.
  const goRouteHistory = useCallback((direction) => {
    const source = direction === 'back' ? backRoutesRef : forwardRoutesRef
    const target = source.current.pop()
    if (!target) return false
    const currentHash = hashOf(routeRef.current)
    if (target === currentHash) return goRouteHistory(direction)
    const other = direction === 'back' ? forwardRoutesRef : backRoutesRef
    other.current.push(currentHash)
    if (other.current.length > 200) other.current.shift()
    const next = parseHash(target)
    window.location.hash = target
    setRoute(next)
    return true
  }, [])

  const openBookmark = useCallback(
    (bookmark) => {
      if (!bookmark?.rel) return
      if (Number.isInteger(bookmark.page) && bookmark.page > 0) {
        navigate(`pdf/${bookmark.rel}`)
        setPdfPageRequest({ rel: bookmark.rel, page: bookmark.page, nonce: Date.now() })
        return
      }
      navigate(`nota/${bookmark.rel}`)
      setScrollRequest({ ...bookmark, nonce: Date.now() })
    },
    [navigate],
  )

  useEffect(() => {
    if (pdfPageRequest && !(route.view === 'pdf' && route.path === pdfPageRequest.rel)) {
      setPdfPageRequest(null)
    }
  }, [route, pdfPageRequest])

  useEffect(() => {
    const onHash = () => setRoute(parseHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // Botones laterales del mouse (DOM 3 = atrás, 4 = adelante). Se escuchan
  // mouseup y auxclick porque el evento depende del backend; el sello evita
  // navegar dos veces si ambos llegan por el mismo clic. El mousedown se
  // cancela para que Chromium no ejecute además su propia navegación.
  useEffect(() => {
    let lastNav = 0
    const onMouseNav = (event) => {
      if (event.button !== 3 && event.button !== 4) return
      if (settingsOpen || searchOpen || commandsOpen || splitPickerOpen) return
      const now = performance.now()
      if (now - lastNav < 350) return
      lastNav = now
      event.preventDefault()
      goRouteHistory(event.button === 3 ? 'back' : 'forward')
    }
    const onMouseDown = (event) => {
      if (event.button !== 3 && event.button !== 4) return
      event.preventDefault()
    }
    window.addEventListener('mousedown', onMouseDown)
    window.addEventListener('mouseup', onMouseNav)
    window.addEventListener('auxclick', onMouseNav)
    return () => {
      window.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('mouseup', onMouseNav)
      window.removeEventListener('auxclick', onMouseNav)
    }
  }, [commandsOpen, goRouteHistory, searchOpen, settingsOpen, splitPickerOpen])

  const browse = route.view === 'browse'
  const browseTop = browse ? route.path.split('/')[0] : ''
  // Visores de archivo: PDF e imágenes se abren fuera de las notas.
  const mediaView = route.view === 'pdf' || route.view === 'image'
  const mediaRel = mediaView ? route.path : ''
  const mediaDir =
    mediaView && route.path.includes('/') ? route.path.slice(0, route.path.lastIndexOf('/')) : ''
  const mediaTop = mediaDir.split('/')[0] || ''

  const mediaModule = useMemo(() => {
    if (!mediaView) return null
    const known = mediaTop ? moduleForFolder(mediaTop) : null
    const cover =
      [known?.cover, FOLDER_COVER[mediaTop], mediaTop].find((key) => key && covers[key]) ?? null
    return {
      id: 'carpeta',
      label: mediaTop || 'Vault',
      title: mediaTop || 'Vault',
      icon: Folder,
      screen: 'browse',
      generic: true,
      palette: known?.palette ?? folderPalette(mediaTop),
      cover,
      coverPos: known?.coverPos,
      crumb: mediaTop ? [mediaTop] : ['Vault'],
    }
  }, [mediaView, mediaTop, covers])

  const browseModule = useMemo(() => {
    if (!browse) return null
    const known = moduleForFolder(browseTop)
    // La portada del banner interior: alias del módulo, alias de carpeta o el
    // nombre exacto de la carpeta. La primera que exista en `covers` gana.
    const cover =
      [known?.cover, FOLDER_COVER[browseTop], browseTop].find((key) => key && covers[key]) ?? null
    return {
      id: 'carpeta',
      label: browseTop,
      title: browseTop,
      icon: Folder,
      screen: 'browse',
      folder: browseTop,
      generic: true,
      palette: known?.palette ?? folderPalette(browseTop),
      cover,
      coverPos: known?.coverPos,
      crumb: [browseTop],
    }
  }, [browse, browseTop, covers])

  const noteMode = !browse && !mediaView && (route.view === 'note' || getModule(route.id).screen === 'note')
  // Una nota abierta dentro de una carpeta hereda la portada de esa carpeta
  // (o la de su módulo) para que el banner no caiga siempre en Bandeja.
  const noteModule = useMemo(() => {
    if (!noteMode || route.view !== 'note') return null
    const base = moduleForNote(route.path)
    const folder = route.path.includes('/') ? route.path.split('/')[0] : ''
    if (!folder) return base
    const known = moduleForFolder(folder)
    const cover = [known?.cover, FOLDER_COVER[folder], folder].find((key) => key && covers[key])
    return cover && cover !== base.cover ? { ...base, cover } : base
  }, [noteMode, route, covers])
  const activeModule = browse
    ? browseModule
    : mediaView
      ? mediaModule
      : noteMode
        ? route.view === 'note'
          ? noteModule
          : getModule(route.id)
        : getModule(route.id)

  const dockActive = browse
    ? (moduleForFolder(browseTop)?.id ?? 'carpeta')
    : mediaView
      ? (moduleForFolder(mediaTop)?.id ?? 'carpeta')
      : activeModule.id
  const noteRel = noteMode ? (route.view === 'note' ? route.path : activeModule.note) : null

  useEffect(() => {
    if (!noteMode) setFocusMode(false)
  }, [noteMode])

  useEffect(() => {
    if (!noteMode) {
      setSplitRel(null)
      setSplitPickerOpen(false)
    }
  }, [noteMode])

  // Esc cierra configuración o búsqueda, vuelve de una nota y luego a Inicio.
  useEffect(() => {
    const onKey = (e) => {
      // Con el foco en la terminal, las teclas son del shell (Ctrl+C, Esc…).
      if (e.target?.closest?.('.aether-term')) return
      if (matches(e, 'Ctrl+,')) {
        e.preventDefault()
        setSearchOpen(false)
        setCommandsOpen(false)
        setSplitPickerOpen(false)
        setSettingsOpen((v) => !v)
        return
      }
      if (e.key === 'Escape') {
        if (settingsOpen) {
          setSettingsOpen(false)
          return
        }
        if (commandsOpen) {
          setCommandsOpen(false)
          return
        }
        if (splitPickerOpen) {
          setSplitPickerOpen(false)
          return
        }
        // `Note` cierra su barra con este mismo evento. La app solo evita que
        // el Esc continúe y saque al lector de la nota.
        if (noteFindOpen) return
        if (presentationOpen) return
        if (focusMode) {
          setFocusMode(false)
          return
        }
        if (searchOpen) {
          setSearchOpen(false)
          return
        }
        if (mediaView) {
          navigate(mediaDir ? `carpeta/${mediaDir}` : 'inicio')
          return
        }
        if (noteMode) {
          if (route.view === 'note') navigate(activeModule.id)
          else navigate('inicio')
          return
        }
        if (route.id !== 'inicio') navigate('inicio')
        return
      }
      if (settingsOpen) return
      if (splitPickerOpen) return
      if (noteMode && matches(e, shortcuts.focusMode)) {
        e.preventDefault()
        setFocusMode((value) => !value)
        return
      }
      if (matches(e, shortcuts.commandPalette)) {
        e.preventDefault()
        setSearchOpen(false)
        setSplitPickerOpen(false)
        setCommandsOpen((value) => !value)
        return
      }
      if (commandsOpen) return
      if (matches(e, shortcuts.gitWorkspace)) {
        e.preventDefault()
        setSearchOpen(false)
        setCommandsOpen(false)
        setSplitPickerOpen(false)
        navigate('git')
        return
      }

      // Historial de notas. Se ignora dentro de un campo para no pisar el
      // movimiento del cursor de texto.
      if (!searchOpen && !splitPickerOpen && !settingsOpen) {
        const tag = e.target?.tagName
        const typing =
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          e.target?.isContentEditable
        if (!typing && matches(e, shortcuts.navBack)) {
          if (goRouteHistory('back')) e.preventDefault()
          return
        }
        if (!typing && matches(e, shortcuts.navForward)) {
          if (goRouteHistory('forward')) e.preventDefault()
          return
        }
        if (!typing && matches(e, shortcuts.historyBack)) {
          if (goHistory('back')) e.preventDefault()
          return
        }
        if (!typing && matches(e, shortcuts.historyForward)) {
          if (goHistory('forward')) e.preventDefault()
          return
        }
      }

      if (!searchOpen && noteMode && matches(e, shortcuts.splitView)) {
        e.preventDefault()
        setSplitPickerOpen(true)
        return
      }
      if (matches(e, shortcuts.search)) {
        e.preventDefault()
        setSplitPickerOpen(false)
        setSearchOpen((v) => !v)
        return
      }
      if (matches(e, shortcuts.searchAlt)) {
        const tag = e.target?.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [searchOpen, commandsOpen, splitPickerOpen, settingsOpen, focusMode, noteFindOpen, presentationOpen, shortcuts, noteMode, mediaView, mediaDir, route.id, activeModule.id, navigate, goHistory, goRouteHistory])

  // Ctrl+1…0: secciones del dock. Va en captura para funcionar también con el
  // foco dentro de la terminal, donde el resto de teclas pertenece al shell.
  useEffect(() => {
    const onKey = (e) => {
      if (settingsOpen || searchOpen || commandsOpen || splitPickerOpen) return
      if (document.querySelector('[data-aether-modal="1"]')) return
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return
      const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code || '')
      if (!digit) return
      const target = modules.find((m, i) => dockCombo(i) === `Ctrl+${digit[1]}`)
      if (!target) return
      e.preventDefault()
      e.stopPropagation()
      navigate(target.id)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [settingsOpen, searchOpen, commandsOpen, splitPickerOpen, navigate])

  const titleName = browse
    ? route.path.split('/').pop()
    : mediaView
      ? basename(mediaRel)
      : noteMode
        ? splitRel
          ? `${basename(noteRel)} + ${basename(splitRel)}`
          : basename(noteRel)
        : activeModule.title ?? activeModule.label

  useEffect(() => {
    document.title = `${titleName} · Aether`
  }, [titleName])

  const crumbs = useMemo(() => {
    if (mediaView) {
      const parts = route.path.split('/')
      const file = parts.pop()
      return [
        ...parts.map((part, i) => ({
          label: part,
          to: `carpeta/${parts.slice(0, i + 1).join('/')}`,
        })),
        { label: file },
      ]
    }
    if (route.view === 'browse') {
      const parts = route.path.split('/').filter(Boolean)
      return parts.map((part, i) => ({
        label: part,
        to: i < parts.length - 1 ? `carpeta/${parts.slice(0, i + 1).join('/')}` : undefined,
      }))
    }
    if (route.view === 'note') {
      return [
        { label: activeModule.label, to: activeModule.id },
        { label: splitRel ? `${basename(route.path)} + ${basename(splitRel)}` : basename(route.path) },
      ]
    }
    if (route.id === 'inicio') return [{ label: 'Inicio' }]
    const base = { label: activeModule.label, to: activeModule.sub ? activeModule.id : undefined }
    if (!route.sub) return [base]
    const parts = route.sub.split('/')
    return [
      { label: activeModule.label, to: activeModule.id },
      ...parts.map((part, i) => ({
        label: part,
        to: i < parts.length - 1 ? `${activeModule.id}/${parts.slice(0, i + 1).join('/')}` : undefined,
      })),
    ]
  }, [route, activeModule, mediaView, splitRel])

  const badges = {
    tareas: overview?.tasks?.pending || 0,
    bandeja: overview?.inbox || 0,
  }

  if (!hasVault) {
    return (
      <div className="grid h-full place-items-center bg-[#0b0c0f] px-8">
        <div className="glass max-w-lg rounded-2xl p-8 text-center">
          <p className="font-display text-lg font-bold">Sin conexión con el vault</p>
          <p className="mt-2 text-[13px] leading-relaxed text-white/55">
            Aether necesita Electron para leer Obsidian. Arráncalo desde la carpeta del proyecto:
          </p>
          <pre className="mt-4 rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-left text-[12px] text-accent/90">
            cd aether{'\n'}npm install{'\n'}npm start
          </pre>
        </div>
      </div>
    )
  }

  if (ready && root && root.ok === false) return <Setup root={root} />

  const focusActive = noteMode && focusMode

  const screen = (() => {
    if (route.view === 'pdf') {
      return (
        <Pdf
          rel={route.path}
          pageRequest={pdfPageRequest?.rel === route.path ? pdfPageRequest : null}
          onNavigate={navigate}
          dark={appearance.pdfDark === true}
          onDarkChange={(pdfDark) => changeAppearance({ ...appearance, pdfDark })}
        />
      )
    }
    if (route.view === 'image') {
      return (
        <ImageViewer
          rel={route.path}
          onNavigate={navigate}
          keysActive={!searchOpen && !commandsOpen && !settingsOpen}
        />
      )
    }
    if (browse) {
      return (
        <Browse
          key={route.path}
          module={browseModule}
          sub={route.path}
          onNavigate={navigate}
          onOpenNote={(rel) => navigate(`nota/${rel}`)}
          onOpenMedia={(item) => navigate(`${item.kind === 'pdf' ? 'pdf' : 'imagen'}/${item.rel}`)}
        />
      )
    }
    if (noteMode) {
      return (
        <Note
          rel={noteRel}
          module={activeModule}
          secondaryRel={splitRel}
          onNavigate={navigate}
          onOpenNote={(rel) => navigate(`nota/${rel}`)}
          onOpenSecondary={setSplitRel}
          onReplaceSecondary={() => setSplitPickerOpen(true)}
          onCloseSplit={() => setSplitRel(null)}
          shortcuts={shortcuts}
          focus={focusActive}
          onExitFocus={() => setFocusMode(false)}
          scrollRequest={scrollRequest}
          findRequest={noteFindRequest}
          onFindRequestHandled={consumeNoteFindRequest}
          onFindOpenChange={setNoteFindOpen}
          onPresentationOpenChange={setPresentationOpen}
          onOpenGit={(id) => {
            const pending = window.aether?.git?.setActive?.(id)
            const target = String(id || '').startsWith('github:') ? 'git/github' : 'git/local'
            if (pending?.finally) pending.catch(() => {}).finally(() => navigate(target))
            else navigate(target)
          }}
          keysActive={!searchOpen && !commandsOpen && !splitPickerOpen && !settingsOpen}
        />
      )
    }
    switch (activeModule.screen) {
      case 'home':
        return (
          <Home
            overview={overview}
            loading={overviewData.loading}
            onOpen={navigate}
            onNavigate={navigate}
            shortcuts={shortcuts}
            keysActive={!searchOpen && !commandsOpen && !settingsOpen}
            carouselAutoplay={appearance.carouselAutoplay}
          />
        )
      case 'tasks':
        return <Tasks module={activeModule} onNavigate={navigate} />
      case 'browse':
        return (
          <Browse
            module={activeModule}
            sub={route.sub}
            onNavigate={navigate}
            onOpenNote={(rel) => navigate(`nota/${rel}`)}
            onOpenMedia={(item) => navigate(`${item.kind === 'pdf' ? 'pdf' : 'imagen'}/${item.rel}`)}
          />
        )
      case 'inbox':
        return <Inbox module={activeModule} onOpenNote={(rel) => navigate(`nota/${rel}`)} />
      case 'manuals':
        return <Manuals module={activeModule} />
      case 'terminal':
        return <TerminalScreen />
      case 'git':
        return (
          <GitWorkspace
            module={activeModule}
            onOpenNote={(rel) => navigate(`nota/${rel}`)}
            onOpenTerminal={openTerminalAt}
            initialView={route.sub}
          />
        )
      default:
        return (
          <Page>
            <Empty>Esta sección no tiene vista todavía.</Empty>
          </Page>
        )
    }
  })()

  return (
    <div className={`relative h-full overflow-hidden${focusActive ? ' aether-focus-mode' : ''}`}>
      {!focusActive && (
        <Ambient
          module={activeModule}
          covers={covers}
          transparency={appearance.transparency}
        />
      )}

      <div className="relative z-10 flex h-full flex-col">
        {!focusActive && (
          <Header
            crumbs={crumbs}
            onNavigate={navigate}
            showFocus={noteMode}
            focus={focusActive}
            focusCombo={formatCombo(shortcuts.focusMode)}
            onToggleFocus={() => setFocusMode((value) => !value)}
            onSearch={() => {
              setCommandsOpen(false)
              setSplitPickerOpen(false)
              setSearchOpen(true)
            }}
            onCommands={() => {
              setSearchOpen(false)
              setSplitPickerOpen(false)
              setCommandsOpen(true)
            }}
            onSettings={() => {
              setSearchOpen(false)
              setCommandsOpen(false)
              setSplitPickerOpen(false)
              setSettingsOpen(true)
            }}
            onRefresh={refresh}
          />
        )}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={
              browse
                ? `carpeta:${route.path}`
                : mediaView
                  ? `${route.view}:${route.path}`
                  : noteMode
                    ? `note:${noteRel}`
                    : route.sub
                      ? `${route.id}/${route.sub}`
                      : route.id
            }
            className="flex min-h-0 flex-1 flex-col"
            initial={{ opacity: 0, y: 7 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
          >
            <Suspense
              fallback={
                <Page>
                  <Loading label="Cargando módulo…" />
                </Page>
              }
            >
              {screen}
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </div>

      {!focusActive && <Dock active={dockActive} onSelect={navigate} badges={badges} />}

      <Suspense fallback={null}>
        {searchOpen && (
          <Search
            open
            onClose={() => setSearchOpen(false)}
            onOpenNote={(rel) => navigate(`nota/${rel}`)}
            onOpenText={(hit, query) => {
              navigate(`nota/${hit.rel}`)
              setNoteFindRequest({ rel: hit.rel, query, nonce: Date.now() })
            }}
            onNavigate={navigate}
            recents={overview?.recent || []}
            sections={carouselModules.map((m) => ({ id: m.id, label: m.label }))}
          />
        )}

        {commandsOpen && (
          <CommandPalette
            open
            onClose={() => setCommandsOpen(false)}
            currentNote={noteRel}
            currentPdf={route.view === 'pdf' ? route.path : null}
            bookmarks={bookmarks}
            onAddBookmark={addBookmark}
            onOpenBookmark={openBookmark}
            onDeleteBookmark={removeBookmark}
            onRelocate={(from, to) => {
              const movedPath = (rel) =>
                rel === from || rel?.startsWith(`${from}/`) ? `${to}${rel.slice(from.length)}` : rel
              setSplitRel(movedPath)
              const current = routeRef.current
              if (current.view === 'module') {
                if (current.id !== route.id || current.sub !== route.sub) return
                if (noteRel && movedPath(noteRel) !== noteRel) {
                  navigate({ view: 'note', path: movedPath(noteRel) })
                } else if (activeModule.screen === 'browse') {
                  const { folder } = activeModule
                  const sub = current.sub
                  const rel = !sub ? folder : sub === folder || sub.startsWith(`${folder}/`) ? sub : `${folder}/${sub}`
                  if (movedPath(rel) !== rel) navigate({ view: 'browse', path: movedPath(rel) })
                }
              } else if (movedPath(current.path) !== current.path) {
                navigate({ ...current, path: movedPath(current.path) })
              }
            }}
            onNavigate={(target) => {
              navigate(target)
              setCommandsOpen(false)
            }}
            onOpenNote={(rel) => {
              navigate(`nota/${rel}`)
              setCommandsOpen(false)
            }}
          />
        )}

        {splitPickerOpen && noteMode && (
          <SplitPicker
            open
            replacing={Boolean(splitRel)}
            onClose={() => setSplitPickerOpen(false)}
            onSelect={(rel) => {
              setSplitRel(rel)
              setSplitPickerOpen(false)
            }}
          />
        )}

        {settingsOpen && (
          <Settings
            open
            onClose={() => setSettingsOpen(false)}
            shortcuts={shortcuts}
            onChange={changeShortcuts}
            persistNote="Se guarda en ~/.config/aether.json"
            vaultRoot={root}
            onChooseVault={() => vault.chooseVault?.()}
            terminal={terminal}
            terminalProfiles={terminalProfiles}
            terminalActive={terminalActive}
            onTerminalChange={changeTerminal}
            appearance={appearance}
            onAppearanceChange={changeAppearance}
          />
        )}
      </Suspense>
    </div>
  )
}
