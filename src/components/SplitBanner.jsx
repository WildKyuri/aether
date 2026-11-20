import { ExternalLink, RefreshCw, X } from 'lucide-react'
import Cover from './Cover'
import Scene from './Scene'
import { useVault } from '../lib/vault'

function Background({ module }) {
  const { covers } = useVault()
  const rel = module.cover ? covers[module.cover] : null
  return rel ? (
    <Cover rel={rel} position={module.coverPos} className="scale-[1.04]" />
  ) : (
    <Scene module={module} icon={false} />
  )
}

function Side({ side, data, module, active, onActivate, onOpenObsidian }) {
  return (
    <section
      className={`split-banner-side split-banner-${side}${active ? ' is-active' : ''}`}
      onMouseDown={onActivate}
    >
      <Background module={module} />
      <div className="absolute inset-0 bg-linear-to-r from-black/80 via-black/45 to-black/20" />
      <div className="absolute inset-0 bg-linear-to-t from-black/65 via-transparent to-black/15" />
      <div className="split-banner-copy">
        <span>{data.dir === '.' ? 'Raíz del vault' : data.dir}</span>
        <h1>{data.title}</h1>
        <p>
          {data.words.toLocaleString('es-MX')} palabras · {data.rel}
        </p>
      </div>
      <button
        onClick={(event) => {
          event.stopPropagation()
          onOpenObsidian()
        }}
        title={`Abrir ${data.title} en Obsidian`}
        aria-label={`Abrir ${data.title} en Obsidian`}
        className="split-banner-obsidian"
      >
        <ExternalLink size={12} />
      </button>
    </section>
  )
}

export default function SplitBanner({
  left,
  right,
  leftModule,
  rightModule,
  active,
  onActivate,
  onOpenObsidian,
  onReplace,
  onClose,
}) {
  return (
    <section className="split-banner relative h-[132px] shrink-0 overflow-hidden rounded-[24px] border border-white/12">
      <Side
        side="left"
        data={left}
        module={leftModule}
        active={active === 'left'}
        onActivate={() => onActivate('left')}
        onOpenObsidian={() => onOpenObsidian(left.rel)}
      />
      <Side
        side="right"
        data={right}
        module={rightModule}
        active={active === 'right'}
        onActivate={() => onActivate('right')}
        onOpenObsidian={() => onOpenObsidian(right.rel)}
      />
      <div className="split-banner-seam" />
      <div className="absolute right-4 top-3 z-20 flex items-center gap-1.5">
        <button
          onClick={onReplace}
          title="Reemplazar segunda nota (Ctrl+T)"
          aria-label="Reemplazar segunda nota"
          className="grid h-7 w-7 place-items-center rounded-lg border border-white/12 bg-black/30 text-white/60 backdrop-blur transition-colors hover:bg-black/50 hover:text-white"
        >
          <RefreshCw size={12} />
        </button>
        <button
          onClick={onClose}
          title="Cerrar pantalla dividida"
          aria-label="Cerrar pantalla dividida"
          className="grid h-7 w-7 place-items-center rounded-lg border border-white/12 bg-black/30 text-white/60 backdrop-blur transition-colors hover:bg-black/50 hover:text-white"
        >
          <X size={13} />
        </button>
      </div>
    </section>
  )
}
