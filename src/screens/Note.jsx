import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  FolderOpen,
  GitBranch,
  Hash,
  Link2,
  ListChecks,
  MapPin,
  Minimize2,
  MonitorPlay,
  Search,
  SquareTerminal,
  Tag,
  X,
} from 'lucide-react'
import Page from '../components/Page'
import Terminal from '../components/Terminal'
import { stopSession } from '../lib/terminal'
import { formatCombo, comboParts, matches } from '../lib/shortcuts'
import Banner from '../components/Banner'
import SplitBanner from '../components/SplitBanner'
import Presentation from '../components/Presentation'
import { Empty, Loading } from '../components/Empty'
import { useVault, useVaultData } from '../lib/vault'
import { vault } from '../lib/api'
import { renderMarkdown, slugify } from '../lib/markdown'
import { hydrateNote } from '../lib/notePlugins'
import { registerReadingPosition } from '../lib/bookmarks'
import { longDate, relativeTime } from '../lib/date'
import { FOLDER_COVER, moduleForFolder, moduleForNote } from '../modules'

const THEME = {
  sakura: '#f2a7c3',
  oceano: '#5fb8d8',
  menta: '#7fd8a8',
  galaxia: '#9a8af0',
  cyber: '#5ff0d0',
  bosque: '#7ac07a',
  aurora: '#a0e0d0',
  morado: '#b48af0',
  naranja: '#f0a86a',
  azulCeleste: '#8ac0f0',
  carbon: '#a0a0a0',
  desierto: '#e0c080',
  volcan: '#e07050',
  rojo: '#e06060',
}

function stripLeadingTitle(body, title) {
  const m = /^\s*#\s+(.+)\n+/.exec(body)
  if (!m) return body
  const clean = (s) => s.toLowerCase().trim()
  return clean(m[1]) === clean(title) ? body.slice(m[0].length) : body
}

// Enlaces como `[[Nota#Sección]]` abren otra nota; la sección se guarda aquí y
// se aplica en cuanto su HTML está en el documento.
const pendingAnchors = new Map()

// Las imágenes y los diagramas de una nota cargan de forma diferida y cambian
// la altura después del salto. Se centra el encabezado y se corrige mientras el
// diseño se estabiliza; cualquier gesto del usuario cancela la corrección.
function scrollToHeading(host, anchor) {
  let container = host
  while (container && container !== document.body) {
    const style = window.getComputedStyle(container)
    if (
      /(auto|scroll)/.test(style.overflowY) &&
      container.scrollHeight > container.clientHeight + 4
    ) {
      break
    }
    container = container.parentElement
  }
  if (container === document.body) container = null

  let cancelled = false
  const cancel = () => {
    cancelled = true
  }
  const gestures = ['wheel', 'touchstart', 'keydown']
  gestures.forEach((name) => window.addEventListener(name, cancel, { passive: true }))

  const center = (behavior = 'smooth') => {
    if (cancelled || !anchor.isConnected) return
    const box = anchor.getBoundingClientRect()
    const frame = container?.getBoundingClientRect()
    const viewTop = frame ? frame.top : 0
    const viewHeight = frame ? frame.height : window.innerHeight
    const delta = box.top + box.height / 2 - (viewTop + viewHeight / 2)
    if (Math.abs(delta) < 6) return
    if (container) container.scrollTo({ top: container.scrollTop + delta, behavior })
    else window.scrollBy({ top: delta, behavior })
  }

  center()
  const article = anchor.closest('article') || host
  const observer =
    typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => center('auto'))
      : null
  observer?.observe(article)
  const timers = [400, 1200].map((ms) =>
    window.setTimeout(() => center('auto'), ms),
  )
  window.setTimeout(() => {
    observer?.disconnect()
    gestures.forEach((name) => window.removeEventListener(name, cancel))
  }, 4000)
  return () => {
    cancelled = true
    observer?.disconnect()
    timers.forEach((id) => window.clearTimeout(id))
    gestures.forEach((name) => window.removeEventListener(name, cancel))
  }
}

function AsideCard({ title, children }) {
  return (
    <section className="glass rounded-2xl px-4 py-3.5">
      <h3 className="mb-2 text-[9px] font-bold uppercase tracking-[0.16em] text-white/35">{title}</h3>
      {children}
    </section>
  )
}

function noteStyle(data) {
  const cssclasses = data
    ? Array.isArray(data.fm?.cssclasses)
      ? data.fm.cssclasses
      : data.fm?.cssclass
        ? String(data.fm.cssclass).split(/\s+/)
        : []
    : []
  return {
    cornell: cssclasses.includes('cornell-note'),
    theme: cssclasses.map((name) => THEME[name]).find(Boolean),
  }
}

function noteModule(rel, covers) {
  const base = moduleForNote(rel)
  const folder = rel.includes('/') ? rel.split('/')[0] : ''
  if (!folder) return base
  const known = moduleForFolder(folder)
  const cover = [known?.cover, FOLDER_COVER[folder], folder].find((key) => key && covers[key])
  return cover && cover !== base.cover ? { ...base, cover } : base
}

function findTextRanges(root, query) {
  const needle = String(query || '').toLocaleLowerCase('es')
  if (!root || !needle) return []
  const ranges = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let node = walker.nextNode()
  while (node && ranges.length < 1000) {
    const parent = node.parentElement
    const hidden =
      !parent ||
      parent.closest('[hidden], [aria-hidden="true"], .md-diagram-source, [data-code-source]') ||
      (parent.checkVisibility && !parent.checkVisibility({ checkOpacity: false }))
    if (!hidden) {
      const text = node.textContent || ''
      const folded = text.toLocaleLowerCase('es')
      let at = folded.indexOf(needle)
      while (at !== -1 && ranges.length < 1000) {
        const range = document.createRange()
        range.setStart(node, at)
        range.setEnd(node, at + needle.length)
        ranges.push(range)
        at = folded.indexOf(needle, at + Math.max(needle.length, 1))
      }
    }
    node = walker.nextNode()
  }
  return ranges
}

export default function Note({
  rel,
  module,
  secondaryRel,
  onNavigate,
  onOpenNote,
  onOpenSecondary,
  onReplaceSecondary,
  onCloseSplit,
  shortcuts,
  focus = false,
  onExitFocus,
  scrollRequest = null,
  findRequest = null,
  onFindRequestHandled,
  onFindOpenChange,
  onPresentationOpenChange,
  onOpenGit,
  keysActive = true,
}) {
  const { assets, covers, notify } = useVault()
  const { data, loading, error } = useVaultData(() => vault.note(rel), [rel])
  const {
    data: secondaryData,
    loading: secondaryLoading,
    error: secondaryError,
  } = useVaultData(
    () => (secondaryRel ? vault.note(secondaryRel) : Promise.resolve(null)),
    [secondaryRel],
  )
  const [copied, setCopied] = useState(false)
  const [termOpen, setTermOpen] = useState(false)
  const [body, setBody] = useState('')
  const [rendering, setRendering] = useState(false)
  const [renderError, setRenderError] = useState(null)
  const [secondaryBody, setSecondaryBody] = useState('')
  const [secondaryRendering, setSecondaryRendering] = useState(false)
  const [secondaryRenderError, setSecondaryRenderError] = useState(null)
  const [activePane, setActivePane] = useState('left')
  const [splitHint, setSplitHint] = useState(false)
  const [findOpen, setFindOpen] = useState(false)
  const [findQuery, setFindQuery] = useState('')
  const [findIndex, setFindIndex] = useState(0)
  const [findCount, setFindCount] = useState(0)
  const [presentationOpen, setPresentationOpen] = useState(false)
  const [gitLinks, setGitLinks] = useState([])
  const hasSplit = Boolean(secondaryRel)
  const pageRef = useRef(null)
  const contentRef = useRef(null)
  const leftScrollRef = useRef(null)
  const rightScrollRef = useRef(null)
  const prefixRef = useRef(0)
  const hintTimerRef = useRef(0)
  const readingPositionRef = useRef({ single: 0, split: 0, wasSplit: false })
  const findInputRef = useRef(null)
  const findRangesRef = useRef([])
  const articleRef = useRef(null)
  const secondaryArticleRef = useRef(null)
  const termOpenRef = useRef(false)
  termOpenRef.current = termOpen

  useEffect(() => {
    let alive = true
    window.aether?.git
      ?.linksForNote(rel)
      ?.then((links) => alive && setGitLinks(Array.isArray(links) ? links : []))
      ?.catch?.(() => alive && setGitLinks([]))
    return () => {
      alive = false
    }
  }, [rel])

  // Al salir de la nota se cierra el PTY del panel (la sesión `main` no se toca).
  useEffect(
    () => () => {
      if (termOpenRef.current) stopSession('note')
    },
    [],
  )

  const closeTerminal = () => {
    setTermOpen(false)
    stopSession('note')
  }

  const combo = shortcuts?.noteTerminal
  const findCombo = shortcuts?.findInNote
  const presentationCombo = shortcuts?.presentationMode

  useEffect(() => {
    onPresentationOpenChange?.(presentationOpen)
    return () => onPresentationOpenChange?.(false)
  }, [onPresentationOpenChange, presentationOpen])

  const clearFindHighlights = useCallback(() => {
    CSS.highlights?.delete('note-find')
    CSS.highlights?.delete('note-find-active')
    findRangesRef.current = []
  }, [])

  const activateFindMatch = useCallback(
    (requested, scroll = true) => {
      const ranges = findRangesRef.current
      if (!ranges.length) {
        setFindIndex(0)
        return
      }
      const index = ((requested % ranges.length) + ranges.length) % ranges.length
      const active = ranges[index]
      if (CSS.highlights && globalThis.Highlight) {
        CSS.highlights.set(
          'note-find',
          new Highlight(...ranges.filter((_range, at) => at !== index)),
        )
        CSS.highlights.set('note-find-active', new Highlight(active))
      }
      setFindIndex(index)
      if (!scroll) return
      const container =
        hasSplit && activePane === 'right'
          ? rightScrollRef.current
          : hasSplit
            ? leftScrollRef.current
            : pageRef.current
      const rect = active.getBoundingClientRect()
      const viewport = container?.getBoundingClientRect()
      if (!container || !viewport || !rect) return
      if (rect.top < viewport.top + 36 || rect.bottom > viewport.bottom - 36) {
        container.scrollBy({
          top: rect.top - viewport.top - container.clientHeight / 3,
          behavior: 'smooth',
        })
      }
    },
    [activePane, hasSplit],
  )

  const closeFind = useCallback(() => {
    clearFindHighlights()
    setFindOpen(false)
    setFindCount(0)
  }, [clearFindHighlights])

  useEffect(() => {
    onFindOpenChange?.(findOpen)
    return () => onFindOpenChange?.(false)
  }, [findOpen, onFindOpenChange])

  // La búsqueda local usa la API CSS Custom Highlight: marca texto sin
  // reescribir el HTML ni desmontar diagramas, enlaces o bloques de código.
  useEffect(() => {
    clearFindHighlights()
    if (!findOpen || !findQuery) {
      setFindCount(0)
      setFindIndex(0)
      return undefined
    }
    const root =
      hasSplit && activePane === 'right' ? secondaryArticleRef.current : articleRef.current
    const ranges = findTextRanges(root, findQuery)
    findRangesRef.current = ranges
    setFindCount(ranges.length)
    activateFindMatch(0)
    return clearFindHighlights
  }, [
    activePane,
    activateFindMatch,
    body,
    clearFindHighlights,
    findOpen,
    findQuery,
    hasSplit,
    secondaryBody,
  ])

  // Un resultado de la búsqueda global abre la nota y continúa aquí con la
  // misma consulta para saltar a la primera coincidencia visible.
  useEffect(() => {
    if (!findRequest || !data || data.rel !== findRequest.rel || !body) return
    setFindQuery(findRequest.query || '')
    setFindOpen(true)
    onFindRequestHandled?.()
    window.requestAnimationFrame(() => findInputRef.current?.focus())
  }, [body, data, findRequest, onFindRequestHandled])

  // Atajo configurable de búsqueda local. `Esc` cierra primero esta barra y
  // no sale de la nota; Enter y Shift+Enter navegan las coincidencias.
  useEffect(() => {
    if (!keysActive && !findOpen) return undefined
    const onKey = (event) => {
      if (event.target?.closest?.('.aether-term')) return
      if (findOpen && event.key === 'Escape') {
        event.preventDefault()
        event.stopImmediatePropagation()
        closeFind()
        return
      }
      if (!keysActive || !findCombo || !matches(event, findCombo)) return
      event.preventDefault()
      event.stopImmediatePropagation()
      setFindOpen(true)
      window.requestAnimationFrame(() => {
        findInputRef.current?.focus()
        findInputRef.current?.select()
      })
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [closeFind, findCombo, findOpen, keysActive])

  useEffect(() => {
    if (!keysActive || !presentationCombo) return undefined
    const onKey = (event) => {
      if (!matches(event, presentationCombo)) return
      if (event.target?.closest?.('input, textarea, select, [contenteditable="true"], .aether-term')) return
      event.preventDefault()
      event.stopImmediatePropagation()
      setPresentationOpen(true)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [keysActive, presentationCombo])

  // Atajo configurable para abrir o cerrar la terminal de la nota. Se permite
  // incluso con el foco dentro del panel: es un interruptor de la interfaz.
  useEffect(() => {
    if (!keysActive || !combo || secondaryRel) return undefined
    const onKey = (event) => {
      const inTerminal = !!event.target?.closest?.('.aether-term')
      if (!inTerminal) {
        const tag = event.target?.tagName
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          event.target?.isContentEditable
        ) {
          return
        }
      }
      if (!matches(event, combo)) return
      // Dentro de la terminal solo se permiten combinaciones con modificador:
      // una tecla suelta (o con Shift) debe escribir en el shell.
      if (inTerminal) {
        const { mods } = comboParts(combo)
        if (!mods.ctrl && !mods.alt && !mods.meta) return
      }
      event.preventDefault()
      event.stopPropagation()
      if (termOpen) closeTerminal()
      else setTermOpen(true)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [combo, keysActive, secondaryRel, termOpen])

  useEffect(() => {
    if (!secondaryRel || !termOpenRef.current) return
    setTermOpen(false)
    stopSession('note')
  }, [secondaryRel])

  // Cambia el panel activo y le da el foco para que las teclas de desplazamiento
  // muevan esa columna y no la página.
  const focusPane = useCallback((side) => {
    setActivePane(side)
    window.requestAnimationFrame(() => {
      const target = side === 'left' ? leftScrollRef.current : rightScrollRef.current
      target?.focus({ preventScroll: true })
    })
  }, [])

  // Un clic en un enlace o botón de la nota no debe robarle el foco.
  const activatePane = useCallback(
    (side, event) => {
      if (event?.target?.closest?.('a, button, input, textarea, select, summary, [role="button"]')) {
        return
      }
      focusPane(side)
    },
    [focusPane]
  )

  // Al cerrar la pantalla dividida el panel activo vuelve a la izquierda, para
  // que la próxima división no herede el foco de la anterior.
  useEffect(() => {
    if (!hasSplit) setActivePane('left')
  }, [hasSplit])

  // Pantalla dividida con las teclas de nvim: `s` y luego `h`/`l` cambian de
  // panel; `Ctrl+W` cierra el panel activo. Si el foco está en un campo o en la
  // terminal, las teclas pertenecen al campo o al shell.
  useEffect(() => {
    if (!keysActive || !hasSplit) {
      window.clearTimeout(hintTimerRef.current)
      prefixRef.current = 0
      setSplitHint(false)
      return undefined
    }

    const closeActive = () => {
      if (activePane === 'right' || !secondaryRel) {
        onCloseSplit()
        return
      }
      // Cerrar el panel izquierdo deja la nota derecha como nota única.
      const keep = secondaryRel
      onCloseSplit()
      onNavigate(`nota/${keep}`)
    }

    const onKey = (event) => {
      if (event.target?.closest?.('.aether-term')) return
      const tag = event.target?.tagName
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        event.target?.isContentEditable
      ) {
        return
      }
      const key = String(event.key).toLowerCase()
      const hasCtrl = event.ctrlKey || event.metaKey

      if (hasCtrl && !event.altKey && !event.shiftKey && key === 'w') {
        event.preventDefault()
        event.stopPropagation()
        closeActive()
        return
      }

      if (hasCtrl || event.altKey || event.shiftKey || event.repeat) return

      if (event.key === 'Escape') {
        window.clearTimeout(hintTimerRef.current)
        prefixRef.current = 0
        setSplitHint(false)
        return
      }

      if (key === 's') {
        event.preventDefault()
        prefixRef.current = Date.now() + 1000
        setSplitHint(true)
        window.clearTimeout(hintTimerRef.current)
        hintTimerRef.current = window.setTimeout(() => {
          prefixRef.current = 0
          setSplitHint(false)
        }, 1000)
        return
      }

      if (Date.now() > prefixRef.current) return
      if (key !== 'h' && key !== 'l') return
      event.preventDefault()
      prefixRef.current = 0
      window.clearTimeout(hintTimerRef.current)
      setSplitHint(false)
      focusPane(key === 'h' ? 'left' : 'right')
    }

    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.clearTimeout(hintTimerRef.current)
    }
  }, [activePane, focusPane, hasSplit, keysActive, onCloseSplit, onNavigate, secondaryRel])

  const { cornell, theme } = noteStyle(data)
  const { cornell: secondaryCornell, theme: secondaryTheme } = noteStyle(secondaryData)

  useEffect(() => {
    if (!data) {
      setBody('')
      return undefined
    }
    const controller = new AbortController()
    setBody('')
    setRendering(true)
    setRenderError(null)
    renderMarkdown(stripLeadingTitle(data.body, data.title), assets, {
      cornell,
      signal: controller.signal,
    })
      .then((html) => {
        if (!controller.signal.aborted) setBody(html)
      })
      .catch((error) => {
        if (error?.name !== 'AbortError' && !controller.signal.aborted) {
          setRenderError(error)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setRendering(false)
      })
    return () => controller.abort()
  }, [data, assets, cornell])

  useEffect(() => {
    if (!secondaryData) {
      setSecondaryBody('')
      setSecondaryRendering(false)
      setSecondaryRenderError(null)
      return undefined
    }
    const controller = new AbortController()
    setSecondaryBody('')
    setSecondaryRendering(true)
    setSecondaryRenderError(null)
    renderMarkdown(stripLeadingTitle(secondaryData.body, secondaryData.title), assets, {
      cornell: secondaryCornell,
      signal: controller.signal,
    })
      .then((html) => {
        if (!controller.signal.aborted) setSecondaryBody(html)
      })
      .catch((reason) => {
        if (reason?.name !== 'AbortError' && !controller.signal.aborted) {
          setSecondaryRenderError(reason)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setSecondaryRendering(false)
      })
    return () => controller.abort()
  }, [secondaryData, assets, secondaryCornell])

  // KaTeX ya viene en el HTML; TikZ y PlantUML necesitan montarse después.
  useEffect(() => {
    if (body) hydrateNote(articleRef.current)
  }, [body])

  useEffect(() => {
    if (secondaryBody) hydrateNote(secondaryArticleRef.current)
  }, [secondaryBody])

  // Aplica la sección pedida por un enlace `[[Nota#Sección]]` cuando la nota
  // destino ya está montada, en cualquiera de las dos mitades.
  useEffect(() => {
    if (!pendingAnchors.size) return undefined
    const timer = window.setTimeout(() => {
      const apply = (rel, article) => {
        const heading = rel ? pendingAnchors.get(rel) : null
        if (!heading || !article) return
        const slug = slugify(heading)
        const anchor =
          article.querySelector(`#s-${slug}`) ||
          [...article.querySelectorAll('h1,h2,h3,h4,h5,h6')].find(
            (item) => slugify(item.textContent) === slug,
          )
        if (!anchor) return
        pendingAnchors.delete(rel)
        scrollToHeading(article, anchor)
      }
      apply(data?.rel, articleRef.current)
      apply(secondaryData?.rel, secondaryArticleRef.current)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [body, secondaryBody, data?.rel, secondaryData?.rel])

  // La paleta consulta esta función al crear un marcador: lee el contenedor
  // visible y el último encabezado que quedó por encima del pliegue.
  useEffect(() => {
    if (!data) return undefined
    return registerReadingPosition(() => {
      const useRight = hasSplit && activePane === 'right' && secondaryData
      const container = useRight
        ? rightScrollRef.current
        : hasSplit
          ? leftScrollRef.current
          : pageRef.current
      const article = useRight ? secondaryArticleRef.current : articleRef.current
      const note = useRight ? secondaryData : data
      if (!container || !article || !note) return null
      const scroll = Math.max(0, container.scrollTop)
      const containerTop = container.getBoundingClientRect().top
      let heading = ''
      for (const node of article.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
        const top = node.getBoundingClientRect().top - containerTop + scroll
        if (top > scroll + 36) break
        heading = node.textContent?.trim() || heading
      }
      return { rel: note.rel, title: note.title, heading, scroll }
    })
  }, [activePane, data, hasSplit, secondaryData])

  // Salta a la posición guardada cuando llega un marcador. Se repite con dos
  // retardos cortos por si TikZ o PlantUML cambian la altura al hidratar; si
  // el usuario ya se desplazó, el valor aplicado deja de coincidir y se corta.
  useEffect(() => {
    if (!scrollRequest || !data || data.rel !== scrollRequest.rel || !body) return undefined
    const target = Math.max(0, scrollRequest.scroll || 0)
    let applied = null
    const apply = () => {
      const container = hasSplit ? leftScrollRef.current : pageRef.current
      if (!container) return
      if (applied != null && Math.abs(container.scrollTop - applied) > 6) return
      container.scrollTop = target
      applied = container.scrollTop
      if (hasSplit) readingPositionRef.current.split = applied
      else readingPositionRef.current.single = applied
    }
    const raf = window.requestAnimationFrame(apply)
    const timers = [window.setTimeout(apply, 350), window.setTimeout(apply, 1000)]
    return () => {
      window.cancelAnimationFrame(raf)
      timers.forEach((id) => window.clearTimeout(id))
    }
  }, [scrollRequest, data, body, hasSplit])

  // El artículo izquierdo permanece montado al cambiar de modo. Solo cambia
  // cuál contenedor desplaza la lectura, así que se transfiere la posición.
  useLayoutEffect(() => {
    const page = pageRef.current
    const content = contentRef.current
    const left = leftScrollRef.current
    if (!page || !content || !left) return
    const position = readingPositionRef.current
    if (hasSplit) {
      position.split = Math.max(0, position.single - content.offsetTop)
      left.scrollTop = position.split
    } else if (position.wasSplit) {
      page.scrollTop = position.split > 0 ? content.offsetTop + position.split : position.single
    }
    position.wasSplit = hasSplit
  }, [hasSplit])

  if (loading && !data) {
    return (
      <Page>
        <Loading label="Abriendo la nota…" />
      </Page>
    )
  }

  if (error || !data) {
    return (
      <Page>
        <Empty icon={FileText}>No se pudo abrir la nota: {error?.message || rel}</Empty>
      </Page>
    )
  }

  if (renderError) {
    return (
      <Page>
        <Empty icon={FileText}>No se pudo procesar la nota: {renderError.message}</Empty>
      </Page>
    )
  }

  const copyPath = async () => {
    try {
      await navigator.clipboard.writeText(`${data.rel}`)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1400)
    } catch {
      notify('No se pudo copiar', 'error')
    }
  }

  const handleContentClick = async (event, note = data, openNote = onOpenNote) => {
    const copyButton = event.target.closest?.('[data-copy-code]')
    if (copyButton) {
      event.preventDefault()
      event.stopPropagation()
      const host = copyButton.closest('.md-codeblock, .md-diagram, .md-block')
      const source = host?.querySelector('[data-code-source]')?.textContent
      if (source == null) {
        notify('No se encontró el contenido del bloque', 'error')
        return
      }
      try {
        await navigator.clipboard.writeText(source)
        copyButton.dataset.copyState = 'copied'
        copyButton.setAttribute('aria-label', 'Bloque copiado')
        copyButton.title = 'Copiado'
        window.setTimeout(() => {
          if (!copyButton.isConnected) return
          delete copyButton.dataset.copyState
          copyButton.setAttribute('aria-label', 'Copiar bloque de código')
          copyButton.title = 'Copiar código'
        }, 1400)
      } catch {
        notify('No se pudo copiar el bloque', 'error')
      }
      return
    }

    const link = event.target.closest?.('[data-wikilink]')
    if (!link) return
    event.preventDefault()
    const target = link.getAttribute('data-wikilink')
    const heading = link.getAttribute('data-heading')
    const key = target.toLowerCase().replace(/\.md$/, '')
    const found = assets?.notes?.[key] || assets?.notes?.[key.replace(/\s+/g, ' ')]
    // `[[#Sección]]` no lleva destino: siempre apunta a la nota abierta.
    const sameNote =
      !target ||
      found === note.rel ||
      key === note.name.toLowerCase() ||
      key === note.title.toLowerCase()
    if (sameNote && heading) {
      const host = event.currentTarget
      const slug = slugify(heading)
      const anchor =
        host.querySelector(`#s-${slug}`) ||
        [...host.querySelectorAll('h1,h2,h3,h4,h5,h6')].find(
          (item) => slugify(item.textContent) === slug,
        )
      if (!anchor) {
        notify(`No se encontró la sección «${heading}»`, 'error')
        return
      }
      scrollToHeading(host, anchor)
      return
    }
    if (found) {
      if (heading) pendingAnchors.set(found, heading)
      openNote(found)
    } else notify(`No se encontró «${target}» en el vault`, 'error')
  }

  const tags = (Array.isArray(data.fm?.tags) ? data.fm.tags : data.fm?.tags ? [data.fm.tags] : []).filter(
    (t) => typeof t === 'string'
  )

  const rightModule = secondaryData ? noteModule(secondaryData.rel, covers) : null

  return (
    <main
      ref={pageRef}
      onScroll={(event) => {
        if (!hasSplit) readingPositionRef.current.single = event.currentTarget.scrollTop
      }}
      className={`relative z-10 min-h-0 flex-1 ${
        focus ? 'focus-reading px-[7%] pb-10 pt-2' : 'px-[5.5%] pb-[112px] pt-1'
      } ${hasSplit ? 'overflow-hidden' : 'overflow-y-auto'}`}
    >
      {findOpen && (
        <div
          role="search"
          aria-label="Buscar dentro de la nota"
          className={`fixed right-[5.5%] z-40 flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#111318]/95 p-1.5 shadow-2xl shadow-black/55 backdrop-blur-xl ${
            focus ? 'top-3' : 'top-[78px]'
          }`}
        >
          <Search size={13} className="ml-1.5 shrink-0 text-accent/75" />
          <input
            ref={findInputRef}
            value={findQuery}
            onChange={(event) => setFindQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || !findCount) return
              event.preventDefault()
              activateFindMatch(findIndex + (event.shiftKey ? -1 : 1))
            }}
            placeholder="Buscar en esta nota…"
            aria-label="Texto que se buscará dentro de la nota"
            className="w-[220px] bg-transparent px-1.5 text-[12px] text-white/90 outline-none placeholder:text-white/30"
            style={{ userSelect: 'text' }}
          />
          <span className="min-w-[48px] text-center font-mono text-[9.5px] text-white/40">
            {findQuery ? (findCount ? `${findIndex + 1}/${findCount}` : '0/0') : '—'}
          </span>
          <button
            onClick={() => activateFindMatch(findIndex - 1)}
            disabled={!findCount}
            aria-label="Coincidencia anterior"
            title="Coincidencia anterior (Shift+Enter)"
            className="grid h-7 w-7 place-items-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white disabled:opacity-25"
          >
            <ChevronUp size={13} />
          </button>
          <button
            onClick={() => activateFindMatch(findIndex + 1)}
            disabled={!findCount}
            aria-label="Coincidencia siguiente"
            title="Coincidencia siguiente (Enter)"
            className="grid h-7 w-7 place-items-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white disabled:opacity-25"
          >
            <ChevronDown size={13} />
          </button>
          <button
            onClick={closeFind}
            aria-label="Cerrar búsqueda dentro de la nota"
            title="Cerrar (Esc)"
            className="grid h-7 w-7 place-items-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white"
          >
            <X size={13} />
          </button>
        </div>
      )}
      {focus && (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex justify-center pt-3">
          <button
            onClick={onExitFocus}
            className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/12 bg-[#0b0d11]/85 px-3.5 py-1.5 text-[10.5px] font-semibold text-white/70 shadow-lg shadow-black/40 backdrop-blur transition-colors hover:text-white"
          >
            <Minimize2 size={12} />
            Salir de Focus
            <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9px] text-white/55">
              Esc
            </kbd>
          </button>
        </div>
      )}
      <div className={`flex flex-col${hasSplit ? ' h-full min-h-0' : ''}`}>
        {!focus &&
          (hasSplit && secondaryData ? (
          <SplitBanner
            left={data}
            right={secondaryData}
            leftModule={module}
            rightModule={rightModule}
            active={activePane}
            onActivate={focusPane}
            onPresent={() => setPresentationOpen(true)}
            onReplace={onReplaceSecondary}
            onClose={onCloseSplit}
          />
        ) : (
          <Banner
            module={module}
            height="h-[124px]"
            eyebrow={data.dir === '.' ? 'Raíz del vault' : data.dir}
            title={data.title}
            titleSize="text-[29px]"
            subtitle={`${data.words.toLocaleString('es-MX')} palabras · ${relativeTime(data.mtimeMs)} · ${data.rel}`}
            actions={
              <div className="flex items-center gap-2">
                {data.rel === 'Tareas.md' && (
                  <button
                    onClick={() => onNavigate('tareas')}
                    className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/25 px-3 py-2 text-[11.5px] font-semibold text-white/85 backdrop-blur transition-colors hover:bg-black/40"
                  >
                    <ListChecks size={13} />
                    Tablero
                  </button>
                )}
                <button
                  onClick={() => setPresentationOpen(true)}
                  className="flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-[11.5px] font-bold text-ink shadow-lg shadow-black/25 transition-all hover:brightness-105"
                >
                  <MonitorPlay size={13} />
                  Presentar
                </button>
              </div>
            }
          >
            {theme && (
              <span className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: theme }} />
            )}
          </Banner>
        ))}

        <div
          ref={contentRef}
          className={
            hasSplit
              ? `split-note-grid mt-4 min-h-0 flex-1${focus ? ' is-focus' : ''}`
              : focus
                ? 'mt-4 min-h-0 flex-1'
                : 'mt-4 grid grid-cols-[minmax(0,1fr)_252px] items-start gap-4'
          }
        >
          <section
            className={
              hasSplit ? `split-note-pane${activePane === 'left' ? ' is-active' : ''}` : 'min-w-0'
            }
            aria-label={hasSplit ? `Nota izquierda: ${data.title}` : undefined}
            onMouseDown={hasSplit ? (event) => activatePane('left', event) : undefined}
          >
            <div
              ref={leftScrollRef}
              tabIndex={hasSplit ? -1 : undefined}
              onScroll={(event) => {
                if (hasSplit) readingPositionRef.current.split = event.currentTarget.scrollTop
              }}
              className={hasSplit ? 'split-note-scroll' : ''}
            >
              {rendering && !body ? (
                <div
                  className={`note-panel min-w-0 rounded-2xl px-8 py-7${
                    hasSplit ? ' min-h-full' : ''
                  }`}
                >
                  <Loading label="Procesando Markdown…" />
                </div>
              ) : (
                <article
                  ref={articleRef}
                  onClick={(event) => handleContentClick(event, data, onOpenNote)}
                  className={`md-body note-panel min-w-0 rounded-2xl ${
                    hasSplit ? 'min-h-full px-6 py-6' : 'px-8 py-7'
                  }${cornell ? ' cornell-note' : ''}`}
                  style={cornell && theme ? { '--cornell-accent': theme } : undefined}
                  dangerouslySetInnerHTML={{ __html: body }}
                />
              )}
            </div>
          </section>

          {hasSplit && <div className="split-note-divider" aria-hidden="true" />}

          {hasSplit && (
            <section
              className={`split-note-pane${activePane === 'right' ? ' is-active' : ''}`}
              aria-label={`Nota derecha: ${secondaryData?.title || secondaryRel}`}
              onMouseDown={(event) => activatePane('right', event)}
            >
              <div ref={rightScrollRef} tabIndex={-1} className="split-note-scroll">
                {secondaryLoading && !secondaryData ? (
                  <div className="note-panel min-h-full rounded-2xl px-6 py-7">
                    <Loading label="Abriendo la segunda nota…" />
                  </div>
                ) : secondaryError || secondaryRenderError || !secondaryData ? (
                  <div className="note-panel min-h-full rounded-2xl px-6 py-7 text-center">
                    <Empty icon={FileText}>
                      No se pudo abrir la segunda nota:{' '}
                      {secondaryError?.message || secondaryRenderError?.message || secondaryRel}
                    </Empty>
                    <button
                      onClick={onCloseSplit}
                      className="mt-4 rounded-lg border border-white/12 bg-white/[0.05] px-3 py-2 text-[11px] text-white/70 hover:bg-white/10"
                    >
                      Volver a una sola nota
                    </button>
                  </div>
                ) : secondaryRendering && !secondaryBody ? (
                  <div className="note-panel min-h-full rounded-2xl px-6 py-7">
                    <Loading label="Procesando Markdown…" />
                  </div>
                ) : (
                  <article
                    ref={secondaryArticleRef}
                    onClick={(event) => handleContentClick(event, secondaryData, onOpenSecondary)}
                    className={`md-body note-panel min-h-full min-w-0 rounded-2xl px-6 py-6${
                      secondaryCornell ? ' cornell-note' : ''
                    }`}
                    style={
                      secondaryCornell && secondaryTheme
                        ? { '--cornell-accent': secondaryTheme }
                        : undefined
                    }
                    dangerouslySetInnerHTML={{ __html: secondaryBody }}
                  />
                )}
              </div>
            </section>
          )}

          {!hasSplit && !focus && (
            <aside className="sticky top-0 flex flex-col gap-3">
              <AsideCard title="Detalles">
                <dl className="space-y-2 text-[11px]">
              <div className="flex items-start gap-2">
                <FolderOpen size={12} className="mt-[1px] shrink-0 text-white/35" />
                <div className="min-w-0">
                  <dt className="text-white/35">Carpeta</dt>
                  <dd className="break-words text-white/80">{data.dir === '.' ? 'Raíz del vault' : data.dir}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <CalendarDays size={12} className="mt-[1px] shrink-0 text-white/35" />
                <div>
                  <dt className="text-white/35">Modificada</dt>
                  <dd className="text-white/80">{longDate(new Date(data.mtimeMs))}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <FileText size={12} className="mt-[1px] shrink-0 text-white/35" />
                <div>
                  <dt className="text-white/35">Tamaño</dt>
                  <dd className="num text-white/80">
                    {data.words.toLocaleString('es-MX')} palabras · {(data.size / 1024).toFixed(1)} KB
                  </dd>
                </div>
              </div>
            </dl>

            <div className="mt-3 flex flex-wrap gap-1.5">
              <button
                onClick={copyPath}
                className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1.5 text-[10.5px] text-white/65 transition-colors hover:bg-white/10 hover:text-white"
              >
                <Copy size={11} />
                {copied ? 'Copiada' : 'Copiar ruta'}
              </button>
              <button
                onClick={() => vault.reveal(data.rel)}
                className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1.5 text-[10.5px] text-white/65 transition-colors hover:bg-white/10 hover:text-white"
              >
                <MapPin size={11} />
                Archivo
              </button>
            </div>
          </AsideCard>

          {tags.length > 0 && (
            <AsideCard title="Etiquetas">
              <div className="flex flex-wrap gap-1.5">
                {tags.map((t) => (
                  <span key={t} className="flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.05] px-2 py-1 text-[10px] text-white/60">
                    <Tag size={9} />
                    {t.replace(/^#/, '')}
                  </span>
                ))}
              </div>
            </AsideCard>
          )}

          <AsideCard title={`Enlaces entrantes · ${data.backlinks.length}`}>
            {data.backlinks.length === 0 ? (
              <p className="text-[10.8px] leading-relaxed text-white/35">
                Ninguna nota la enlaza todavía. Se enlaza al crear, como pide el manual del vault.
              </p>
            ) : (
              <ul className="space-y-1">
                {data.backlinks.map((b) => (
                  <li key={b.rel}>
                    <button
                      onClick={() => onOpenNote(b.rel)}
                      className="group flex w-full items-start gap-1.5 rounded-lg px-1.5 py-1 text-left text-[11px] text-white/60 transition-colors hover:bg-white/[0.06] hover:text-white"
                    >
                      <Link2 size={10} className="mt-[2px] shrink-0 text-white/25 group-hover:text-accent/70" />
                      <span className="min-w-0 truncate">{b.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </AsideCard>

          <AsideCard title="Atajos">
            <p className="text-[10.5px] leading-relaxed text-white/35">
              <kbd className="rounded bg-white/10 px-1 py-0.5 text-white/60">Esc</kbd> vuelve a la sección.
              Los enlaces <Hash size={9} className="inline" /> saltan a otras notas del vault.
            </p>
          </AsideCard>

          {!!gitLinks.length && (
            <AsideCard title="Git">
              <div className="space-y-1.5">
                {gitLinks.map((repo) => (
                  <button
                    key={repo.id}
                    onClick={() => onOpenGit?.(repo.id)}
                    title={`Abrir ${repo.name} en Git Workspace`}
                    className="flex w-full items-center gap-2 rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-2 text-left text-[10.8px] text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <GitBranch size={12} className="shrink-0 text-emerald-200/70" />
                    <span className="min-w-0 flex-1 truncate">{repo.name}</span>
                    <span className="shrink-0 text-[9px] text-white/30">Abrir</span>
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-white/35">
                Repositorios vinculados desde Git Workspace; el Markdown no se modifica.
              </p>
            </AsideCard>
          )}

          <AsideCard title="Terminal">
            <button
              onClick={() => (termOpen ? closeTerminal() : setTermOpen(true))}
              className="flex w-full items-center gap-2 rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-2 text-left text-[10.8px] text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            >
              <SquareTerminal size={12} className="shrink-0 text-accent/75" />
              <span className="min-w-0 flex-1 truncate">
                {termOpen ? 'Cerrar terminal' : 'Abrir en esta carpeta'}
              </span>
              {combo ? (
                <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9.5px] text-white/45">
                  {formatCombo(combo)}
                </span>
              ) : null}
            </button>
            <p className="mt-2 break-words text-[10px] leading-relaxed text-white/35">
              Shell con el directorio de la nota:{' '}
              <span className="font-mono text-white/55">{data.dir === '.' ? 'raíz del vault' : data.dir}</span>
            </p>
          </AsideCard>
            </aside>
          )}
      </div>
      {presentationOpen && (
        <Presentation
          data={hasSplit && activePane === 'right' ? secondaryData : data}
          assets={assets}
          onClose={() => setPresentationOpen(false)}
        />
      )}

      {!hasSplit &&
        termOpen &&
        createPortal(
          <div
            className="fixed right-6 bottom-[96px] z-50 flex h-[min(420px,58vh)] w-[min(720px,calc(100vw-3rem))] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0b0d11]/95 shadow-2xl shadow-black/70 backdrop-blur-xl"
            role="dialog"
            aria-label="Terminal de la nota"
          >
            <header className="flex items-center gap-2 border-b border-white/[0.07] px-3 py-2">
              <SquareTerminal size={13} className="shrink-0 text-accent/80" />
              <span className="text-[11px] font-semibold text-white/80">Terminal</span>
              <span className="min-w-0 truncate font-mono text-[10px] text-white/35">
                {data.dir === '.' ? 'raíz del vault' : data.dir}
              </span>
              <button
                onClick={closeTerminal}
                title="Cerrar terminal"
                className="ml-auto rounded-lg p-1.5 text-white/40 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X size={13} />
              </button>
            </header>
            <Terminal
              session="note"
              cwd={data.dir === '.' ? '' : data.dir}
              className="min-h-0 flex-1 px-2 py-1.5"
            />
          </div>,
          document.body,
        )}
      </div>

      {hasSplit && splitHint && (
        <div className="pointer-events-none absolute bottom-[118px] left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-white/12 bg-[#0b0d11]/92 px-3 py-2 text-[10.5px] text-white/55 shadow-lg shadow-black/45 backdrop-blur">
          <span>
            <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9.5px] text-white/75">s</kbd>{' '}
            y luego{' '}
            <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9.5px] text-white/75">h</kbd>{' '}
            izquierda ·{' '}
            <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9.5px] text-white/75">l</kbd>{' '}
            derecha
          </span>
          <span className="text-white/20">|</span>
          <span>
            <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9.5px] text-white/75">Ctrl+W</kbd>{' '}
            cierra el panel activo
          </span>
        </div>
      )}
    </main>
  )
}
