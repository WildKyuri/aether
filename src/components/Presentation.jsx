import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Maximize, X } from 'lucide-react'
import { renderMarkdown } from '../lib/markdown'
import { hydrateNote } from '../lib/notePlugins'

const EMPTY_SLIDE = '<h1>Presentación</h1><p>La nota está vacía.</p>'
const FORCED_HEADING = /^(H1|H2|H3)$/
const ATOMIC_SELECTOR = [
  'table',
  'pre',
  'img',
  'svg',
  '.katex-display',
  '[data-tikz]',
  '[data-plantuml]',
  '.md-callout',
  '.cornell-grid',
].join(',')

function sourceWithoutRepeatedTitle(source, title) {
  const markdown = String(source || '').replace(/\r\n/g, '\n')
  const heading = /^\s*#\s+(.+)\n+/.exec(markdown)
  if (
    heading &&
    heading[1].trim().toLocaleLowerCase('es') ===
      String(title || '').trim().toLocaleLowerCase('es')
  ) {
    return markdown.slice(heading[0].length)
  }
  return markdown
}

function outerHtml(nodes) {
  return nodes.map((node) => node.outerHTML).join('')
}

function plainParagraphParts(node, fits) {
  if (node.tagName !== 'P' || node.children.length || node.matches(ATOMIC_SELECTOR)) return null
  const words = (node.textContent || '').trim().split(/\s+/).filter(Boolean)
  if (words.length < 2) return null
  const parts = []
  const build = (items) => {
    const copy = node.cloneNode(false)
    copy.textContent = items.join(' ')
    return copy
  }
  let start = 0
  while (start < words.length) {
    let low = start + 1
    let high = words.length
    let end = start + 1
    while (low <= high) {
      const middle = Math.floor((low + high) / 2)
      if (fits([build(words.slice(start, middle))])) {
        end = middle
        low = middle + 1
      } else {
        high = middle - 1
      }
    }
    parts.push(build(words.slice(start, end)))
    start = end
  }
  return parts.length > 1 ? parts : null
}

function listParts(node, fits) {
  if (!['UL', 'OL'].includes(node.tagName) || node.children.length < 2) return null
  const parts = []
  let chunk = []
  const build = (items) => {
    const copy = node.cloneNode(false)
    for (const item of items) copy.append(item.cloneNode(true))
    return copy
  }
  for (const item of [...node.children]) {
    const candidate = [...chunk, item]
    if (chunk.length && !fits([build(candidate)])) {
      parts.push(build(chunk))
      chunk = [item]
    } else {
      chunk = candidate
    }
  }
  if (chunk.length) parts.push(build(chunk))
  return parts.length > 1 ? parts : null
}

function paginate(root, measure, viewport) {
  if (!root || !measure || !viewport) return []
  const width = Math.max(viewport.clientWidth, 320)
  const height = Math.max(viewport.clientHeight, 240)
  measure.style.width = `${width}px`

  const fits = (nodes) => {
    measure.innerHTML = outerHtml(nodes)
    return measure.scrollHeight <= height + 1 && measure.scrollWidth <= width + 1
  }

  const pages = []
  let current = []
  const flush = () => {
    if (!current.length) return
    pages.push(outerHtml(current))
    current = []
  }

  const append = (node) => {
    if (!current.length || fits([...current, node])) {
      current.push(node)
      return
    }
    flush()
    if (fits([node])) {
      current.push(node)
      return
    }

    const pieces = listParts(node, fits) || plainParagraphParts(node, fits)
    if (!pieces) {
      // Tablas, fórmulas, imágenes, diagramas, callouts y código conservan su
      // unidad semántica. La diapositiva visible los escalará si no caben.
      current.push(node)
      flush()
      return
    }
    for (const piece of pieces) {
      if (current.length && !fits([...current, piece])) flush()
      current.push(piece)
    }
  }

  for (const original of [...root.children]) {
    const node = original.cloneNode(true)
    if (node.tagName === 'HR') {
      flush()
      continue
    }
    if (FORCED_HEADING.test(node.tagName) && current.length) flush()
    append(node)
  }
  flush()
  measure.innerHTML = ''
  return pages.length ? pages : [EMPTY_SLIDE]
}

export default function Presentation({ data, assets, onClose }) {
  const source = useMemo(
    () => sourceWithoutRepeatedTitle(data?.body, data?.title),
    [data?.body, data?.title],
  )
  const [rendered, setRendered] = useState('')
  const [slides, setSlides] = useState([])
  const [index, setIndex] = useState(0)
  const [scale, setScale] = useState(1)
  const [error, setError] = useState('')
  const noteClasses = useMemo(() => {
    const value = data?.fm?.cssclasses ?? data?.fm?.cssclass ?? []
    return (Array.isArray(value) ? value : String(value).split(/\s+/)).filter(Boolean)
  }, [data?.fm?.cssclass, data?.fm?.cssclasses])
  const presentationClasses = `md-body presentation-slide ${noteClasses.join(' ')}`
  const sourceRef = useRef(null)
  const measureRef = useRef(null)
  const viewportRef = useRef(null)
  const contentRef = useRef(null)
  const paginateFrameRef = useRef(0)
  const settleTimerRef = useRef(0)

  useEffect(() => {
    const controller = new AbortController()
    setError('')
    setSlides([])
    setIndex(0)
    renderMarkdown(source, assets, { signal: controller.signal })
      .then(setRendered)
      .catch((reason) => {
        if (reason?.name !== 'AbortError') {
          setError(reason?.message || 'No se pudo renderizar la presentación.')
        }
      })
    return () => controller.abort()
  }, [assets, source])

  const repaginate = useCallback(() => {
    window.cancelAnimationFrame(paginateFrameRef.current)
    paginateFrameRef.current = window.requestAnimationFrame(() => {
      const next = paginate(sourceRef.current, measureRef.current, viewportRef.current)
      setSlides((current) => {
        if (current.length === next.length && current.every((slide, at) => slide === next[at])) {
          return current
        }
        return next
      })
      setIndex((value) => Math.min(value, Math.max(next.length - 1, 0)))
    })
  }, [])

  useEffect(() => {
    const root = sourceRef.current
    if (!rendered || !root) return undefined
    let alive = true
    const scheduleSettledPagination = () => {
      window.clearTimeout(settleTimerRef.current)
      settleTimerRef.current = window.setTimeout(() => alive && repaginate(), 90)
    }
    const observer = new MutationObserver(scheduleSettledPagination)
    observer.observe(root, { childList: true, subtree: true, attributes: true })
    root.addEventListener('load', scheduleSettledPagination, true)
    Promise.resolve(document.fonts?.ready)
      .then(() => hydrateNote(root))
      .finally(() => alive && repaginate())
    repaginate()
    return () => {
      alive = false
      observer.disconnect()
      root.removeEventListener('load', scheduleSettledPagination, true)
      window.clearTimeout(settleTimerRef.current)
    }
  }, [rendered, repaginate])

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return undefined
    const observer = new ResizeObserver(repaginate)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [repaginate])

  const fitVisibleSlide = useCallback(() => {
    const viewport = viewportRef.current
    const content = contentRef.current
    if (!viewport || !content) return
    const availableWidth = Math.max(viewport.clientWidth, 1)
    const availableHeight = Math.max(viewport.clientHeight, 1)
    const contentWidth = Math.max(content.scrollWidth, 1)
    const contentHeight = Math.max(content.scrollHeight, 1)
    setScale(Math.min(1, availableWidth / contentWidth, availableHeight / contentHeight))
  }, [])

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return undefined
    const observer = new ResizeObserver(fitVisibleSlide)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [fitVisibleSlide])

  useEffect(() => {
    const content = contentRef.current
    if (!content || !slides[index]) return undefined
    setScale(1)
    let alive = true
    const update = () => alive && window.requestAnimationFrame(fitVisibleSlide)
    const resize = new ResizeObserver(update)
    const mutations = new MutationObserver(update)
    resize.observe(content)
    mutations.observe(content, { childList: true, subtree: true, attributes: true })
    content.addEventListener('load', update, true)
    hydrateNote(content).finally(update)
    update()
    return () => {
      alive = false
      resize.disconnect()
      mutations.disconnect()
      content.removeEventListener('load', update, true)
    }
  }, [fitVisibleSlide, index, slides])

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopImmediatePropagation()
        onClose()
      } else if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(event.key)) {
        event.preventDefault()
        event.stopImmediatePropagation()
        setIndex((value) => Math.min(value + 1, Math.max(slides.length - 1, 0)))
      } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(event.key)) {
        event.preventDefault()
        event.stopImmediatePropagation()
        setIndex((value) => Math.max(value - 1, 0))
      } else if (event.key === 'Home') setIndex(0)
      else if (event.key === 'End') setIndex(Math.max(slides.length - 1, 0))
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose, slides.length])

  useEffect(
    () => () => {
      window.cancelAnimationFrame(paginateFrameRef.current)
      window.clearTimeout(settleTimerRef.current)
    },
    [],
  )

  const fullscreen = () => {
    const root = document.querySelector('[data-presentation]')
    if (!document.fullscreenElement) root?.requestFullscreen?.()
    else document.exitFullscreen?.()
  }

  const ready = slides.length > 0

  return createPortal(
    <div data-presentation className="presentation-root fixed inset-0 z-[120] flex flex-col text-white">
      <header className="presentation-header flex h-12 shrink-0 items-center gap-3 px-5">
        <p className="min-w-0 flex-1 truncate text-[12px] font-semibold text-white/65">{data?.title}</p>
        <span className="text-[10px] tabular-nums text-white/35">
          {ready ? `${index + 1} / ${slides.length}` : 'Preparando…'}
        </span>
        <button onClick={fullscreen} aria-label="Pantalla completa" className="rounded-lg p-2 text-white/45 hover:bg-white/8 hover:text-white">
          <Maximize size={14} />
        </button>
        <button onClick={onClose} aria-label="Cerrar presentación" className="rounded-lg p-2 text-white/45 hover:bg-white/8 hover:text-white">
          <X size={15} />
        </button>
      </header>

      <main className="presentation-stage min-h-0 flex-1 overflow-hidden px-[7vw] py-[5vh]">
        <div ref={viewportRef} className="relative mx-auto h-full w-full max-w-[1180px] overflow-hidden">
          {error ? (
            <p className="grid h-full place-items-center text-red-200/80">{error}</p>
          ) : ready ? (
            <article
              ref={contentRef}
              className={`${presentationClasses} presentation-page absolute left-1/2 top-1/2 w-full`}
              style={{ transform: `translate(-50%, -50%) scale(${scale})` }}
              dangerouslySetInnerHTML={{ __html: slides[index] }}
            />
          ) : (
            <p className="grid h-full place-items-center text-[12px] text-white/35">Preparando diapositivas…</p>
          )}
        </div>
      </main>

      <footer className="presentation-footer flex h-14 shrink-0 items-center justify-center gap-4">
        <button
          onClick={() => setIndex((value) => Math.max(value - 1, 0))}
          disabled={!ready || index === 0}
          aria-label="Diapositiva anterior"
          className="rounded-xl border border-white/10 p-2 text-white/55 hover:bg-white/8 disabled:opacity-20"
        >
          <ChevronLeft size={18} />
        </button>
        <div className="flex max-w-[50vw] gap-1 overflow-hidden">
          {slides.map((_slide, at) => (
            <button
              key={at}
              onClick={() => setIndex(at)}
              aria-label={`Ir a diapositiva ${at + 1}`}
              className={`h-1.5 shrink-0 rounded-full transition-all ${at === index ? 'w-7 bg-accent' : 'w-1.5 bg-white/20'}`}
            />
          ))}
        </div>
        <button
          onClick={() => setIndex((value) => Math.min(value + 1, Math.max(slides.length - 1, 0)))}
          disabled={!ready || index === slides.length - 1}
          aria-label="Diapositiva siguiente"
          className="rounded-xl border border-white/10 p-2 text-white/55 hover:bg-white/8 disabled:opacity-20"
        >
          <ChevronRight size={18} />
        </button>
      </footer>

      <article
        ref={sourceRef}
        aria-hidden="true"
        className={`${presentationClasses} presentation-source`}
        dangerouslySetInnerHTML={{ __html: rendered }}
      />
      <div ref={measureRef} aria-hidden="true" className={`${presentationClasses} presentation-measure`} />
    </div>,
    document.body,
  )
}
