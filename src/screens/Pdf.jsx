import { ArrowLeft, ExternalLink, FileText, FolderOpen } from 'lucide-react'
import { assetUrl, vault } from '../lib/api'

/*
 * Visor de PDF. El render corre a cargo del visor nativo de Chromium dentro
 * del iframe: trae miniaturas, zoom, búsqueda y paginación sin plugins.
 * `#view=FitH` abre el documento ajustado al ancho disponible.
 */
const nameOf = (rel = '') => rel.split('/').pop() || rel
const dirOf = (rel = '') => (rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '.')

export default function Pdf({ rel, onNavigate }) {
  const name = nameOf(rel)
  const dir = dirOf(rel)
  const back = () => onNavigate(dir === '.' ? 'inicio' : `carpeta/${dir}`)

  return (
    <main className="relative z-10 flex min-h-0 flex-1 flex-col px-[5.5%] pb-[112px] pt-1">
      <section className="glass flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl">
        <header className="flex items-center gap-2.5 border-b border-white/[0.07] px-4 py-2.5">
          <button
            onClick={back}
            title="Volver a la carpeta"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.05] text-white/65 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft size={14} />
          </button>
          <FileText size={14} className="shrink-0 text-accent/80" />
          <h2 className="min-w-0 truncate font-display text-[12px] font-bold tracking-wide text-white/85">
            {name}
          </h2>
          <span className="shrink-0 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-white/40">
            PDF
          </span>

          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <button
              onClick={() => vault.openFile?.(rel)?.catch?.(() => {})}
              title="Abrir con la aplicación del sistema"
              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1.5 text-[10.5px] text-white/65 transition-colors hover:bg-white/10 hover:text-white"
            >
              <ExternalLink size={11} />
              Abrir fuera
            </button>
            <button
              onClick={() => vault.reveal?.(rel)}
              title="Mostrar el archivo en el gestor de carpetas"
              className="grid h-7 w-7 place-items-center rounded-lg border border-white/10 bg-white/[0.05] text-white/65 transition-colors hover:bg-white/10 hover:text-white"
            >
              <FolderOpen size={13} />
            </button>
          </div>
        </header>

        <div className="relative min-h-0 flex-1 bg-[#202124]">
          <iframe
            key={rel}
            src={`${assetUrl(rel)}#view=FitH`}
            title={name}
            className="h-full w-full border-0"
          />
        </div>
      </section>
    </main>
  )
}
