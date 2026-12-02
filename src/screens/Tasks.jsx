import { useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  ListChecks,
  Loader2,
  Pencil,
  Plus,
  Tag,
  X,
} from 'lucide-react'
import Page from '../components/Page'
import Banner from '../components/Banner'
import Chip from '../components/Chip'
import { Loading } from '../components/Empty'
import { useVault, useVaultData } from '../lib/vault'
import { vault } from '../lib/api'
import { useNow } from '../lib/useNow'
import {
  addDays,
  dayShort,
  fromISO,
  longDate,
  monthShort,
  toISO,
  weekdayLong,
} from '../lib/date'

const PRIOS = [
  { v: 'alta', l: 'Alta' },
  { v: 'media', l: 'Media' },
  { v: 'baja', l: 'Baja' },
]
const TIPOS = ['Tarea', 'Examen', 'Proyecto', 'Lectura', 'Práctica']
const ADD_MATERIA = '__aether_add_materia__'
const TYPE_TONES = {
  Tarea: 'text-sky-300/85',
  Proyecto: 'text-violet-300/85',
  Examen: 'text-orange-300/90',
}

function Select({ value, onChange, options, width = 'w-[118px]', icon: Icon }) {
  return (
    <div className={`relative ${width}`}>
      {Icon && <Icon size={12} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-white/40" />}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full appearance-none rounded-lg border border-white/10 bg-white/[0.06] py-[9px] pr-7 text-[11.5px] text-white/80 outline-none transition-colors hover:bg-white/10 focus:border-white/25 ${
          Icon ? 'pl-7' : 'pl-3'
        }`}
      >
        {options.map((o) => (
          <option key={o} value={o.v ?? o}>
            {o.l ?? o}
          </option>
        ))}
      </select>
      <ChevronDown size={11} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-white/45" />
    </div>
  )
}

function snap(task) {
  return {
    text: task.text,
    materia: task.materia,
    fecha: task.fecha || '',
    prioridad: task.prioridad || 'media',
    tipo: task.tipo || 'Tarea',
  }
}

function TaskRow({
  task,
  todayIso,
  now,
  onToggle,
  onOpen,
  onEdit,
  editing,
  onCancel,
  onSave,
  saving,
  busy,
}) {
  const [draft, setDraft] = useState(() => snap(task))

  useEffect(() => {
    if (editing) setDraft(snap(task))
  }, [editing, task.line, task.text, task.materia, task.fecha, task.prioridad, task.tipo])

  const overdue = task.fecha && task.fecha < todayIso && !task.done
  const due = task.fecha ? fromISO(task.fecha) : null
  const isToday = task.fecha === todayIso

  const leftMs =
    task.done && task.doneAt ? Date.parse(task.doneAt) + 24 * 60 * 60 * 1000 - now.getTime() : null
  const leftLabel =
    leftMs != null && leftMs > 0
      ? leftMs >= 3600 * 1000
        ? `en ${Math.max(1, Math.ceil(leftMs / 3600000))} h`
        : `en ${Math.max(1, Math.ceil(leftMs / 60000))} min`
      : null

  if (editing) {
    const save = () => onSave(task, draft)
    const inputClass =
      'rounded-lg border border-white/10 bg-white/[0.06] px-2.5 py-[7px] text-[11.5px] text-white/85 outline-none transition-colors hover:bg-white/10 focus:border-white/25'
    return (
      <li className="py-2">
        <div className="rounded-xl border border-accent/25 bg-white/[0.05] p-2.5">
          <div className="flex items-center gap-2">
            <input
              autoFocus
              value={draft.text}
              onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  save()
                } else if (e.key === 'Escape') {
                  e.preventDefault()
                  onCancel()
                }
              }}
              className="min-w-0 flex-1 bg-transparent text-[12.5px] text-white/95 outline-none"
            />
            <button
              onClick={save}
              disabled={saving || !draft.text.trim()}
              aria-label="Guardar cambios"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-accent text-ink transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={13} strokeWidth={3} />}
            </button>
            <button
              onClick={onCancel}
              aria-label="Cancelar edición"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/12 text-white/55 transition-colors hover:bg-white/8 hover:text-white"
            >
              <X size={13} />
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <input
              list="aether-materias"
              value={draft.materia}
              onChange={(e) => setDraft((d) => ({ ...d, materia: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  onSave(task, draft)
                }
              }}
              placeholder="Materia"
              className={`w-[158px] ${inputClass}`}
            />
            <input
              type="date"
              value={draft.fecha}
              onChange={(e) => setDraft((d) => ({ ...d, fecha: e.target.value }))}
              className={`w-[132px] [color-scheme:dark] ${inputClass}`}
            />
            <Select
              value={draft.prioridad}
              onChange={(v) => setDraft((d) => ({ ...d, prioridad: v }))}
              options={PRIOS.map((p) => ({ v: p.v, l: p.l }))}
              width="w-[92px]"
            />
            <Select
              value={draft.tipo}
              onChange={(v) => setDraft((d) => ({ ...d, tipo: v }))}
              options={TIPOS}
              width="w-[104px]"
            />
          </div>
        </div>
      </li>
    )
  }

  return (
    <li className="group flex items-start gap-3 py-[9px]">
      <button
        onClick={() => onToggle(task)}
        disabled={busy}
        aria-label={task.done ? 'Marcar como pendiente' : 'Marcar como hecha'}
        className={`mt-[2px] grid h-[21px] w-[21px] shrink-0 place-items-center rounded-full border-2 transition-all ${
          task.done
            ? 'border-accent bg-accent text-ink'
            : overdue
              ? 'border-red-400/70 hover:bg-red-400/10'
              : 'border-white/25 hover:border-accent/80'
        }`}
      >
        {task.done && <Check size={11} strokeWidth={3.4} />}
      </button>

      <div className="min-w-0 flex-1">
        <p className={`text-[12.5px] leading-snug ${task.done ? 'text-white/35 line-through' : 'text-white/92'}`}>
          {task.prioridad === 'alta' && !task.done && <span className="mr-1.5 text-accent">!</span>}
          {task.text}
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-white/40">
          <span className="inline-flex items-center gap-1">
            <Tag size={9} />
            {task.materia}
          </span>
          <span className="text-white/20">·</span>
          <span className={`font-medium ${TYPE_TONES[task.tipo] || 'text-white/40'}`}>{task.tipo}</span>
          {due && (
            <>
              <span className="text-white/20">·</span>
              <span
                className={`inline-flex items-center gap-1 ${
                  overdue ? 'text-red-300/85' : isToday ? 'text-accent/90' : ''
                }`}
              >
                <Clock size={9} />
                {overdue ? `Era el ${dayShort(due)}` : isToday ? 'Hoy' : `${due.getDate()} ${monthShort(due)}`}
              </span>
            </>
          )}
          {leftLabel && (
            <>
              <span className="text-white/20">·</span>
              <span className="inline-flex items-center gap-1 text-white/35" title="Se quita de Tareas.md al cumplirse 24 h">
                <Clock size={9} />
                se borra {leftLabel}
              </span>
            </>
          )}
        </p>
      </div>

      {task.prioridad !== 'media' && (
        <span
          className={`mt-1 shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide ${
            task.prioridad === 'alta'
              ? 'border border-accent/30 bg-accent/10 text-accent'
              : 'border border-white/10 bg-white/5 text-white/40'
          }`}
        >
          {task.prioridad}
        </span>
      )}

      <button
        onClick={onEdit}
        aria-label="Editar tarea"
        className="mt-0.5 shrink-0 rounded-md p-1 text-white/20 transition-colors hover:bg-white/8 hover:text-white/70"
      >
        <Pencil size={12} />
      </button>

      <button
        onClick={onOpen}
        aria-label="Abrir la nota de tareas en Aether"
        className="mt-0.5 shrink-0 rounded-md p-1 text-white/0 transition-colors hover:bg-white/8 hover:text-white/55 group-hover:text-white/30"
      >
        <ExternalLink size={12} />
      </button>
    </li>
  )
}

function Group({ title, count, children, tone }) {
  return (
    <div className="mt-4 first:mt-0">
      <div className="mb-1 flex items-center justify-between">
        <p
          className={`text-[9.5px] font-bold uppercase tracking-[0.14em] ${
            tone === 'danger' ? 'text-red-300/80' : 'text-white/40'
          }`}
        >
          {title} {count != null && <span className="num ml-1 opacity-70">{count}</span>}
        </p>
      </div>
      <ul className="divide-y divide-white/[0.05]">{children}</ul>
    </div>
  )
}

export default function Tasks({ module, onNavigate }) {
  const { notify } = useVault()
  const { data, loading} = useVaultData(() => vault.tasks(), [])
  const [tasks, setTasks] = useState([])
  const [busy, setBusy] = useState(null)
  const [text, setText] = useState('')
  const [materia, setMateria] = useState('General')
  const [materiaDraft, setMateriaDraft] = useState('')
  const [addingMateria, setAddingMateria] = useState(false)
  const [fecha, setFecha] = useState(() => toISO(new Date()))
  const [prio, setPrio] = useState('media')
  const [tipo, setTipo] = useState('Tarea')
  const [adding, setAdding] = useState(false)
  const [filter, setFilter] = useState('todas')
  const [showDone, setShowDone] = useState(false)
  const [showAllBacklog, setShowAllBacklog] = useState(false)
  const [editingLine, setEditingLine] = useState(null)
  const [saving, setSaving] = useState(false)
  const [removingMateria, setRemovingMateria] = useState(null)

  const now = useNow(60000)
  const today = useMemo(() => new Date(), [])
  const todayIso = toISO(today)

  useEffect(() => {
    if (data?.tasks) setTasks(data.tasks)
  }, [data])

  const materias = useMemo(() => {
    const set = new Map()
    for (const t of tasks) set.set(t.materia, (set.get(t.materia) || 0) + 1)
    return [...set.entries()].sort((a, b) => b[1] - a[1])
  }, [tasks])

  const materiaOptions = useMemo(() => {
    const names = materias.map(([name]) => name)
    if (materia && !names.includes(materia)) names.unshift(materia)
    return [
      ...names.map((name) => ({ v: name, l: name })),
      { v: ADD_MATERIA, l: 'Añadir materia…' },
    ]
  }, [materia, materias])

  const visible = useMemo(() => {
    if (filter === 'todas') return tasks
    if (filter === 'atrasadas') return tasks.filter((t) => !t.done && t.fecha && t.fecha < todayIso)
    if (filter === 'hoy') return tasks.filter((t) => !t.done && t.fecha === todayIso)
    if (filter === 'sinfecha') return tasks.filter((t) => !t.done && !t.fecha)
    return tasks.filter((t) => t.materia === filter)
  }, [tasks, filter, todayIso])

  const pending = visible.filter((t) => !t.done)
  const overdue = pending.filter((t) => t.fecha && t.fecha < todayIso)
  const dueToday = pending.filter((t) => t.fecha === todayIso)
  const backlog = pending.filter((t) => !t.fecha)
  const upcoming = pending
    .filter((t) => t.fecha && t.fecha > todayIso)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
  const next7 = upcoming.filter((t) => t.fecha <= toISO(addDays(today, 7)))
  const later = upcoming.filter((t) => t.fecha > toISO(addDays(today, 7)))
  const done = tasks.filter((t) => t.done)

  const next7Groups = useMemo(() => {
    const map = new Map()
    for (const t of next7) {
      if (!map.has(t.fecha)) map.set(t.fecha, [])
      map.get(t.fecha).push(t)
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [next7])

  const totalToday = tasks.filter((t) => t.fecha === todayIso).length
  const doneToday = tasks.filter((t) => t.fecha === todayIso && t.done).length
  const pct = totalToday ? (doneToday / totalToday) * 100 : 0

  const optimisticToggle = async (task) => {
    setBusy(task.line)
    setTasks((list) => list.map((t) => (t.line === task.line ? { ...t, done: !t.done } : t)))
    try {
      const res = await vault.toggleTask(task.line, !task.done, task.text)
      setTasks(res.tasks)
    } catch (error) {
      notify(`No se pudo guardar: ${error.message}`, 'error')
      setTasks((list) => list.map((t) => (t.line === task.line ? { ...t, done: task.done } : t)))
    } finally {
      setBusy(null)
    }
  }

  const add = async () => {
    const value = text.trim()
    if (!value || adding) return
    setAdding(true)
    try {
      const res = await vault.addTask({ text: value, materia, fecha, prioridad: prio, tipo })
      setTasks(res.tasks)
      setText('')
      notify('Tarea añadida a Tareas.md')
    } catch (error) {
      notify(`No se pudo añadir: ${error.message}`, 'error')
    } finally {
      setAdding(false)
    }
  }

  const chooseMateria = (value) => {
    if (value === ADD_MATERIA) {
      setMateriaDraft('')
      setAddingMateria(true)
      return
    }
    setMateria(value)
  }

  const saveMateria = () => {
    const value = materiaDraft.trim()
    if (!value) return
    setMateria(value)
    setAddingMateria(false)
    setMateriaDraft('')
  }

  const removeMateria = async (name, count) => {
    if (
      removingMateria ||
      !window.confirm(
        `¿Eliminar la materia "${name}"? Sus ${count} ${count === 1 ? 'actividad pasará' : 'actividades pasarán'} a General.`,
      )
    ) {
      return
    }
    setRemovingMateria(name)
    try {
      const res = await vault.removeTaskMateria(name)
      setTasks(res.tasks)
      if (materia === name) setMateria('General')
      if (filter === name) setFilter('todas')
      notify(
        `${name} eliminada; ${res.updated} ${res.updated === 1 ? 'actividad reasignada' : 'actividades reasignadas'} a General`,
      )
    } catch (error) {
      notify(`No se pudo eliminar la materia: ${error.message}`, 'error')
    } finally {
      setRemovingMateria(null)
    }
  }

  const openNote = () => data?.rel && onNavigate(`nota/${data.rel}`)

  const saveEdit = async (task, draft) => {
    if (saving) return
    const value = draft.text.trim()
    if (!value) return
    setSaving(true)
    try {
      const res = await vault.updateTask(task.line, {
        text: value,
        materia: draft.materia,
        fecha: draft.fecha,
        prioridad: draft.prioridad,
        tipo: draft.tipo,
        expect: task.text,
      })
      setTasks(res.tasks)
      setEditingLine(null)
      notify('Tarea actualizada')
    } catch (error) {
      notify(`No se pudo guardar: ${error.message}`, 'error')
    } finally {
      setSaving(false)
    }
  }

  const row = (task) => (
    <TaskRow
      key={`${task.line}-${task.text}`}
      task={task}
      todayIso={todayIso}
      now={now}
      onToggle={optimisticToggle}
      onOpen={openNote}
      onEdit={() => setEditingLine(task.line)}
      editing={editingLine === task.line}
      onCancel={() => setEditingLine(null)}
      onSave={saveEdit}
      saving={saving}
      busy={busy === task.line}
    />
  )

  return (
    <Page>
      <Banner
        module={module}
        eyebrow="Vault · Tareas.md"
        title="Tareas"
        subtitle={`${longDate(today)}  ·  ${tasks.filter((t) => !t.done).length} pendientes`}
        actions={
          <div className="flex items-center gap-2">
            <div className="hidden text-right leading-tight sm:block">
              <p className="num text-[13px] font-bold">
                {doneToday}/{totalToday}
              </p>
              <p className="text-[9.5px] text-white/45">hechas hoy</p>
            </div>
            <button
              onClick={openNote}
              className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/25 px-3 py-2 text-[11.5px] font-semibold text-white/85 backdrop-blur transition-colors hover:bg-black/40"
            >
              <ListChecks size={13} />
              Ver nota
            </button>
          </div>
        }
      >
        <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-white/10">
          <div className="h-full bg-accent transition-all duration-500" style={{ width: `${pct}%` }} />
        </div>
      </Banner>

      {/* Añadir tarea */}
      <div className="glass mt-4 flex items-center gap-2 rounded-2xl p-2 pl-4">
        <Plus size={14} className="shrink-0 text-accent/70" />
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          placeholder="Apunta una tarea… (p. ej. Terminar la práctica 2A)"
          className="min-w-0 flex-1 bg-transparent text-[12.5px] outline-none"
          style={{ userSelect: 'text' }}
        />
        {addingMateria ? (
          <div className="flex w-[190px] items-center gap-1 rounded-lg border border-accent/30 bg-white/[0.06] p-1 pl-2.5">
            <Tag size={12} className="shrink-0 text-accent/70" />
            <input
              autoFocus
              value={materiaDraft}
              onChange={(event) => setMateriaDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  saveMateria()
                } else if (event.key === 'Escape') {
                  event.preventDefault()
                  setAddingMateria(false)
                  setMateriaDraft('')
                }
              }}
              placeholder="Nueva materia"
              aria-label="Nombre de la nueva materia"
              className="min-w-0 flex-1 bg-transparent text-[11.5px] text-white/85 outline-none"
            />
            <button
              onClick={saveMateria}
              disabled={!materiaDraft.trim()}
              aria-label="Añadir materia"
              className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-accent text-ink transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Check size={11} strokeWidth={3} />
            </button>
            <button
              onClick={() => {
                setAddingMateria(false)
                setMateriaDraft('')
              }}
              aria-label="Cancelar nueva materia"
              className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-white/45 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X size={11} />
            </button>
          </div>
        ) : (
          <Select
            value={materia}
            onChange={chooseMateria}
            options={materiaOptions}
            width="w-[154px]"
            icon={Tag}
          />
        )}
        <div className="relative w-[138px]">
          <CalendarDays size={12} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-white/40" />
          <input
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-white/[0.06] py-[7px] pl-7 pr-2 text-[11.5px] text-white/80 outline-none transition-colors hover:bg-white/10 focus:border-white/25 [color-scheme:dark]"
          />
        </div>
        <Select
          value={prio}
          onChange={setPrio}
          options={PRIOS.map((p) => ({ v: p.v, l: p.l }))}
          width="w-[92px]"
        />
        <Select value={tipo} onChange={setTipo} options={TIPOS} width="w-[104px]" />
        <button
          onClick={add}
          disabled={adding || !text.trim()}
          className="flex items-center gap-1.5 rounded-lg bg-accent px-4 py-[9px] text-[11.5px] font-bold text-ink transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {adding ? <Loader2 size={12} className="animate-spin" /> : null}
          Añadir
        </button>
      </div>

      <datalist id="aether-materias">
        {materias.map(([m]) => (
          <option key={m} value={m} />
        ))}
      </datalist>

      {/* Filtros */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <Chip size="sm" active={filter === 'todas'} count={tasks.filter((t) => !t.done).length} onClick={() => setFilter('todas')}>
          Todas
        </Chip>
        <Chip size="sm" active={filter === 'atrasadas'} count={tasks.filter((t) => !t.done && t.fecha && t.fecha < todayIso).length} onClick={() => setFilter('atrasadas')}>
          Atrasadas
        </Chip>
        <Chip size="sm" active={filter === 'hoy'} count={tasks.filter((t) => !t.done && t.fecha === todayIso).length} onClick={() => setFilter('hoy')}>
          Hoy
        </Chip>
        <Chip size="sm" active={filter === 'sinfecha'} count={tasks.filter((t) => !t.done && !t.fecha).length} onClick={() => setFilter('sinfecha')}>
          Sin fecha
        </Chip>
        <span className="mx-1 h-4 w-px bg-white/10" />
        {materias.slice(0, 7).map(([m, n]) => (
          <div key={m} className="relative shrink-0">
            <Chip
              size="sm"
              active={filter === m}
              count={n}
              onClick={() => setFilter(filter === m ? 'todas' : m)}
              className={m === 'General' ? '' : 'pr-7'}
            >
              {m}
            </Chip>
            {m !== 'General' && (
              <button
                type="button"
                onClick={() => removeMateria(m, n)}
                disabled={removingMateria === m}
                aria-label={`Eliminar materia ${m}`}
                title={`Eliminar ${m} y reasignar sus actividades a General`}
                className={`absolute right-1.5 top-1/2 grid h-4 w-4 -translate-y-1/2 place-items-center rounded-full transition-colors disabled:opacity-35 ${
                  filter === m
                    ? 'text-ink/55 hover:bg-black/10 hover:text-ink'
                    : 'text-white/30 hover:bg-white/10 hover:text-white/75'
                }`}
              >
                {removingMateria === m ? (
                  <Loader2 size={8} className="animate-spin" />
                ) : (
                  <X size={9} strokeWidth={2.4} />
                )}
              </button>
            )}
          </div>
        ))}
      </div>

      {loading && !data ? (
        <Loading label="Leyendo Tareas.md…" />
      ) : (
        <div className="mt-3 grid grid-cols-2 items-start gap-3.5">
          {/* Hoy */}
          <section className="glass rounded-2xl px-5 py-4">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-[15px] font-bold">Hoy</h2>
              <span className="num text-[11px] text-white/45">
                {dueToday.length} para hoy · {overdue.length} atrasadas
              </span>
            </div>
            <div className="mt-2.5 h-[3px] overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-accent transition-all duration-500" style={{ width: `${pct}%` }} />
            </div>

            {overdue.length > 0 && (
              <Group title="Atrasadas" count={overdue.length} tone="danger">
                {overdue.map(row)}
              </Group>
            )}

            <Group title="Para hoy" count={dueToday.length}>
              {dueToday.length ? (
                dueToday.map(row)
              ) : (
                <p className="py-2 text-[11.5px] text-white/35">Nada más por hoy.</p>
              )}
            </Group>

            {backlog.length > 0 && (
              <Group title="Sin fecha" count={backlog.length}>
                {(showAllBacklog ? backlog : backlog.slice(0, 6)).map(row)}
                {backlog.length > 6 && (
                  <button
                    onClick={() => setShowAllBacklog((v) => !v)}
                    className="mt-1 text-[11px] font-semibold text-accent/85 hover:underline"
                  >
                    {showAllBacklog ? 'Mostrar menos' : `Ver las ${backlog.length} sin fecha`}
                  </button>
                )}
              </Group>
            )}

            {done.length > 0 && (
              <div className="mt-4 border-t border-white/[0.06] pt-2">
                <button
                  onClick={() => setShowDone((v) => !v)}
                  className="flex w-full items-center justify-between text-[9.5px] font-bold uppercase tracking-[0.14em] text-white/35 transition-colors hover:text-white/60"
                >
                  <span>Hechas {done.length}</span>
                  <ChevronDown size={12} className={`transition-transform ${showDone ? 'rotate-180' : ''}`} />
                </button>
                {showDone && (
                  <ul className="divide-y divide-white/[0.05]">
                    {done.map(row)}
                  </ul>
                )}
              </div>
            )}

            {pending.length === 0 && done.length === 0 && (
              <p className="py-8 text-center text-[12px] text-white/35">No hay tareas con este filtro.</p>
            )}
          </section>

          {/* Próximos */}
          <section className="glass rounded-2xl px-5 py-4">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-[15px] font-bold">Próximos 7 días</h2>
              <span className="num text-[11px] text-white/45">{next7.length} tareas</span>
            </div>

            {next7Groups.length === 0 && later.length === 0 && (
              <p className="py-8 text-center text-[12px] text-white/35">No hay nada programado.</p>
            )}

            {next7Groups.map(([date, items]) => {
              const d = fromISO(date)
              return (
                <div key={date} className="mt-4">
                  <div className="flex items-center justify-between">
                    <p className="text-[11.5px] font-semibold">
                      {date === toISO(addDays(today, 1)) ? 'Mañana' : weekdayLong(d)}{' '}
                      <span className="num font-normal text-white/38">
                        {d.getDate()} {monthShort(d)}
                      </span>
                    </p>
                    {items.length >= 4 && (
                      <span className="rounded-full border border-accent/35 px-2 py-0.5 text-[9.5px] text-accent/85">
                        día cargado
                      </span>
                    )}
                  </div>
                  <ul className="divide-y divide-white/[0.05]">
                    {items.map(row)}
                  </ul>
                </div>
              )
            })}

            {later.length > 0 && (
              <Group title="Más adelante" count={later.length}>
                {later.map(row)}
              </Group>
            )}
          </section>
        </div>
      )}
    </Page>
  )
}
