export default function Chip({ active, onClick, children, count, size = 'md', className = '', title }) {
  const pad = size === 'sm' ? 'px-3 py-1.5 text-[11.5px]' : 'px-3.5 py-1.5 text-[12.5px]'
  return (
    <button
      onClick={onClick}
      title={title}
      className={`shrink-0 rounded-lg border font-medium transition-colors ${pad} ${
        active
          ? 'border-accent bg-accent text-ink shadow-lg shadow-accent/10'
          : 'border-white/10 bg-white/[0.055] text-white/75 hover:bg-white/10 hover:text-white'
      } ${className}`}
    >
      {children}
      {count != null && <span className={`num ml-1.5 ${active ? 'opacity-60' : 'text-white/40'}`}>{count}</span>}
    </button>
  )
}
