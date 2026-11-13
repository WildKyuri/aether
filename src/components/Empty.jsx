import { Loader2 } from 'lucide-react'

export function Loading({ label = 'Leyendo el vault…' }) {
  return (
    <div className="grid place-items-center gap-3 py-24 text-white/45">
      <Loader2 size={22} className="animate-spin text-accent" />
      <p className="text-[12.5px]">{label}</p>
    </div>
  )
}

export function Empty({ children = 'No hay nada aquí todavía.', icon: Icon }) {
  return (
    <div className="glass grid place-items-center gap-2 rounded-2xl px-6 py-14 text-center">
      {Icon && <Icon size={24} className="text-white/30" />}
      <p className="text-[12.5px] text-white/45">{children}</p>
    </div>
  )
}
