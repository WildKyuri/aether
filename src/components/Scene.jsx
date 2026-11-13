// Fondo generado para secciones sin portada (paleta + icono).
export default function Scene({ module, className = '', icon = true, children }) {
  const [base, a, b] = module.palette
  const Icon = module.icon
  return (
    <div
      className={`absolute inset-0 overflow-hidden ${className}`}
      style={{ background: `linear-gradient(165deg, ${b} 0%, ${a} 48%, ${base} 100%)` }}
    >
      <div className="absolute -left-[10%] -top-[30%] h-[90%] w-[60%] rounded-full blur-3xl" style={{ background: `${b}99` }} />
      <div className="absolute -bottom-[35%] -right-[8%] h-[85%] w-[55%] rounded-full blur-3xl" style={{ background: `${a}aa` }} />
      {icon && (
        <Icon strokeWidth={0.5} size={300} className="absolute right-[7%] top-1/2 -translate-y-[55%] text-white/[0.09]" />
      )}
      {children}
    </div>
  )
}
