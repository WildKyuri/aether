import { useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import Page from '../components/Page'
import Banner from '../components/Banner'
import { Empty, Loading } from '../components/Empty'
import {
  DEFAULT_MANUALS,
  EWW_MANUALS,
  MANUALS_VERSION,
  newManualId,
  renderManualKeycaps,
} from '../lib/manuals'
import { renderMarkdown } from '../lib/markdown'
import { relativeTime } from '../lib/date'

const excerpt = (body = '') =>
  String(body)
    .replace(/^---[\s\S]*?---/, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\{\{key:([^}\n]+)\}\}/g, '$1')
    .replace(/[#>*_`~]/g, ' ')
    .replace(/[[\]()!-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)

function ManualEditor({ draft, onCancel, onSave }) {
  const [title, setTitle] = useState(draft.title || '')
  const [body, setBody] = useState(draft.body || '')
  const titleRef = useRef(null)
  const bodyRef = useRef(null)

  useEffect(() => {
    titleRef.current?.focus()
    titleRef.current?.select()
  }, [])

  // Mientras el editor está abierto, Esc cierra solo la ventana y los atajos
  // globales no cambian de sección por debajo.
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopImmediatePropagation()
        onCancel()
        return
      }
      if (event.ctrlKey || event.metaKey || event.altKey) event.stopImmediatePropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onCancel])

  const save = () => {
    const value = title.trim()
    if (!value) return
    onSave({ title: value, body })
  }

  return (
    <div
      data-aether-modal="1"
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 px-6 py-8 backdrop-blur-sm"
    >
      <div className="note-panel flex max-h-[86vh] w-[min(780px,94vw)] flex-col overflow-hidden rounded-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-white/[0.07] px-5 py-3.5">
          <div>
            <p className="text-[9.5px] font-bold uppercase tracking-[0.18em] text-white/35">
              {draft.id ? 'Editar manual' : 'Nuevo manual'}
            </p>
            <h2 className="mt-0.5 font-display text-[16px] font-bold text-white/90">
              {draft.id ? 'Editar instrucciones' : 'Crear instrucciones'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            title="Cerrar (Esc)"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-white/45 transition-colors hover:bg-white/[0.08] hover:text-white/80"
          >
            <X size={14} />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-3 px-5 py-4">
          <label className="block">
            <span className="mb-1.5 block text-[9.5px] font-bold uppercase tracking-[0.16em] text-white/35">
              Título
            </span>
            <input
              ref={titleRef}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                bodyRef.current?.focus()
              }}
              maxLength={120}
              placeholder="Nombre del manual"
              className="w-full rounded-xl border border-white/10 bg-white/[0.045] px-3 py-2 text-[13px] text-white/90 outline-none transition-colors placeholder:text-white/25 focus:border-white/25"
              style={{ userSelect: 'text' }}
            />
          </label>

          <label className="flex min-h-0 flex-1 flex-col">
            <span className="mb-1.5 flex items-baseline justify-between text-[9.5px] font-bold uppercase tracking-[0.16em] text-white/35">
              Contenido
              <span className="font-normal normal-case tracking-normal text-white/25">
                Markdown · {'{{key:Ctrl}}'}
              </span>
            </span>
            <textarea
              ref={bodyRef}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder="Escribe las instrucciones…"
              spellCheck={false}
              maxLength={20000}
              className="min-h-[280px] flex-1 resize-none rounded-xl border border-white/10 bg-white/[0.045] px-3 py-2.5 font-mono text-[12px] leading-relaxed text-white/80 outline-none transition-colors placeholder:text-white/25 focus:border-white/25"
              style={{ userSelect: 'text' }}
            />
          </label>
        </div>

        <footer className="flex items-center gap-2 border-t border-white/[0.07] px-5 py-3">
          <span className="text-[10px] text-white/30">
            Se guarda en ~/.config/aether.json, no en el vault.
          </span>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px] text-white/60 transition-colors hover:bg-white/[0.08] hover:text-white/85"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={save}
              disabled={!title.trim()}
              className="flex items-center gap-1.5 rounded-xl border border-accent/35 bg-accent/[0.14] px-3 py-1.5 text-[11px] font-semibold text-accent transition-colors hover:bg-accent/[0.22] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Check size={12} />
              Guardar
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}

export default function Manuals({ module }) {
  const [manuals, setManuals] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState(null)
  const [confirmId, setConfirmId] = useState(null)
  const [html, setHtml] = useState('')
  const [renderError, setRenderError] = useState(null)

  useEffect(() => {
    let alive = true
    const settings = window.aether?.settings
    if (!settings?.get) {
      setManuals(DEFAULT_MANUALS)
      setSelectedId(DEFAULT_MANUALS[0]?.id ?? null)
      return undefined
    }
    settings
      .get()
      .then((data) => {
        if (!alive) return
        const storedVersion = Number(data?.manualsVersion) || 0
        let list = Array.isArray(data?.manuals) ? data.manuals : DEFAULT_MANUALS
        if (storedVersion < 2) {
          const known = new Set(list.map((item) => item.id))
          list = [...list, ...EWW_MANUALS.filter((item) => !known.has(item.id))]
        }
        if (storedVersion < 3) {
          list = list.map((item) =>
            item.id === 'eww-neovim'
              ? {
                  ...item,
                  body: item.body.replace(
                    '| {{key:{}} | Símbolo anterior |',
                    '| {{key:}}} | Símbolo anterior |',
                  ),
                }
              : item,
          )
        }
        if (storedVersion < MANUALS_VERSION) {
          settings.setManuals?.(list)?.catch?.(() => {})
        }
        setManuals(list)
        setSelectedId((current) => current ?? list[0]?.id ?? null)
      })
      .catch(() => {
        if (!alive) return
        setManuals(DEFAULT_MANUALS)
        setSelectedId(DEFAULT_MANUALS[0]?.id ?? null)
      })
    return () => {
      alive = false
    }
  }, [])

  // Esc cancela la confirmación de borrado sin salir de la sección.
  useEffect(() => {
    if (!confirmId) return undefined
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopImmediatePropagation()
      setConfirmId(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [confirmId])

  const visible = useMemo(() => {
    const list = manuals || []
    const q = query.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (item) =>
        item.title.toLowerCase().includes(q) || item.body.toLowerCase().includes(q),
    )
  }, [manuals, query])

  const selected = useMemo(() => {
    if (!manuals) return null
    return manuals.find((item) => item.id === selectedId) ?? visible[0] ?? null
  }, [manuals, selectedId, visible])

  useEffect(() => {
    if (!selected) {
      setHtml('')
      setRenderError(null)
      return undefined
    }
    const controller = new AbortController()
    setHtml('')
    setRenderError(null)
    renderMarkdown(renderManualKeycaps(selected.body), null, { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) setHtml(value)
      })
      .catch((error) => {
        if (error?.name !== 'AbortError' && !controller.signal.aborted) setRenderError(error)
      })
    return () => controller.abort()
  }, [selected?.id, selected?.body])

  const persist = (next) => {
    setManuals(next)
    window.aether?.settings?.setManuals?.(next)?.catch?.(() => {})
  }

  const saveDraft = ({ title, body }) => {
    if (!manuals) return
    const now = Date.now()
    if (draft?.id) {
      persist(
        manuals.map((item) =>
          item.id === draft.id ? { ...item, title, body, updatedAt: now } : item,
        ),
      )
    } else {
      const entry = { id: newManualId(), title, body, createdAt: now, updatedAt: now }
      persist([entry, ...manuals])
      setSelectedId(entry.id)
    }
    setDraft(null)
  }

  const remove = (id) => {
    if (!manuals) return
    const next = manuals.filter((item) => item.id !== id)
    persist(next)
    setConfirmId(null)
    if (selectedId === id) setSelectedId(next[0]?.id ?? null)
  }

  return (
    <Page>
      <Banner
        module={module}
        eyebrow="Instructivos · fuera del vault"
        title="Manuales"
        subtitle={
          manuals
            ? `${manuals.length} ${manuals.length === 1 ? 'manual' : 'manuales'} · se guardan en ~/.config/aether.json`
            : undefined
        }
        actions={
          <button
            type="button"
            onClick={() => setDraft({ id: null, title: '', body: '' })}
            className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.08] px-3 py-1.5 text-[11px] font-semibold text-white/80 transition-colors hover:bg-white/[0.14] hover:text-white"
          >
            <Plus size={12} />
            Nuevo manual
          </button>
        }
      />

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[290px_minmax(0,1fr)]">
        <aside className="glass overflow-hidden rounded-2xl">
          <div className="border-b border-white/[0.07] p-2.5">
            <div className="relative">
              <Search
                size={12}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/35"
              />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Filtrar manuales…"
                className="w-full rounded-xl border border-white/10 bg-white/[0.045] py-1.5 pl-8 pr-3 text-[11.5px] outline-none transition-colors placeholder:text-white/30 hover:bg-white/[0.065] focus:border-white/25"
                style={{ userSelect: 'text' }}
              />
            </div>
          </div>

          <div className="max-h-[46vh] overflow-y-auto p-2 lg:max-h-[calc(100vh-370px)]">
            {manuals === null ? (
              <Loading label="Leyendo manuales…" />
            ) : visible.length === 0 ? (
              <p className="px-3 py-6 text-center text-[11px] text-white/35">
                {query ? 'Nada coincide con el filtro.' : 'Todavía no hay manuales.'}
              </p>
            ) : (
              visible.map((item) => {
                const active = selected?.id === item.id
                return (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => {
                      setSelectedId(item.id)
                      setConfirmId(null)
                    }}
                    className={`mb-1 flex w-full items-start gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors last:mb-0 ${
                      active
                        ? 'border-accent/30 bg-accent/[0.1]'
                        : 'border-transparent hover:bg-white/[0.05]'
                    }`}
                  >
                    <BookOpen
                      size={13}
                      className={`mt-0.5 shrink-0 ${active ? 'text-accent' : 'text-white/30'}`}
                    />
                    <span className="min-w-0">
                      <span
                        className={`block truncate text-[12px] font-semibold ${
                          active ? 'text-white/95' : 'text-white/75'
                        }`}
                      >
                        {item.title}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-[10.5px] leading-snug text-white/35">
                        {excerpt(item.body) || 'Sin contenido'}
                      </span>
                    </span>
                  </button>
                )
              })
            )}
          </div>

          <footer className="flex items-center justify-between border-t border-white/[0.07] px-3 py-2">
            <span className="text-[9.5px] uppercase tracking-[0.14em] text-white/30">
              {visible.length} de {manuals?.length ?? 0}
            </span>
            <span className="text-[9.5px] text-white/25">aether.json</span>
          </footer>
        </aside>

        <article className="note-panel flex min-h-[420px] min-w-0 flex-col overflow-hidden rounded-2xl">
          {selected ? (
            <>
              <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.07] px-6 py-4">
                <div className="min-w-0">
                  <p className="text-[9.5px] font-bold uppercase tracking-[0.18em] text-white/35">
                    Manual
                  </p>
                  <h2 className="mt-0.5 truncate font-display text-[20px] font-extrabold tracking-[-0.01em] text-white/92">
                    {selected.title}
                  </h2>
                  <p className="mt-1 text-[10.5px] text-white/32">
                    {selected.updatedAt
                      ? `Editado ${relativeTime(selected.updatedAt)}`
                      : 'Sin fecha de edición'}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        id: selected.id,
                        title: selected.title,
                        body: selected.body,
                      })
                    }
                    className="flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] px-2.5 py-1.5 text-[11px] text-white/65 transition-colors hover:bg-white/[0.1] hover:text-white/90"
                  >
                    <Pencil size={11} />
                    Editar
                  </button>

                  {confirmId === selected.id ? (
                    <span className="flex items-center gap-1 rounded-xl border border-red-400/30 bg-red-400/[0.08] px-1.5 py-1">
                      <span className="px-1 text-[10.5px] text-red-200/80">¿Eliminar?</span>
                      <button
                        type="button"
                        onClick={() => remove(selected.id)}
                        className="rounded-lg bg-red-400/20 px-2 py-1 text-[10.5px] font-semibold text-red-100 transition-colors hover:bg-red-400/30"
                      >
                        Sí
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmId(null)}
                        className="rounded-lg px-2 py-1 text-[10.5px] text-white/55 transition-colors hover:bg-white/10 hover:text-white/80"
                      >
                        No
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmId(selected.id)}
                      className="flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] px-2.5 py-1.5 text-[11px] text-white/55 transition-colors hover:border-red-400/30 hover:bg-red-400/[0.08] hover:text-red-200/85"
                    >
                      <Trash2 size={11} />
                      Eliminar
                    </button>
                  )}
                </div>
              </header>

              <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
                {renderError ? (
                  <Empty>No se pudo mostrar el manual: {renderError.message}</Empty>
                ) : html ? (
                  <div className="md-body manual-body" dangerouslySetInnerHTML={{ __html: html }} />
                ) : selected.body.trim() ? (
                  <Loading label="Renderizando…" />
                ) : (
                  <p className="text-[12px] text-white/35">
                    Este manual está vacío. Pulsa <strong className="text-white/60">Editar</strong> para
                    escribir su contenido.
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="grid flex-1 place-items-center px-6 py-10">
              <Empty icon={BookOpen}>
                {manuals === null
                  ? 'Leyendo manuales…'
                  : 'No hay manuales. Crea el primero con «Nuevo manual».'}
              </Empty>
            </div>
          )}
        </article>
      </div>

      {draft && (
        <ManualEditor
          draft={draft}
          onCancel={() => setDraft(null)}
          onSave={saveDraft}
        />
      )}
    </Page>
  )
}
