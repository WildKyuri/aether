import { useEffect, useState } from 'react'
import { RotateCcw, SquareTerminal } from 'lucide-react'
import Terminal from '../components/Terminal'
import { getSession, restartSession } from '../lib/terminal'
import { useVault } from '../lib/vault'

/*
 * Terminal del dock. La sesión `main` sigue viva al cambiar de sección: al
 * volver, el búfer se repinta y el proceso retoma donde estaba.
 */
export default function TerminalScreen() {
  const { root } = useVault()
  const [reset, setReset] = useState(0)
  const [cwd, setCwd] = useState(getSession('main').cwd)
  const [restarting, setRestarting] = useState(false)

  useEffect(() => {
    setCwd(getSession('main').cwd)
  }, [reset])

  const restart = async () => {
    setRestarting(true)
    await restartSession('main')
    setCwd(getSession('main').cwd)
    setRestarting(false)
    setReset((n) => n + 1)
  }

  const rel = root?.root || ''
  const shortCwd = cwd || rel || '~'

  return (
    <main className="relative z-10 flex min-h-0 flex-1 flex-col px-[5.5%] pb-[112px] pt-1">
      <section className="glass flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl">
        <header className="flex items-center gap-2.5 border-b border-white/[0.07] px-4 py-2.5">
          <SquareTerminal size={14} className="shrink-0 text-accent/80" />
          <h2 className="font-display text-[12px] font-bold tracking-wide text-white/85">Terminal</h2>
          <span className="min-w-0 truncate font-mono text-[10.5px] text-white/35">{shortCwd}</span>
          <button
            onClick={restart}
            disabled={restarting}
            className="ml-auto flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1.5 text-[10.5px] text-white/65 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40"
          >
            <RotateCcw size={11} className={restarting ? 'animate-spin' : ''} />
            Reiniciar
          </button>
        </header>
        <Terminal session="main" reset={reset} className="min-h-0 flex-1 px-2.5 py-2" />
      </section>
    </main>
  )
}
