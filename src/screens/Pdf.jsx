import { useCallback, useEffect } from 'react'
import { ArrowLeft, ExternalLink, FileText, FolderOpen, Moon, Sun } from 'lucide-react'
import { assetUrl, vault } from '../lib/api'
import { registerReadingPosition } from '../lib/bookmarks'

/*
 * Visor de PDF. El render corre a cargo del visor nativo de Chromium dentro
 * del iframe: trae miniaturas, zoom, búsqueda y paginación sin plugins.
 * `#view=FitH` abre el documento ajustado al ancho disponible y `#page=N`
 * restaura la página de un marcador.
 */
const nameOf = (rel = '') => rel.split('/').pop() || rel
const dirOf = (rel = '') => (rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '.')

export default function Pdf({ rel, onNavigate, pageRequest, dark = false, onDarkChange }) {
  const name = nameOf(rel)
  const dir = dirOf(rel)
  const back = () => onNavigate(dir === '.' ? 'inicio' : `carpeta/${dir}`)
  const page = Number.isInteger(pageRequest?.page) && pageRequest.page > 0 ? pageRequest.page : 0
  const fragment = `${page ? `page=${page}&` : ''}view=FitH`

  const applyDark = useCallback(() => {
    window.aether?.pdf?.setDark?.(dark === true)?.catch?.(() => {})
  }, [dark])
  useEffect(applyDark, [applyDark])

  // El visor nativo guarda la página visible en la barra de la extensión;
  // el proceso principal la lee y la devuelve aquí para los marcadores.
  useEffect(
    () =>
      registerReadingPosition(async () => {
        const current = await window.aether?.pdf?.currentPage?.()
        if (!Number.isInteger(current) || current < 1) return null
        return { rel, title: name, page: current }
      }),
    [name, rel],
  )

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
              onClick={() => onDarkChange?.(!dark)}
              title={dark ? 'Desactivar modo oscuro del PDF' : 'Activar modo oscuro del PDF'}
              aria-label="Modo oscuro del PDF"
              aria-pressed={dark}
              className={`grid h-7 w-7 place-items-center rounded-lg border transition-colors ${
                dark
                  ? 'border-accent/40 bg-accent/15 text-accent'
                  : 'border-white/10 bg-white/[0.05] text-white/65 hover:bg-white/10 hover:text-white'
              }`}
            >
              {dark ? <Sun size={13} /> : <Moon size={13} />}
            </button>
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
            key={`${rel}:${pageRequest?.nonce ?? 0}`}
            src={`${assetUrl(rel)}#${fragment}`}
            title={name}
            className="h-full w-full border-0"
            onLoad={applyDark}
          />
        </div>
      </section>
    </main>
  )
}
