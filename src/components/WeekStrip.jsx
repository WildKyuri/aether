import { useMemo, useState } from 'react'
import { Inbox, ListChecks } from 'lucide-react'
import { addDays, toISO } from '../lib/date'

const NAMES = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']

export default function WeekStrip({ tasks = [], inboxCount = 0, onNavigate }) {
  const today = useMemo(() => new Date(), [])
  const days = useMemo(() => {
    const start = addDays(today, -today.getDay())
    return Array.from({ length: 7 }, (_, i) => addDays(start, i))
  }, [today])
  const [selected, setSelected] = useState(today.getDay())

  const counts = useMemo(() => {
    const map = {}
    for (const t of tasks) {
      if (t.done || !t.fecha) continue
      map[t.fecha] = (map[t.fecha] || 0) + 1
    }
    return map
  }, [tasks])

  const todayIso = toISO(today)
  const dueToday = counts[todayIso] || 0

  return (
    <div className="glass flex h-[54px] items-center gap-1 rounded-2xl px-1.5">
      <div className="flex flex-1 items-center">
        {days.map((d, i) => {
          const on = i === selected
          const iso = toISO(d)
          const count = counts[iso] || 0
          const isToday = iso === todayIso
          return (
            <button
              key={i}
              onClick={() => {
                setSelected(i)
                onNavigate?.('tareas')
              }}
              title={count ? `${count} tarea${count === 1 ? '' : 's'} para este día` : 'Sin tareas'}
              className={`relative flex h-10 flex-1 items-center justify-center rounded-xl text-[12.5px] transition-colors ${
                on ? 'bg-accent font-semibold text-ink shadow-lg shadow-accent/10' : 'text-white/70 hover:bg-white/8 hover:text-white'
              }`}
            >
              <span className={isToday && !on ? 'text-white' : ''}>
                {NAMES[i]} {d.getDate()}
              </span>
              {count > 0 && (
                <span
                  className={`absolute bottom-[5px] h-[4px] w-[4px] rounded-full ${on ? 'bg-ink/70' : isToday ? 'bg-accent' : 'bg-white/45'}`}
                />
              )}
            </button>
          )
        })}
      </div>

      <span className="mx-1 h-8 w-px bg-white/10" />

      <button
        onClick={() => onNavigate?.('tareas')}
        className="flex items-center gap-2 rounded-xl px-3 py-1.5 text-left transition-colors hover:bg-white/8"
      >
        <ListChecks size={14} className={dueToday ? 'text-accent' : 'text-white/55'} />
        <span className="leading-tight">
          <span className="block text-[11px] font-semibold">Hoy</span>
          <span className="num block text-[10px] text-white/48">{dueToday} por hacer</span>
        </span>
      </button>

      <button
        onClick={() => onNavigate?.('bandeja')}
        className="hidden items-center gap-2 rounded-xl px-3 py-1.5 pr-3.5 text-left transition-colors hover:bg-white/8 min-[1040px]:flex"
      >
        <Inbox size={14} className="text-white/55" />
        <span className="leading-tight">
          <span className="block text-[11px] font-semibold">Bandeja</span>
          <span className="num block text-[10px] text-white/48">{inboxCount} notas</span>
        </span>
      </button>
    </div>
  )
}
