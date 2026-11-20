import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileImage,
  FolderOpen,
  Maximize2,
  Minus,
  Plus,
} from 'lucide-react'
import { assetUrl, vault } from '../lib/api'
import { useVaultData } from '../lib/vault'
import { shortDate } from '../lib/date'
import { formatBytes } from '../lib/format'

/*
 * Visor de imágenes de la carpeta. La imagen activa se mueve con las flechas
 * (o las miniaturas); la rueda y los botones hacen zoom y, con zoom, el arrastre
 * desplaza el lienzo. El 100 % equivale a «ajustar a la ventana».
 */
const MIN_SCALE = 1
const MAX_SCALE = 8
const STEP = 1.35

const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const nameOf = (rel = '') => rel.split('/').pop() || rel
const dirOf = (rel = '') => (rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '.')

const iconBtn =
  'grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.05] text-white/65 transition-colors hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-30'

export default function ImageViewer({ rel, onNavigate, keysActive = true }) {
  const dir = dirOf(rel)
  const { data } = useVaultData(() => vault.list(dir), [dir])
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 })
  // Se guarda la ruta cargada, no un booleano: al cambiar de imagen el estado
  // anterior no oculta la nueva si su `load` llega antes del efecto de turno.
  const [loadedRel, setLoadedRel] = useState(null)
  const [failedRel, setFailedRel] = useState(null)
  const stageRef = useRef(null)
  const drag = useRef(null)

  const loaded = loadedRel === rel
  const failed = failedRel === rel

  // Galería: imágenes de la misma carpeta, en orden alfabético.
  const images = useMemo(() => {
    const list = (data?.media || []).filter((m) => m.kind === 'image')
    return [...list].sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }))
  }, [data])

  const index = images.findIndex((m) => m.rel === rel)
  const current = index >= 0 ? images[index] : null
  const name = current?.name || nameOf(rel)
  const meta = [
    index >= 0 && images.length > 1 ? `${index + 1} / ${images.length}` : '',
    formatBytes(current?.size),
    current?.mtimeMs ? shortDate(new Date(current.mtimeMs)) : '',
  ]
    .filter(Boolean)
    .join(' · ')

  const hasPrev = index > 0
  const hasNext = index >= 0 && index < images.length - 1
  const zoomed = view.scale > 1

  const reset = useCallback(() => setView({ scale: 1, x: 0, y: 0 }), [])

  useEffect(() => {
    reset()
  }, [rel, reset])

  // El zoom conserva el punto bajo el cursor.
  const zoomAt = useCallback((factor, clientX, clientY) => {
    const stage = stageRef.current
    if (!stage) return
    const rect = stage.getBoundingClientRect()
    const cx = clientX - (rect.left + rect.width / 2)
    const cy = clientY - (rect.top + rect.height / 2)
    setView((v) => {
      const scale = clamp(v.scale * factor, MIN_SCALE, MAX_SCALE)
      if (scale === v.scale) return v
      if (scale === MIN_SCALE) return { scale: MIN_SCALE, x: 0, y: 0 }
      const k = scale / v.scale
      return { scale, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k }
    })
  }, [])

  const zoomCenter = useCallback(
    (factor) => {
      const rect = stageRef.current?.getBoundingClientRect()
      if (!rect) return
      zoomAt(factor, rect.left + rect.width / 2, rect.top + rect.height / 2)
    },
    [zoomAt]
  )

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const onWheel = (e) => {
      e.preventDefault()
      zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomAt])

  useEffect(() => {
    if (!keysActive) return
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return
      if (e.key === 'ArrowRight') {
        if (!hasNext) return
        e.preventDefault()
        onNavigate(`imagen/${images[index + 1].rel}`)
      } else if (e.key === 'ArrowLeft') {
        if (!hasPrev) return
        e.preventDefault()
        onNavigate(`imagen/${images[index - 1].rel}`)
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault()
        zoomCenter(STEP)
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault()
        zoomCenter(1 / STEP)
      } else if (e.key === '0') {
        e.preventDefault()
        reset()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [keysActive, hasNext, hasPrev, index, images, onNavigate, zoomCenter, reset])

  const onPointerDown = (e) => {
    if (!zoomed || e.button !== 0) return
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, ox: view.x, oy: view.y }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    setView((v) => ({ ...v, x: d.ox + (e.clientX - d.x), y: d.oy + (e.clientY - d.y) }))
  }

  const endDrag = (e) => {
    if (drag.current?.id !== e.pointerId) return
    drag.current = null
  }

  const back = () => onNavigate(dir === '.' ? 'inicio' : `carpeta/${dir}`)
  const go = (next) => onNavigate(`imagen/${next}`)

  return (
    <main className="relative z-10 flex min-h-0 flex-1 flex-col px-[5.5%] pb-[112px] pt-1">
      <section className="glass flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl">
        <header className="flex items-center gap-2.5 border-b border-white/[0.07] px-4 py-2.5">
          <button onClick={back} title="Volver a la carpeta" className={iconBtn}>
            <ArrowLeft size={14} />
          </button>
          <FileImage size={14} className="shrink-0 text-accent/80" />
          <h2 className="min-w-0 truncate font-display text-[12px] font-bold tracking-wide text-white/85">
            {name}
          </h2>
          {meta && <span className="num shrink-0 truncate text-[10.5px] text-white/35">{meta}</span>}

          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <button
              onClick={() => zoomCenter(1 / STEP)}
              disabled={!zoomed}
              title="Alejar"
              className={iconBtn}
            >
              <Minus size={13} />
            </button>
            <button
              onClick={reset}
              title="Ajustar a la ventana (0)"
              className="num h-7 min-w-[52px] rounded-lg border border-white/10 bg-white/[0.05] px-2 text-[10.5px] font-semibold text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            >
              {Math.round(view.scale * 100)}%
            </button>
            <button onClick={() => zoomCenter(STEP)} title="Acercar" className={iconBtn}>
              <Plus size={13} />
            </button>
            <button
              onClick={reset}
              disabled={!zoomed}
              title="Ajustar a la ventana"
              className={iconBtn}
            >
              <Maximize2 size={12} />
            </button>
            <span className="mx-1 h-5 w-px bg-white/10" />
            <button
              onClick={() => vault.openFile?.(rel)?.catch?.(() => {})}
              title="Abrir con la aplicación del sistema"
              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1.5 text-[10.5px] text-white/65 transition-colors hover:bg-white/10 hover:text-white"
            >
              <ExternalLink size={11} />
              Abrir fuera
            </button>
            <button
              onClick={() => vault.reveal?.(rel)}
              title="Mostrar el archivo en el gestor de carpetas"
              className={iconBtn}
            >
              <FolderOpen size={13} />
            </button>
          </div>
        </header>

        <div
          ref={stageRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onDoubleClick={(e) => (zoomed ? reset() : zoomAt(2.4, e.clientX, e.clientY))}
          className={`relative min-h-0 flex-1 overflow-hidden bg-black/35 ${
            zoomed ? 'cursor-grab active:cursor-grabbing' : ''
          }`}
          style={{ touchAction: 'none' }}
        >
          <div className="absolute inset-0 flex items-center justify-center">
            <img
              src={assetUrl(rel)}
              alt={name}
              draggable={false}
              onLoad={() => setLoadedRel(rel)}
              onError={() => setFailedRel(rel)}
              className="max-h-full max-w-full select-none object-contain transition-opacity duration-200"
              style={{
                opacity: loaded && !failed ? 1 : 0,
                transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
              }}
            />
          </div>

          {!loaded && !failed && (
            <span className="pointer-events-none absolute inset-0 grid place-items-center text-[11.5px] text-white/40">
              Cargando imagen…
            </span>
          )}
          {failed && (
            <span className="pointer-events-none absolute inset-0 grid place-items-center px-8 text-center text-[12px] leading-relaxed text-white/45">
              No se pudo cargar la imagen. Prueba a abrirla fuera o revisa que siga en el vault.
            </span>
          )}

          {hasPrev && (
            <button
              onClick={() => go(images[index - 1].rel)}
              title="Imagen anterior (←)"
              className="absolute left-2.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-white/10 bg-black/45 text-white/70 backdrop-blur transition-colors hover:bg-black/70 hover:text-white"
            >
              <ChevronLeft size={17} />
            </button>
          )}
          {hasNext && (
            <button
              onClick={() => go(images[index + 1].rel)}
              title="Imagen siguiente (→)"
              className="absolute right-2.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-white/10 bg-black/45 text-white/70 backdrop-blur transition-colors hover:bg-black/70 hover:text-white"
            >
              <ChevronRight size={17} />
            </button>
          )}
        </div>

        {images.length > 1 && (
          <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-t border-white/[0.07] px-3 py-2">
            {images.map((m) => (
              <button
                key={m.rel}
                onClick={() => go(m.rel)}
                title={m.name}
                className={`relative h-12 w-[68px] shrink-0 overflow-hidden rounded-lg border transition-all ${
                  m.rel === rel
                    ? 'border-accent/70 opacity-100'
                    : 'border-white/10 opacity-50 hover:opacity-90'
                }`}
              >
                <img
                  src={assetUrl(m.rel)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
