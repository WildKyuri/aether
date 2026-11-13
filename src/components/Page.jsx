// Contenedor con scroll de las páginas internas (deja sitio para el dock).
export default function Page({ children, className = '' }) {
  return (
    <main className={`relative z-10 min-h-0 flex-1 overflow-y-auto px-[5.5%] pb-[112px] pt-1 ${className}`}>
      <div className="flex flex-col">{children}</div>
    </main>
  )
}
