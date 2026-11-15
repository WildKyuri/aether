import { motion } from 'framer-motion'
import { dockCombo, dockGroups } from '../modules'

export default function Dock({ active, onSelect, badges = {} }) {
  return (
    <nav className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2">
      <div className="glass flex items-center gap-1 rounded-[22px] p-1.5 shadow-2xl shadow-black/50" style={{ background: 'rgba(17,18,21,.66)' }}>
        {dockGroups.map((group, gi) => (
          <div key={gi} className="flex items-center gap-1">
            {gi > 0 && <span className="mx-1 h-9 w-px bg-white/10" />}
            {group.map((m, mi) => {
              const Icon = m.icon
              const on = m.id === active
              const badge = badges[m.id]
              // Posición dentro de dockGroups, que conserva el orden de modules.
              const index = dockGroups.slice(0, gi).reduce((n, g) => n + g.length, 0) + mi
              return (
                <motion.button
                  key={m.id}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => onSelect(m.id)}
                  title={`${m.title ?? m.label} (${dockCombo(index)})`}
                  className={`relative flex h-[47px] w-[58px] flex-col items-center justify-center gap-[5px] rounded-[14px] border text-[9px] font-semibold tracking-[0.01em] transition-colors ${
                    on
                      ? 'border-white/20 bg-white/12 text-white shadow-lg shadow-black/25'
                      : 'border-transparent text-white/55 hover:bg-white/[0.07] hover:text-white/90'
                  }`}
                >
                  <Icon size={16} strokeWidth={on ? 2 : 1.7} className={on ? 'text-accent' : ''} />
                  {m.label}
                  {badge ? (
                    <span className="num absolute -right-1 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[9px] font-bold text-ink">
                      {badge > 99 ? '99+' : badge}
                    </span>
                  ) : null}
                  {on && <span className="absolute -bottom-[6px] left-1/2 h-[2px] w-7 -translate-x-1/2 rounded-full bg-accent" />}
                </motion.button>
              )
            })}
          </div>
        ))}
      </div>
    </nav>
  )
}
