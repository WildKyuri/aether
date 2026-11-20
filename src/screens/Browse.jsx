import { useMemo, useState } from 'react'
import {
  ArrowUpRight,
  ChevronRight,
  FileText,
  Folder,
  FolderOpen,
  Search,
  ArrowLeft,
  Clock,
  Tag,
  Layers,
} from 'lucide-react'
import Page from '../components/Page'
import Banner from '../components/Banner'
import { Empty, Loading } from '../components/Empty'
import { useVaultData } from '../lib/vault'
import { assetUrl, vault } from '../lib/api'
import { relativeTime } from '../lib/date'
import { formatBytes } from '../lib/format'

function FolderCard({ folder, onOpen }) {
  const seed = [...folder.name].reduce((a, c) => a + c.charCodeAt(0), 0)
  const hue = 150 + (seed % 120)
  return (
    <button
      onClick={() => onOpen(folder.rel)}
      className="group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.045] p-4 text-left transition-all hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.075]"
    >
      <div
        className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full blur-2xl transition-opacity group-hover:opacity-90"
        style={{ background: `hsl(${hue} 55% 45% / .28)`, opacity: 0.6 }}
      />
      <div className="relative flex items-start justify-between">
        <div className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.06]">
          <Folder size={16} className="text-white/70" />
        </div>
        <ChevronRight size={14} className="mt-1 text-white/25 transition-transform group-hover:translate-x-0.5 group-hover:text-white/60" />
      </div>
      <p className="relative mt-3 truncate text-[13px] font-semibold text-white/90">{folder.name}</p>
      <p className="num relative mt-1 flex items-center gap-1.5 text-[10.5px] text-white/40">
        <span>{folder.count} notas</span>
        <span className="text-white/15">·</span>
        <span>{relativeTime(folder.mtimeMs)}</span>
      </p>
    </button>
  )
}

function NoteCard({ note, onOpen, showDir = false }) {
  return (
    <button
      onClick={() => onOpen(note.rel)}
      className="group flex min-h-[112px] flex-col rounded-2xl border border-white/10 bg-white/[0.045] p-4 text-left transition-all hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.075]"
    >
      <div className="flex items-start gap-2.5">
        <FileText size={14} className="mt-[2px] shrink-0 text-white/35 group-hover:text-accent/80" />
        <h3 className="line-clamp-2 flex-1 text-[12.5px] font-semibold leading-snug text-white/90">
          {note.title || note.name}
        </h3>
        <ArrowUpRight size={12} className="mt-0.5 shrink-0 text-white/0 transition-colors group-hover:text-white/45" />
      </div>

      {note.excerpt ? (
        <p className="mt-2 line-clamp-2 text-[10.8px] leading-relaxed text-white/38">{note.excerpt}</p>
      ) : (
        <span className="flex-1" />
      )}

      {showDir && <p className="mt-1 truncate text-[9.5px] text-white/28">{note.dir}</p>}

      <div className="mt-auto flex items-center gap-2 pt-2.5 text-[10px] text-white/35">
        <span className="flex min-w-0 items-center gap-1">
          <Clock size={9} />
          <span className="truncate">{relativeTime(note.mtimeMs)}</span>
        </span>
        {note.tags?.length > 0 && (
          <span className="flex min-w-0 items-center gap-1">
            <Tag size={9} />
            <span className="truncate">{note.tags.slice(0, 2).join(', ')}</span>
          </span>
        )}
      </div>
    </button>
  )
}

function PinCard({ note, onOpen }) {
  if (!note) return null
  return (
    <button
      onClick={() => onOpen(note.rel)}
      className="group relative flex w-full items-center gap-4 overflow-hidden rounded-2xl border border-accent/25 bg-accent/[0.07] px-5 py-4 text-left transition-colors hover:bg-accent/[0.11]"
    >
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-accent/25 bg-accent/10">
        <FileText size={17} className="text-accent" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold text-white/92">{note.title || note.name}</p>
        <p className="mt-0.5 line-clamp-1 text-[10.8px] text-white/45">{note.excerpt || 'Nota destacada'}</p>
      </div>
      <span className="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-black/20 px-2.5 py-1.5 text-[10.5px] text-white/70 transition-colors group-hover:border-accent/40 group-hover:text-accent">
        Abrir
        <ChevronRight size={11} />
      </span>
    </button>
  )
}

function ImageCard({ item, onOpen }) {
  return (
    <button
      onClick={() => onOpen(item)}
      title={item.name}
      className="group overflow-hidden rounded-2xl border border-white/10 bg-white/[0.045] text-left transition-all hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.075]"
    >
      <div className="relative h-[96px] w-full overflow-hidden bg-black/30">
        <img
          src={assetUrl(item.rel)}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
        />
        <span className="absolute right-2 top-2 rounded-md border border-white/15 bg-black/55 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-white/70 backdrop-blur">
          IMG
        </span>
      </div>
      <div className="p-2.5">
        <p className="truncate text-[11.5px] font-semibold text-white/85">{item.name}</p>
        <p className="num mt-0.5 truncate text-[9.5px] text-white/35">
          {formatBytes(item.size)} · {relativeTime(item.mtimeMs)}
        </p>
      </div>
    </button>
  )
}

function PdfCard({ item, onOpen }) {
  return (
    <button
      onClick={() => onOpen(item)}
      title={item.name}
      className="group flex min-h-[96px] flex-col rounded-2xl border border-white/10 bg-white/[0.045] p-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.075]"
    >
      <div className="flex items-start justify-between">
        <div className="grid h-9 w-9 place-items-center rounded-xl border border-rose-400/20 bg-rose-500/10">
          <FileText size={16} className="text-rose-300/90" />
        </div>
        <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-white/40">
          PDF
        </span>
      </div>
      <div className="mt-auto pt-2">
        <p className="line-clamp-2 text-[11.5px] font-semibold leading-snug text-white/85">
          {item.name}
        </p>
        <p className="num mt-1 truncate text-[9.5px] text-white/35">
          {formatBytes(item.size)} · {relativeTime(item.mtimeMs)}
        </p>
      </div>
    </button>
  )
}

export default function Browse({ module, sub, onNavigate, onOpenNote, onOpenMedia }) {
  // `sub` puede venir con la ruta completa (navegación normal) o relativa a la
  // carpeta de la sección (enlaces directos como #uni/Cuatri 5).
  const rel = !sub
    ? module.folder
    : sub === module.folder || sub.startsWith(`${module.folder}/`)
      ? sub
      : `${module.folder}/${sub}`
  const [deep, setDeep] = useState(false)
  const { data, loading, error } = useVaultData(() => vault.list(rel, deep), [rel, deep])
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('recent')

  const pinsData = useVaultData(
    async () => {
      if (!module.pins?.length) return []
      return Promise.all(module.pins.map((p) => vault.note(p))).catch(() => [])
    },
    [module.id]
  )

  const pins = pinsData.data || []
  const q = query.trim().toLowerCase()

  const folders = useMemo(() => {
    const list = data?.folders || []
    return q ? list.filter((f) => f.name.toLowerCase().includes(q)) : list
  }, [data, q])

  const notes = useMemo(() => {
    const source = deep ? data?.deepNotes || [] : data?.notes || []
    let list = [...source]
    if (q) {
      list = list.filter(
        (n) =>
          n.name.toLowerCase().includes(q) ||
          (n.excerpt || '').toLowerCase().includes(q) ||
          (n.dir || '').toLowerCase().includes(q)
      )
    }
    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'es'))
    else list.sort((a, b) => b.mtimeMs - a.mtimeMs)
    return list
  }, [data, q, sort, deep])

  // Imágenes y PDF de la carpeta, siempre en orden alfabético para que el
  // visor recorra la misma lista que se ve aquí.
  const media = useMemo(() => {
    const source = data?.media || []
    const list = q ? source.filter((m) => m.name.toLowerCase().includes(q)) : source
    return [...list].sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }))
  }, [data, q])

  const crumbs = data?.crumbs || []
  const trail = crumbs.filter((c, i) => !(i === 0 && c.rel === module.folder))
  const title = crumbs.length ? crumbs[crumbs.length - 1].name : module.title ?? module.label
  const parents = crumbs.slice(0, -1).map((c) => c.name)
  const extra = module.generic && parents[0] === module.folder ? parents.slice(1) : parents
  const eyebrow = [module.label, ...extra].filter(Boolean).slice(-3).join(' · ')
  const go = (path) =>
    onNavigate(
      module.generic
        ? `carpeta/${path || module.folder}`
        : path
          ? `${module.id}/${path}`
          : module.id
    )

  return (
    <Page>
      <Banner
        module={module}
        eyebrow={eyebrow}
        title={title}
        subtitle={
          data
            ? `${data.total} notas en esta rama · ${data.folders.length} carpetas · ${data.notes.length} notas aquí${
                data.media?.length ? ` · ${data.media.length} archivos` : ''
              }`
            : undefined
        }
        actions={
          <div className="flex items-center gap-2">
            {data?.parent != null && data.parent !== '.' && (
              <button
                onClick={() => go(data.parent)}
                className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/25 px-3 py-2 text-[11.5px] font-semibold text-white/80 backdrop-blur transition-colors hover:bg-black/40"
              >
                <ArrowLeft size={13} />
                Atrás
              </button>
            )}
          </div>
        }
      />

      {/* Ruta y herramientas */}
      <div className="mt-4 flex items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto rounded-xl border border-white/10 bg-white/[0.045] px-2 py-1.5">
          <button
            onClick={() => go('')}
            className="flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-[11.5px] font-semibold text-white/70 transition-colors hover:bg-white/8 hover:text-white"
          >
            <FolderOpen size={13} className="text-accent/80" />
            {module.title ?? module.label}
          </button>
          {trail.map((c, i) => (
            <span key={c.rel} className="flex min-w-0 shrink-0 items-center gap-1">
              <ChevronRight size={11} className="text-white/20" />
              <button
                onClick={() => go(c.rel)}
                className={`max-w-[220px] truncate rounded-lg px-2 py-1 text-[11.5px] transition-colors hover:bg-white/8 hover:text-white ${
                  i === trail.length - 1 ? 'font-semibold text-white/85' : 'text-white/55'
                }`}
              >
                {c.name}
              </button>
            </span>
          ))}
        </div>

        <div className="relative w-[230px] shrink-0">
          <Search size={12} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/35" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar esta carpeta…"
            className="w-full rounded-xl border border-white/10 bg-white/[0.045] py-2 pl-8 pr-3 text-[11.5px] outline-none transition-colors placeholder:text-white/30 hover:bg-white/[0.065] focus:border-white/25"
            style={{ userSelect: 'text' }}
          />
        </div>

        <button
          onClick={() => setDeep((v) => !v)}
          aria-pressed={deep}
          title={deep ? 'Ver solo las notas de esta carpeta' : 'Ver las notas de toda la rama'}
          className={`flex h-[34px] shrink-0 items-center gap-1.5 rounded-xl border px-2.5 text-[10.5px] font-semibold transition-colors ${
            deep
              ? 'border-accent/45 bg-accent/15 text-accent'
              : 'border-white/10 bg-white/[0.045] text-white/45 hover:bg-white/[0.075] hover:text-white/80'
          }`}
        >
          <Layers size={13} />
          Rama
        </button>

        <div className="flex shrink-0 overflow-hidden rounded-xl border border-white/10 bg-white/[0.045] p-0.5">
          {[
            { v: 'recent', l: 'Recientes' },
            { v: 'name', l: 'Nombre' },
          ].map((o) => (
            <button
              key={o.v}
              onClick={() => setSort(o.v)}
              className={`rounded-lg px-2.5 py-1.5 text-[10.5px] font-semibold transition-colors ${
                sort === o.v ? 'bg-white/12 text-white' : 'text-white/45 hover:text-white/75'
              }`}
            >
              {o.l}
            </button>
          ))}
        </div>
      </div>

      {pins.length > 0 && (
        <div className="mt-3 grid gap-2.5">
          {pins.map((p) => (
            <PinCard key={p.rel} note={p} onOpen={onOpenNote} />
          ))}
        </div>
      )}

      {loading && !data ? (
        <Loading />
      ) : error ? (
        <Empty>No se pudo leer la carpeta: {error.message}</Empty>
      ) : (
        <>
          {folders.length > 0 && (
            <>
              <div className="mb-2 mt-5 flex items-center justify-between">
                <h2 className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-white/35">Carpetas</h2>
                <span className="num text-[10px] text-white/30">{folders.length}</span>
              </div>
              <div className="grid grid-cols-4 gap-2.5">
                {folders.map((f) => (
                  <FolderCard key={f.rel} folder={f} onOpen={go} />
                ))}
              </div>
            </>
          )}

          {media.length > 0 && (
            <>
              <div className="mb-2 mt-5 flex items-center justify-between">
                <h2 className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-white/35">
                  Imágenes y PDF
                </h2>
                <span className="num text-[10px] text-white/30">{media.length}</span>
              </div>
              <div className="grid grid-cols-4 gap-2.5">
                {media.map((m) =>
                  m.kind === 'pdf' ? (
                    <PdfCard key={m.rel} item={m} onOpen={onOpenMedia} />
                  ) : (
                    <ImageCard key={m.rel} item={m} onOpen={onOpenMedia} />
                  )
                )}
              </div>
            </>
          )}

          <div className="mb-2 mt-5 flex items-center justify-between">
            <h2 className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-white/35">
              {deep ? 'Notas de la rama' : 'Notas'}
            </h2>
            <span className="num text-[10px] text-white/30">{notes.length}</span>
          </div>

          {deep && data?.deepLimited && !q && (
            <p className="mb-2 text-[10.5px] text-white/35">
              Mostrando las 80 más recientes de {data.deepTotal} notas. Entra en una carpeta para ver el resto.
            </p>
          )}

          {notes.length === 0 && folders.length === 0 && media.length === 0 ? (
            <Empty icon={Folder}>
              {q ? 'Nada coincide con el filtro.' : 'Esta carpeta está vacía.'}
            </Empty>
          ) : notes.length === 0 ? (
            media.length > 0 ? (
              <p className="text-[10.5px] text-white/35">
                {q ? 'Ninguna nota coincide con el filtro.' : 'Sin notas sueltas en esta carpeta.'}
              </p>
            ) : (
              <Empty icon={FileText}>
                {q
                  ? 'Ninguna nota coincide.'
                  : deep
                    ? 'No hay notas en esta rama.'
                    : data?.total
                      ? `No hay notas sueltas aquí. Activa «Rama» para ver las ${data.total} notas de las subcarpetas.`
                      : 'No hay notas sueltas aquí; entra en una carpeta.'}
              </Empty>
            )
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {notes.map((n) => (
                <NoteCard key={n.rel} note={n} onOpen={onOpenNote} showDir={deep} />
              ))}
            </div>
          )}
        </>
      )}
    </Page>
  )
}
