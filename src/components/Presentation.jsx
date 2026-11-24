import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Maximize, X } from 'lucide-react'
import { renderMarkdown } from '../lib/markdown'
import { hydrateNote } from '../lib/notePlugins'

function slidesFromMarkdown(source, title) {
  let markdown = String(source || '')
  const heading = /^\s*#\s+(.+)\n+/.exec(markdown)
  if (heading && heading[1].trim().toLocaleLowerCase('es') === String(title || '').trim().toLocaleLowerCase('es')) {
    markdown = markdown.slice(heading[0].length)
  }
  const slides = markdown
    .replace(/\r\n/g, '\n')
    .split(/^\s*---\s*$/m)
    .map((slide) => slide.trim())
    .filter(Boolean)
  return slides.length ? slides : ['# Presentación\n\nLa nota está vacía.']
}

export default function Presentation({ data, assets, onClose }) {
  const slides = useMemo(() => slidesFromMarkdown(data?.body, data?.title), [data?.body, data?.title])
  const [index, setIndex] = useState(0)
  const [html, setHtml] = useState('')
  const [error, setError] = useState('')
  const contentRef = useRef(null)

  useEffect(() => {
    let alive = true
    setError('')
    renderMarkdown(slides[index], assets)
      .then((value) => alive && setHtml(value))
      .catch((reason) => alive && setError(reason?.message || 'No se pudo renderizar la diapositiva.'))
    return () => {
      alive = false
    }
  }, [assets, index, slides])

  useEffect(() => {
    if (html && contentRef.current) hydrateNote(contentRef.current)
  }, [html])

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopImmediatePropagation()
        onClose()
      }
      else if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(event.key)) {
        event.preventDefault()
        event.stopImmediatePropagation()
        setIndex((value) => Math.min(value + 1, slides.length - 1))
      } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(event.key)) {
        event.preventDefault()
        event.stopImmediatePropagation()
        setIndex((value) => Math.max(value - 1, 0))
      } else if (event.key === 'Home') setIndex(0)
      else if (event.key === 'End') setIndex(slides.length - 1)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose, slides.length])

  const fullscreen = () => {
    const root = document.querySelector('[data-presentation]')
    if (!document.fullscreenElement) root?.requestFullscreen?.()
    else document.exitFullscreen?.()
  }

  return createPortal(
    <div data-presentation className="fixed inset-0 z-[120] flex flex-col bg-[#090b0f] text-white">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-white/8 px-5">
        <p className="min-w-0 flex-1 truncate text-[12px] font-semibold text-white/65">{data?.title}</p>
        <span className="text-[10px] text-white/35">{index + 1} / {slides.length}</span>
        <button onClick={fullscreen} aria-label="Pantalla completa" className="rounded-lg p-2 text-white/45 hover:bg-white/8 hover:text-white">
          <Maximize size={14} />
        </button>
        <button onClick={onClose} aria-label="Cerrar presentación" className="rounded-lg p-2 text-white/45 hover:bg-white/8 hover:text-white">
          <X size={15} />
        </button>
      </header>
      <main className="grid min-h-0 flex-1 place-items-center overflow-auto px-[8vw] py-[7vh]">
        {error ? (
          <p className="text-red-200/80">{error}</p>
        ) : (
          <article
            ref={contentRef}
            className="md-body presentation-slide w-full max-w-[1180px]"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )}
      </main>
      <footer className="flex h-14 shrink-0 items-center justify-center gap-4 border-t border-white/8">
        <button
          onClick={() => setIndex((value) => Math.max(value - 1, 0))}
          disabled={index === 0}
          aria-label="Diapositiva anterior"
          className="rounded-xl border border-white/10 p-2 text-white/55 hover:bg-white/8 disabled:opacity-20"
        >
          <ChevronLeft size={18} />
        </button>
        <div className="flex max-w-[50vw] gap-1">
          {slides.map((_slide, at) => (
            <button
              key={at}
              onClick={() => setIndex(at)}
              aria-label={`Ir a diapositiva ${at + 1}`}
              className={`h-1.5 rounded-full transition-all ${at === index ? 'w-7 bg-accent' : 'w-1.5 bg-white/20'}`}
            />
          ))}
        </div>
        <button
          onClick={() => setIndex((value) => Math.min(value + 1, slides.length - 1))}
          disabled={index === slides.length - 1}
          aria-label="Diapositiva siguiente"
          className="rounded-xl border border-white/10 p-2 text-white/55 hover:bg-white/8 disabled:opacity-20"
        >
          <ChevronRight size={18} />
        </button>
      </footer>
    </div>,
    document.body,
  )
}
