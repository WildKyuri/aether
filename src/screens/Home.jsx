import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Folder } from 'lucide-react'
import WeekStrip from '../components/WeekStrip'
import Scene from '../components/Scene'
import Cover from '../components/Cover'
import { useVaultData } from '../lib/vault'
import { vault } from '../lib/api'
import { FOLDER_COVER, folderPalette, getModule, isCarouselFolder } from '../modules'
import { config } from '../config'
import { matches } from '../lib/shortcuts'

const RATIO = 2.23
const SIDE_SCALE = 0.86

export default function Home({
  overview,
  loading,
  onOpen,
  onNavigate,
  shortcuts,
  keysActive = true,
  carouselAutoplay = false,
}) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const stage = useRef(null)
  const hover = useRef(false)

  const root = useVaultData(() => vault.list('.'), [])

  const items = useMemo(() => {
    const bandeja = getModule('bandeja')
    const list = [
      {
        id: 'bandeja',
        label: bandeja.label,
        title: bandeja.title,
        cover: bandeja.cover,
        coverPos: bandeja.coverPos,
        palette: bandeja.palette,
        icon: bandeja.icon,
        open: 'bandeja',
        hint: `${overview?.inbox ?? 0} sin clasificar`,
      },
    ]
    for (const folder of root.data?.folders || []) {
      if (!isCarouselFolder(folder.name)) continue
      list.push({
        id: folder.rel,
        label: folder.name,
        title: folder.name,
        cover: FOLDER_COVER[folder.name] || folder.name,
        coverPos: '50% 50%',
        palette: folderPalette(folder.name),
        icon: Folder,
        open: `carpeta/${folder.rel}`,
        hint: `${folder.count} ${folder.count === 1 ? 'nota' : 'notas'}`,
      })
    }
    return list
  }, [root.data, overview?.inbox])

  const total = items.length

  const go = useCallback((d) => setIndex((i) => (i + d + Math.max(total, 1)) % Math.max(total, 1)), [total])

  useEffect(() => {
    setIndex((i) => (total ? i % total : 0))
  }, [total])

  useEffect(() => {
    const el = stage.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect
      setBox({ w: r.width, h: r.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (!carouselAutoplay || !config.carouselSeconds || paused || total < 2) return
    const id = window.setInterval(() => {
      if (!hover.current && document.visibilityState === 'visible') setIndex((i) => (i + 1) % total)
    }, config.carouselSeconds * 1000)
    return () => window.clearInterval(id)
  }, [carouselAutoplay, paused, total])

  useEffect(() => {
    if (!keysActive) return
    const onKey = (e) => {
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return
      if (matches(e, shortcuts.nextCard)) {
        e.preventDefault()
        go(1)
      } else if (matches(e, shortcuts.prevCard)) {
        e.preventDefault()
        go(-1)
      } else if (matches(e, shortcuts.openCard) && items[index]) {
        e.preventDefault()
        onOpen(items[index].open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, index, items, onOpen, keysActive, shortcuts])

  const covers = overview?.covers || {}
  const tasks = overview?.tasks?.all || []
  const cardW = box.w ? Math.min(box.w * 0.75, Math.max(box.h - 26, 240) * RATIO) : 0
  const cardH = cardW / RATIO
  // Los laterales quedan detrás de la tarjeta activa y asoman una franja en cada borde.
  const step = cardW * 0.218

  return (
    <div className="relative z-10 flex min-h-0 flex-1 flex-col">
      <div className="px-[5.5%]">
        <WeekStrip tasks={tasks} inboxCount={overview?.inbox || 0} onNavigate={onNavigate} />
      </div>

      <div className="relative min-h-0 flex-1 pb-[120px] pt-3">
        <div
          ref={stage}
          className="relative flex h-full w-full flex-col items-center justify-center gap-3"
          onMouseEnter={() => {
            hover.current = true
            setPaused(true)
          }}
          onMouseLeave={() => {
            hover.current = false
            setPaused(false)
          }}
        >
          <div className="relative" style={{ width: cardW || '75%', height: cardH || undefined, aspectRatio: cardH ? undefined : RATIO }}>
            {items.map((m, i) => {
              const off = ((i - index + total + total / 2) % total) - total / 2
              const abs = Math.abs(off)
              if (abs > 1) return null
              const active = off === 0
              const cover = covers[m.cover]
              const hint = m.hint
              const shift = off * (cardW ? step : box.w * 0.75 + 14)

              return (
                <article
                  key={m.id}
                  onClick={() => (active ? onOpen(m.open) : setIndex(i))}
                  aria-hidden={!active}
                  className="group absolute inset-y-0 w-full overflow-hidden rounded-[clamp(18px,1.9vw,38px)] border border-white/12 shadow-2xl shadow-black/60"
                  style={{
                    transform: `translateX(calc(-50% + ${shift}px)) scale(${active ? 1 : SIDE_SCALE})`,
                    left: '50%',
                    opacity: abs > 1 ? 0 : 1,
                    transition: 'transform .65s cubic-bezier(.22,1,.36,1), opacity .65s',
                    pointerEvents: abs > 1 ? 'none' : 'auto',
                    zIndex: active ? 30 : 10,
                    cursor: active ? 'default' : 'pointer',
                  }}
                >
                  <div
                    className="absolute inset-0"
                    style={{
                      filter: active ? 'none' : 'blur(7px) brightness(.7)',
                      transform: active ? 'scale(1)' : 'scale(1.06)',
                      transition: 'filter .65s, transform .65s',
                    }}
                  >
                    {cover ? (
                      <Cover rel={cover} position={m.coverPos} animate={active} active={active} />
                    ) : (
                      <Scene module={m} />
                    )}
                  </div>

                  <div className="absolute inset-0 bg-linear-to-t from-black/60 via-black/8 to-transparent" />

                  {active && hint && (
                    <span className="absolute left-5 top-5 flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/42 px-2.5 py-1 text-[11px] font-semibold text-white/85 backdrop-blur-md">
                      <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                      {hint}
                    </span>
                  )}

                  {active && (
                    <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 px-7 pb-6">
                      <div className="min-w-0 pb-4 pl-6">
                        <h2 className="truncate font-display text-[clamp(32px,3.65vw,68px)] font-extrabold leading-none tracking-[-0.03em] [text-shadow:0_2px_24px_rgba(0,0,0,.55)]">
                          {m.title ?? m.label}
                        </h2>
                      </div>

                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          onOpen(m.open)
                        }}
                        className="mb-1 flex shrink-0 items-center gap-1.5 rounded-xl bg-accent px-4 py-3 text-[clamp(13px,0.82vw,15px)] font-bold text-ink shadow-lg shadow-black/25 transition-all hover:brightness-105 active:scale-[0.98]"
                      >
                        Entrar <ArrowRight size={15} strokeWidth={2.4} />
                      </button>
                    </div>
                  )}
                </article>
              )
            })}

            {cardW > 0 && (
              <>
                <button
                  onClick={() => go(-1)}
                  aria-label="Anterior"
                  style={{ left: -17 }}
                  className="absolute top-1/2 z-40 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/12 bg-black/45 text-white/80 shadow-lg shadow-black/30 backdrop-blur transition-colors hover:bg-black/70"
                >
                  <ChevronLeft size={17} />
                </button>
                <button
                  onClick={() => go(1)}
                  aria-label="Siguiente"
                  style={{ left: `calc(100% + 17px)` }}
                  className="absolute top-1/2 z-40 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/12 bg-black/45 text-white/80 shadow-lg shadow-black/30 backdrop-blur transition-colors hover:bg-black/70"
                >
                  <ChevronRight size={17} />
                </button>
              </>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-center gap-2">
            {items.map((m, i) => (
              <button
                key={m.id}
                onClick={() => setIndex(i)}
                aria-label={m.title ?? m.label}
                className={`h-[7px] rounded-full transition-all duration-300 ${
                  i === index ? 'w-7 bg-accent' : 'w-[7px] bg-white/25 hover:bg-white/50'
                }`}
              />
            ))}
          </div>

          {loading && !overview && (
            <div className="absolute inset-0 z-50 grid place-items-center">
              <div className="rounded-xl border border-white/10 bg-black/50 px-4 py-2 text-[12px] text-white/60 backdrop-blur">
                Leyendo el vault…
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
