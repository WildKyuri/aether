import { useMemo, useState } from 'react'
import { ArrowUpRight, FileText, Inbox as InboxIcon, ListFilter, Search } from 'lucide-react'
import Page from '../components/Page'
import Banner from '../components/Banner'
import { Empty, Loading } from '../components/Empty'
import { useVaultData } from '../lib/vault'
import { vault } from '../lib/api'
import { relativeTime } from '../lib/date'

const DAY = 24 * 60 * 60 * 1000

const FILTERS = [
  { id: 'all', label: 'Todo' },
  { id: 'root', label: 'Raíz' },
  { id: 'limbo', label: '13 Limbo' },
  { id: 'tasks', label: 'Con tareas' },
  { id: 'nofrontmatter', label: 'Sin frontmatter' },
]

const ORDERS = [
  { id: 'recent', label: 'Recientes' },
  { id: 'old', label: 'Antiguas' },
  { id: 'name', label: 'Nombre' },
]

const matches = (note, filter) => {
  if (filter === 'root') return note.dir === '.'
  if (filter === 'limbo') return note.dir !== '.'
  if (filter === 'tasks') return note.pending > 0
  if (filter === 'nofrontmatter') return !note.hasFrontmatter
  return true
}

const ageBucket = (mtimeMs, now) => {
  const age = now - mtimeMs
  if (age < DAY) return 'Hoy'
  if (age < 7 * DAY) return 'Últimos 7 días'
  if (age < 30 * DAY) return 'Últimos 30 días'
  return 'Más antiguo'
}

const AGE_ORDER = ['Hoy', 'Últimos 7 días', 'Últimos 30 días', 'Más antiguo']

function Row({ note, onOpen }) {
  return (
    <button
      onClick={() => onOpen(note.rel)}
      className="group flex items-center gap-3.5 border-b border-white/[0.055] px-4 py-3 text-left transition-colors last:border-0 hover:bg-white/[0.045]"
    >
      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.05]">
        <FileText size={13} className="text-white/55 group-hover:text-accent/80" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <p className="truncate text-[12.5px] font-semibold text-white/90">{note.title || note.name}</p>
          <span className="num shrink-0 text-[10px] text-white/30">{relativeTime(note.mtimeMs)}</span>
          {note.pending > 0 && (
            <span className="shrink-0 rounded-md border border-accent/20 bg-accent/[0.08] px-1.5 py-0.5 text-[9.5px] text-accent/80">
              {note.pending} {note.pending === 1 ? 'tarea' : 'tareas'}
            </span>
          )}
        </div>
        <p className="mt-0.5 line-clamp-1 text-[10.8px] text-white/38">{note.excerpt || note.rel}</p>
      </div>
      <span className="hidden shrink-0 items-center gap-1 text-[10px] text-white/25 sm:flex">
        {note.dir === '.' ? 'raíz' : note.dir}
      </span>
      <ArrowUpRight size={12} className="shrink-0 text-white/15 transition-colors group-hover:text-accent/70" />
    </button>
  )
}

function Chip({ active, onClick, children, count }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] transition-colors ${
        active
          ? 'border-accent/35 bg-accent/[0.12] text-accent'
          : 'border-white/10 bg-white/[0.045] text-white/55 hover:bg-white/[0.075] hover:text-white/80'
      }`}
    >
      {children}
      {count != null && <span className="num text-[10px] opacity-60">{count}</span>}
    </button>
  )
}

export default function Inbox({ module, onOpenNote }) {
  const { data, loading, error } = useVaultData(() => vault.inbox(), [])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [order, setOrder] = useState('recent')

  const notes = data || []
  const q = query.trim().toLowerCase()

  const counts = useMemo(
    () => ({
      all: notes.length,
      root: notes.filter((n) => n.dir === '.').length,
      limbo: notes.filter((n) => n.dir !== '.').length,
      tasks: notes.filter((n) => n.pending > 0).length,
      nofrontmatter: notes.filter((n) => !n.hasFrontmatter).length,
    }),
    [notes]
  )

  const visible = useMemo(() => {
    const byFilter = notes.filter((n) => matches(n, filter))
    const byQuery = q
      ? byFilter.filter(
          (n) =>
            n.name.toLowerCase().includes(q) ||
            (n.title || '').toLowerCase().includes(q) ||
            (n.excerpt || '').toLowerCase().includes(q) ||
            n.dir.toLowerCase().includes(q)
        )
      : byFilter

    const sorted = [...byQuery]
    if (order === 'name') {
      sorted.sort((a, b) => (a.title || a.name).localeCompare(b.title || b.name, 'es'))
    } else {
      sorted.sort((a, b) => (order === 'old' ? a.mtimeMs - b.mtimeMs : b.mtimeMs - a.mtimeMs))
    }
    return sorted
  }, [notes, filter, q, order])

  // Con orden por fecha, se agrupa por antigüedad; con orden por nombre, por letra.
  const groups = useMemo(() => {
    const now = Date.now()
    if (order === 'name') {
      const map = new Map()
      for (const note of visible) {
        const letter = (note.title || note.name).charAt(0).toUpperCase()
        const key = /[A-ZÁÉÍÓÚÑ]/.test(letter) ? letter : '#'
        if (!map.has(key)) map.set(key, [])
        map.get(key).push(note)
      }
      return [...map.entries()].sort(([a], [b]) => a.localeCompare(b, 'es'))
    }

    const map = new Map()
    for (const note of visible) {
      const key = ageBucket(note.mtimeMs, now)
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(note)
    }
    const keys = order === 'old' ? [...AGE_ORDER].reverse() : AGE_ORDER
    return keys.filter((key) => map.has(key)).map((key) => [key, map.get(key)])
  }, [visible, order])

  return (
    <Page>
      <Banner
        module={module}
        eyebrow="Vault · notas sin carpeta"
        title="Bandeja"
        subtitle={
          data
            ? `${notes.length} notas fuera de carpeta · la raíz del vault y 13 Limbo · solo lectura`
            : undefined
        }
      />

      <div className="glass mt-4 flex items-start gap-3 rounded-2xl px-4 py-3">
        <InboxIcon size={15} className="mt-0.5 shrink-0 text-accent/80" />
        <p className="text-[11.5px] leading-relaxed text-white/55">
          Aquí aparecen las notas que todavía no tienen carpeta. Abrir una nota desde Aether no cambia su
          estado ni su ubicación; para moverla o borrarla se usa Obsidian o la terminal.
        </p>
      </div>

      <div className="glass mt-3 rounded-2xl px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <ListFilter size={12} className="mr-0.5 shrink-0 text-white/30" />
          {FILTERS.map((item) => (
            <Chip
              key={item.id}
              active={filter === item.id}
              count={counts[item.id]}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </Chip>
          ))}

          <div className="relative ml-auto w-[240px]">
            <Search size={12} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/35" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar la bandeja…"
              className="w-full rounded-xl border border-white/10 bg-white/[0.045] py-1.5 pl-8 pr-3 text-[11.5px] outline-none transition-colors placeholder:text-white/30 hover:bg-white/[0.065] focus:border-white/25"
              style={{ userSelect: 'text' }}
            />
          </div>
        </div>

        <div className="mt-2 flex items-center gap-2 border-t border-white/[0.055] pt-2">
          <span className="text-[9.5px] uppercase tracking-[0.14em] text-white/30">Orden</span>
          {ORDERS.map((item) => (
            <button
              key={item.id}
              onClick={() => setOrder(item.id)}
              className={`rounded-lg px-2 py-1 text-[11px] transition-colors ${
                order === item.id
                  ? 'bg-white/[0.09] text-white/85'
                  : 'text-white/45 hover:bg-white/[0.05] hover:text-white/70'
              }`}
            >
              {item.label}
            </button>
          ))}
          <span className="ml-auto text-[10px] text-white/30">
            {visible.length} {visible.length === 1 ? 'nota' : 'notas'}
          </span>
        </div>
      </div>

      {loading && !data ? (
        <Loading label="Leyendo la bandeja…" />
      ) : error ? (
        <Empty>No se pudo leer la bandeja: {error.message}</Empty>
      ) : visible.length === 0 ? (
        <Empty icon={InboxIcon}>
          {q || filter !== 'all' ? 'Nada coincide con el filtro.' : 'La bandeja está vacía.'}
        </Empty>
      ) : (
        groups.map(([label, list]) => (
          <section key={label} className="glass mt-3 overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-2.5">
              <h2 className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-white/35">{label}</h2>
              <span className="num text-[10px] text-white/30">{list.length}</span>
            </div>
            {list.map((n) => (
              <Row key={n.rel} note={n} onOpen={onOpenNote} />
            ))}
          </section>
        ))
      )}
    </Page>
  )
}
