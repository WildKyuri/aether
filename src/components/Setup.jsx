import { useState } from 'react'
import { FolderOpen, Loader2 } from 'lucide-react'
import { chooseVault } from '../lib/api'

export default function Setup({ root }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const pick = async () => {
    setBusy(true)
    setError('')
    try {
      const result = await chooseVault()
      if (!result?.ok) {
        if (!result?.canceled) setError(result?.message || 'No se pudo usar esa carpeta.')
        setBusy(false)
      }
      // Si sale bien, el proceso principal guarda aether.json y reinicia Aether.
    } catch (e) {
      setError(e?.message || 'No se pudo abrir el selector de carpetas.')
      setBusy(false)
    }
  }

  return (
    <div className="relative grid h-full place-items-center overflow-hidden bg-[#0b0c0f] px-8">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(55% 55% at 15% 10%, rgba(242,181,150,0.16), transparent 70%), radial-gradient(50% 55% at 90% 90%, rgba(120,140,200,0.12), transparent 70%)',
        }}
      />
      <div className="glass relative w-full max-w-lg rounded-2xl p-8">
        <div className="flex items-center gap-2.5">
          <FolderOpen size={18} className="text-accent" />
          <h1 className="font-display text-lg font-bold">Falta el vault</h1>
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-white/60">
          Aether lee un vault de Obsidian y no guarda nada fuera de él. Elige la carpeta
          que abre Obsidian: la que contiene <code className="text-accent/90">.obsidian</code>.
        </p>

        {root?.root && (
          <p className="mt-4 rounded-xl border border-white/10 bg-black/25 px-3 py-2 font-mono text-[11px] text-white/45">
            {root.root}
          </p>
        )}

        <button
          onClick={pick}
          disabled={busy}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-[12.5px] font-semibold text-ink transition-all hover:brightness-105 disabled:cursor-wait disabled:opacity-60"
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <FolderOpen size={14} />}
          {busy ? 'Reiniciando…' : 'Elegir carpeta del vault'}
        </button>

        {error && <p className="mt-3 text-[11.5px] text-red-300/90">{error}</p>}

        <p className="mt-4 text-[10.5px] leading-relaxed text-white/35">
          La ruta se guarda en <span className="font-mono">~/.config/aether.json</span>. También
          puedes ponerla a mano ahí o pasar <span className="font-mono">AETHER_VAULT</span> al
          arrancar.
        </p>
      </div>
    </div>
  )
}
