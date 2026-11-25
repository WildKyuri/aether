import { useMemo } from 'react'
import { Clock3, GitMerge, LoaderCircle, Tag } from 'lucide-react'
import { buildCommitGraph } from '../lib/gitGraph'

const dateText = (value) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function GraphCell({ row }) {
  const width = Math.max(44, row.laneCount * 18 + 18)
  const x = (lane) => 12 + lane * 18
  return (
    <svg
      width={width}
      height="54"
      viewBox={`0 0 ${width} 54`}
      className="shrink-0 overflow-visible"
      aria-label={`Commit en carril ${row.lane + 1}`}
    >
      {row.hasIncoming && (
        <path
          d={`M ${x(row.lane)} 0 L ${x(row.lane)} 18`}
          fill="none"
          stroke={row.color}
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.72"
        />
      )}
      {row.segments.map((segment, index) => (
        <path
          key={`${segment.from}-${segment.to}-${index}`}
          d={
            segment.from === segment.to
              ? `M ${x(segment.from)} ${segment.kind === 'pass' ? 0 : 18} L ${x(segment.to)} 54`
              : `M ${x(segment.from)} ${segment.kind === 'pass' ? 0 : 18} C ${x(segment.from)} 30, ${x(segment.to)} 38, ${x(segment.to)} 54`
          }
          fill="none"
          stroke={segment.color}
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.72"
        />
      ))}
      <circle cx={x(row.lane)} cy="18" r="6" fill="#11151a" stroke={row.color} strokeWidth="2.5" />
      <circle cx={x(row.lane)} cy="18" r="2" fill={row.color} />
    </svg>
  )
}

export default function GitHistoryGraph({
  commits,
  busy,
  selectedHash,
  baseHash = '',
  compareHash = '',
  onSelect,
  hasMore,
  onLoadMore,
  disconnected = false,
  emptyText = 'No hay commits para mostrar.',
}) {
  const rows = useMemo(
    () =>
      buildCommitGraph(
        disconnected ? commits.map((commit) => ({ ...commit, parents: [] })) : commits,
      ),
    [commits, disconnected],
  )

  return (
    <div className="h-full overflow-y-auto">
      {rows.map((row) => (
        <button
          key={row.hash}
          type="button"
          onClick={() => onSelect(row)}
          className={`flex min-h-[54px] w-full items-stretch border-b border-white/[0.055] px-3 text-left transition-colors ${
            selectedHash === row.hash || compareHash === row.hash
              ? 'bg-accent/[0.10]'
              : baseHash === row.hash
                ? 'bg-violet-300/[0.07]'
                : 'hover:bg-white/[0.045]'
          }`}
        >
          <GraphCell row={row} />
          <span className="flex min-w-0 flex-1 items-center gap-3 py-2">
            <span className="w-[68px] shrink-0 font-mono text-[10px] text-accent/65">{row.shortHash}</span>
            <span className="min-w-0 flex-1">
              <span className="flex min-w-0 items-center gap-2">
                {row.parents?.length > 1 && <GitMerge size={11} className="shrink-0 text-violet-200/70" />}
                <strong className="truncate text-[11.5px] font-medium text-white/82">{row.subject}</strong>
              </span>
              <span className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="truncate text-[9.5px] text-white/35">{row.author}</span>
                {baseHash === row.hash && (
                  <span className="rounded-md border border-violet-300/20 bg-violet-300/[0.08] px-1.5 py-0.5 text-[8px] text-violet-100/65">
                    Base
                  </span>
                )}
                {compareHash === row.hash && (
                  <span className="rounded-md border border-accent/20 bg-accent/[0.08] px-1.5 py-0.5 text-[8px] text-accent/75">
                    Comparación
                  </span>
                )}
                {row.refsList.map((ref) => (
                  <span
                    key={`${row.hash}-${ref.label}`}
                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[8px] ${
                      ref.kind === 'tag'
                        ? 'border-amber-300/20 bg-amber-300/[0.08] text-amber-100/65'
                        : ref.kind === 'remote'
                          ? 'border-violet-300/20 bg-violet-300/[0.08] text-violet-100/65'
                          : 'border-sky-300/20 bg-sky-300/[0.08] text-sky-100/65'
                    }`}
                  >
                    {ref.kind === 'tag' && <Tag size={7} />} {ref.label}
                  </span>
                ))}
              </span>
            </span>
            <span className="hidden w-[145px] shrink-0 items-center justify-end gap-1.5 text-[9px] text-white/30 2xl:flex">
              <Clock3 size={9} /> {dateText(row.date)}
            </span>
          </span>
        </button>
      ))}
      {!busy && !rows.length && <p className="px-4 py-10 text-center text-[11px] text-white/35">{emptyText}</p>}
      {busy && (
        <div className="grid h-28 place-items-center text-white/40">
          <LoaderCircle size={20} className="animate-spin" />
        </div>
      )}
      {hasMore && !busy && (
        <button
          type="button"
          onClick={onLoadMore}
          className="m-3 w-[calc(100%-1.5rem)] rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-[10px] font-semibold text-white/55 hover:bg-white/[0.08] hover:text-white/80"
        >
          Cargar 100 commits más
        </button>
      )}
    </div>
  )
}
