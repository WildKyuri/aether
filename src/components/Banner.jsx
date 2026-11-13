import Scene from './Scene'
import Cover from './Cover'
import { useVault } from '../lib/vault'

// Cabecera de las páginas internas: portada de la sección, migas y título.
export default function Banner({
  module,
  cover,
  eyebrow,
  title,
  subtitle,
  actions,
  height = 'h-[152px]',
  titleSize = 'text-[34px]',
  children,
}) {
  const { covers } = useVault()
  const coverRel = cover !== undefined ? cover : module.cover ? covers[module.cover] : null
  return (
    <section className={`relative shrink-0 overflow-hidden rounded-[24px] border border-white/12 ${height}`}>
      {coverRel ? (
        <Cover rel={coverRel} position={module.coverPos} className="scale-[1.04]" />
      ) : (
        <Scene module={module} icon={false} />
      )}
      <div className="absolute inset-0 bg-linear-to-r from-black/78 via-black/40 to-black/5" />
      <div className="absolute inset-0 bg-linear-to-t from-black/55 via-transparent to-black/10" />
      <div className="relative flex h-full items-end justify-between gap-6 px-7 pb-5 pt-4">
        <div className="min-w-0">
          {eyebrow && (
            <span className="mb-1.5 flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.2em] text-white/55">
              {eyebrow}
            </span>
          )}
          <h1 className={`truncate font-display font-extrabold leading-none tracking-[-0.02em] ${titleSize}`}>{title}</h1>
          {subtitle && <p className="mt-2 truncate text-[12.5px] text-white/62">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2 pb-0.5">{actions}</div>}
      </div>
      {children}
    </section>
  )
}
