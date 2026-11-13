import { Fragment, useMemo, useState } from 'react'
import { ArrowRight, Play } from 'lucide-react'
import Page from '../components/Page'
import Banner from '../components/Banner'
import Chip from '../components/Chip'
import { searches, videos } from '../data/sample'

const nf = new Intl.NumberFormat('es-ES')
const fmtMult = (n) => nf.format(n) + '×'

const TABS = [
  { id: 'investigacion', label: 'Investigación' },
  { id: 'ideas', label: 'Ideas', count: 0 },
  { id: 'videos', label: 'Vídeos', count: 2 },
  { id: 'metricas', label: 'Métricas' },
]

const SOURCES = [
  { id: 'competencia', label: 'Lo que peta en la competencia', count: 22 },
  { id: 'busquedas', label: 'Búsquedas' },
  { id: 'audiencia', label: 'Tu audiencia', count: 1 },
  { id: 'canales', label: 'Canales nuevos' },
]

const STATS = [
  { label: 'Captado', value: 261, sub: '0 hoy' },
  { label: 'Revisado', value: 261, sub: 'al día' },
  { label: 'Útil', value: 71, sub: '190 descartado' },
  { label: 'Ideas activas', value: 0, sub: 'ver ideas' },
  { label: 'En vídeo', value: 2, sub: 'en marcha', hot: true },
]

const RANGES = ['7 días', '30 días', 'Todo']

function Empty({ children }) {
  return (
    <div className="glass mt-4 grid place-items-center rounded-2xl p-12 text-sm text-white/50">{children}</div>
  )
}

function VideoCard({ v, module }) {
  const [, a, b] = module.palette
  return (
    <article className="glass overflow-hidden rounded-2xl">
      <div
        className="relative aspect-video"
        style={{ background: `linear-gradient(135deg, ${a}66, ${b}33), rgba(255,255,255,.04)` }}
      >
        <span className="absolute left-2.5 top-2.5 rounded-md bg-accent px-1.5 py-0.5 text-[11px] font-bold text-ink">
          {fmtMult(v.mult)}
        </span>
        <Play size={26} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white/20" />
      </div>
      <div className="p-3.5">
        <h3 className="line-clamp-2 min-h-[2.6em] text-[13px] font-semibold leading-snug">{v.title}</h3>
        <div className="mt-2 flex items-center justify-between text-[12px] text-white/60">
          <span className="truncate">{v.channel}</span>
          <span className="num shrink-0 pl-2">{v.score}</span>
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[12px]">
          <span className="num font-semibold">{nf.format(v.views)} vistas</span>
          {v.status && (
            <span
              className={`rounded-md border px-2 py-0.5 text-[10px] ${
                v.status === 'util'
                  ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
                  : 'border-white/15 bg-white/5 text-white/55'
              }`}
            >
              {v.status === 'util' ? 'Útil' : 'Descartado'}
            </span>
          )}
        </div>
      </div>
    </article>
  )
}

function SearchList({ title, items }) {
  return (
    <div>
      <h4 className="mb-2 text-[13px] font-semibold text-white/80">{title}</h4>
      <ol className="space-y-2.5">
        {items.map((r, i) => (
          <li key={r.title} className="flex gap-2 text-[13px] leading-snug">
            <span className="num w-4 shrink-0 text-white/45">{i + 1}.</span>
            <span>
              <span className="block">{r.title}</span>
              <span className="num mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-white/55">
                {r.channel} · {nf.format(r.views)} vistas · {r.score}
                {r.useful && (
                  <span className="rounded-md border border-emerald-400/30 bg-emerald-400/10 px-1.5 text-[10px] text-emerald-300">
                    útil
                  </span>
                )}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

export default function Content({ module }) {
  const [tab, setTab] = useState('investigacion')
  const [source, setSource] = useState('competencia')
  const [range, setRange] = useState('7 días')
  const [onlyUseful, setOnlyUseful] = useState(false)

  const shown = useMemo(() => (onlyUseful ? videos.filter((v) => v.status === 'util') : videos), [onlyUseful])

  return (
    <Page>
      <Banner module={module} eyebrow="Creación de contenido" title="YouTube" />

      <div className="mt-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Chip key={t.id} size="sm" active={tab === t.id} count={t.count} onClick={() => setTab(t.id)}>
            {t.label}
          </Chip>
        ))}
      </div>

      {tab !== 'investigacion' ? (
        <Empty>Esta pestaña todavía no tiene contenido.</Empty>
      ) : (
        <>
          <div className="mt-4 flex items-stretch gap-2">
            {STATS.map((s, i) => (
              <Fragment key={s.label}>
                <div
                  className={`flex-1 rounded-2xl p-4 ${
                    s.hot ? 'border border-accent/40 bg-accent/10' : 'glass'
                  }`}
                >
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/50">{s.label}</p>
                  <p className="num mt-1 font-display text-[28px] font-bold leading-none">{s.value}</p>
                  <p className="mt-1.5 text-[11px] text-white/50">{s.sub}</p>
                </div>
                {i < STATS.length - 1 && <ArrowRight size={14} className="shrink-0 self-center text-white/35" />}
              </Fragment>
            ))}
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-2">
            {SOURCES.map((s) => (
              <Chip key={s.id} active={source === s.id} count={s.count} onClick={() => setSource(s.id)}>
                {s.label}
              </Chip>
            ))}
            <span className="w-2" />
            {RANGES.map((r) => (
              <Chip key={r} size="sm" active={range === r} onClick={() => setRange(r)}>
                {r}
              </Chip>
            ))}
          </div>

          {source === 'competencia' && (
            <>
              <div className="mt-3 flex gap-2">
                <Chip size="sm" active={!onlyUseful} onClick={() => setOnlyUseful(false)}>
                  Todas
                </Chip>
                <Chip size="sm" active={onlyUseful} onClick={() => setOnlyUseful(true)}>
                  Solo las útiles
                </Chip>
              </div>
              <div className="mt-4 grid grid-cols-4 gap-3">
                {shown.map((v) => (
                  <VideoCard key={v.id} v={v} module={module} />
                ))}
              </div>
            </>
          )}

          {source === 'busquedas' && (
            <div className="glass mt-4 rounded-2xl p-6">
              <h3 className="font-display text-[20px] font-bold">{searches.term}</h3>
              <div className="mt-4 grid grid-cols-2 gap-10">
                <SearchList title="Inglés" items={searches.en} />
                <SearchList title="Español" items={searches.es} />
              </div>
            </div>
          )}

          {(source === 'audiencia' || source === 'canales') && <Empty>Sin datos de ejemplo para esta vista.</Empty>}
        </>
      )}
    </Page>
  )
}
