import { useEffect, useRef, useState } from 'react'
import { Lock, RotateCcw, Settings2, X } from 'lucide-react'
import {
  DEFAULT_SHORTCUTS,
  FIXED_SHORTCUTS,
  SHORTCUT_ACTIONS,
  comboFromEvent,
  formatCombo,
  validateCombo,
} from '../lib/shortcuts'


function Kbd({ children, className = '' }) {
  return (
    <kbd
      className={`inline-flex min-w-[38px] items-center justify-center rounded-md border border-white/15 bg-white/[0.06] px-2 py-[5px] font-mono text-[11.5px] leading-none text-white/85 ${className}`}
    >
      {children}
    </kbd>
  )
}

const KNOWN_SHELLS = ['auto', 'fish', 'bash', 'zsh']

function Select({ label, value, onChange, children, note }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[11px] text-white/60">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-8 w-full rounded-lg border border-white/12 bg-[#17181c] px-2 text-[12px] text-white/85 outline-none transition-colors hover:border-white/20 focus:border-accent/60"
      >
        {children}
      </select>
      {note ? <span className="text-[10.5px] text-white/35">{note}</span> : null}
    </label>
  )
}

function Toggle({ label, note, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl px-3 py-2.5 transition-colors hover:bg-white/[0.04]">
      <span className="min-w-0">
        <span className="block text-[12.5px] text-white/90">{label}</span>
        <span className="block text-[10.5px] leading-relaxed text-white/40">{note}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 shrink-0 accent-[#f2b596]"
      />
    </label>
  )
}

export default function Settings({
  open,
  onClose,
  shortcuts,
  onChange,
  persistNote,
  vaultRoot,
  onChooseVault,
  terminal,
  terminalProfiles = [],
  terminalActive,
  onTerminalChange,
  appearance,
  onAppearanceChange,
}) {
  const [recording, setRecording] = useState(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [customShell, setCustomShell] = useState('')
  const [wantCustom, setWantCustom] = useState(false)
  const panel = useRef(null)

  const shellPref = terminal?.shell || 'auto'
  const profilePref = terminal?.profile || 'auto'
  const otherShell = !KNOWN_SHELLS.includes(shellPref)
  const shellChoice = otherShell || wantCustom ? 'other' : shellPref
  const active = terminalActive
  const effective = active
    ? [
        active.shell?.name || 'shell',
        active.profile?.label || 'Aether',
        active.font?.family ? `${active.font.family} ${active.font.size || ''}`.trim() : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : 'sin datos'

  useEffect(() => {
    if (!wantCustom && otherShell && shellPref !== customShell) setCustomShell(shellPref)
    // Solo sincroniza al abrir o cuando llega un valor externo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shellPref, open])

  const pickShell = (value) => {
    if (value === 'other') {
      setWantCustom(true)
      return
    }
    setWantCustom(false)
    onTerminalChange?.({ ...terminal, shell: value })
  }

  const applyCustomShell = () => {
    const value = customShell.trim()
    onTerminalChange?.({ ...terminal, shell: value || 'auto' })
    if (!value) setWantCustom(false)
  }

  useEffect(() => {
    if (!open) {
      setRecording(null)
      setError('')
    }
  }, [open])

  useEffect(() => {
    if (!saved) return
    const id = window.setTimeout(() => setSaved(false), 1400)
    return () => window.clearTimeout(id)
  }, [saved])

  useEffect(() => {
    if (open) panel.current?.focus()
  }, [open])

  if (!open) return null

  const commit = (actionId, combo) => {
    const issue = validateCombo(actionId, combo, shortcuts)
    if (issue) {
      setError(issue)
      return
    }
    onChange({ ...shortcuts, [actionId]: combo })
    setRecording(null)
    setError('')
    setSaved(true)
  }

  const reset = () => {
    onChange({ ...DEFAULT_SHORTCUTS })
    setRecording(null)
    setError('')
    setSaved(true)
  }

  return (
    <div
      className="fixed inset-0 z-[75] flex items-start justify-center bg-black/55 px-6 py-[6vh] backdrop-blur-[3px]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Configuración"
        className="animate-pop flex max-h-[88vh] w-full max-w-[620px] flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#121316]/95 shadow-2xl shadow-black/60 outline-none backdrop-blur-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Settings2 size={16} className="text-accent" />
            <div>
              <h2 className="font-display text-[14px] font-bold tracking-wide">Configuración</h2>
              <p className="text-[11px] text-white/45">Vault, apariencia, terminal y atajos</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar configuración"
            className="grid h-8 w-8 place-items-center rounded-lg text-white/55 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X size={15} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] px-3 py-2.5">
            <div className="min-w-0">
              <p className="text-[12px] text-white/85">Carpeta del vault</p>
              <p
                className="truncate font-mono text-[10.5px] text-white/40"
                title={vaultRoot?.root || ''}
              >
                {vaultRoot?.root || 'sin configurar'}
              </p>
            </div>
            <button
              onClick={onChooseVault}
              className="shrink-0 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] text-white/70 transition-colors hover:bg-white/[0.08] hover:text-white"
            >
              Cambiar
            </button>
          </div>

          <h3 className="mb-2 mt-5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-white/40">
            Terminal
          </h3>
          <div className="rounded-xl border border-white/[0.07] px-3 py-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label="Shell"
                value={shellChoice}
                onChange={pickShell}
                note={otherShell ? 'Comando con argumentos, p. ej. /usr/bin/fish -l' : undefined}
              >
                <option value="auto">Automático</option>
                <option value="fish">fish</option>
                <option value="bash">bash</option>
                <option value="zsh">zsh</option>
                <option value="other">Otro…</option>
              </Select>

              <Select
                label="Apariencia"
                value={profilePref}
                onChange={(value) => onTerminalChange?.({ ...terminal, profile: value })}
              >
                <option value="auto">Automático</option>
                {terminalProfiles.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.label}
                    {profile.found ? '' : ' (sin configurar)'}
                  </option>
                ))}
                <option value="aether">Aether</option>
              </Select>
            </div>

            {shellChoice === 'other' ? (
              <div className="mt-2 flex gap-2">
                <input
                  value={customShell}
                  onChange={(event) => setCustomShell(event.target.value)}
                  onBlur={applyCustomShell}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') applyCustomShell()
                  }}
                  placeholder="/usr/bin/zsh -l"
                  aria-label="Comando del shell"
                  className="h-8 min-w-0 flex-1 rounded-lg border border-white/12 bg-[#17181c] px-2 font-mono text-[11.5px] text-white/85 outline-none placeholder:text-white/25 focus:border-accent/60"
                />
                <button
                  onClick={applyCustomShell}
                  className="shrink-0 rounded-lg border border-white/12 px-2.5 text-[11px] text-white/70 transition-colors hover:bg-white/[0.08] hover:text-white"
                >
                  Aplicar
                </button>
              </div>
            ) : null}

            <p className="mt-2.5 text-[10.5px] leading-relaxed text-white/40">
              En uso: <span className="text-white/60">{effective}</span>. Se aplica al abrir o
              reiniciar la terminal; las sesiones abiertas conservan su shell.
            </p>
          </div>

          <h3 className="mb-2 mt-5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-white/40">
            Apariencia y rendimiento
          </h3>
          <div className="rounded-xl border border-white/[0.07] py-1">
            <Toggle
              label="Avance automático del carrusel"
              note="Desactivado, las tarjetas solo cambian con flechas, puntos o teclado."
              checked={appearance?.carouselAutoplay === true}
              onChange={(carouselAutoplay) =>
                onAppearanceChange?.({ ...appearance, carouselAutoplay })
              }
            />
            <Toggle
              label="Transparencia y desenfoque"
              note="Al desactivarlo usa fondos opacos y evita los filtros más costosos."
              checked={appearance?.transparency !== false}
              onChange={(transparency) =>
                onAppearanceChange?.({ ...appearance, transparency })
              }
            />
            <Toggle
              label="Modo oscuro en PDFs"
              note="Invierte la página y las miniaturas del visor nativo; también se activa desde el botón del lector."
              checked={appearance?.pdfDark === true}
              onChange={(pdfDark) => onAppearanceChange?.({ ...appearance, pdfDark })}
            />
          </div>

          <div className="mb-3 mt-5 flex items-baseline justify-between">
            <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-white/40">
              Editables
            </h3>
            <button
              onClick={reset}
              className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] text-white/50 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              <RotateCcw size={11} />
              Restablecer
            </button>
          </div>

          <ul className="flex flex-col gap-1">
            {SHORTCUT_ACTIONS.map((action) => {
              const active = recording === action.id
              return (
                <li
                  key={action.id}
                  className="flex items-center justify-between gap-4 rounded-xl px-3 py-2.5 transition-colors hover:bg-white/[0.04]"
                >
                  <div className="min-w-0">
                    <p className="text-[12.5px] text-white/90">{action.label}</p>
                    <p className="text-[10.5px] text-white/40">{action.where}</p>
                  </div>
                  <button
                    onClick={() => {
                      setRecording(active ? null : action.id)
                      setError('')
                    }}
                    onBlur={() => setRecording((id) => (id === action.id ? null : id))}
                    onKeyDown={(e) => {
                      if (!active) return
                      e.preventDefault()
                      e.stopPropagation()
                      if (e.key === 'Escape') {
                        setRecording(null)
                        setError('')
                        return
                      }
                      const combo = comboFromEvent(e)
                      if (!combo) return
                      commit(action.id, combo)
                    }}
                    aria-label={`Cambiar el atajo de ${action.label}`}
                    title={active ? 'Pulsa la combinación; Esc cancela' : 'Clic para cambiar'}
                    className={`shrink-0 rounded-lg transition-colors ${
                      active
                        ? 'ring-1 ring-accent/70'
                        : 'hover:brightness-110 focus-visible:ring-1 focus-visible:ring-accent/60'
                    }`}
                  >
                    {active ? (
                      <span className="inline-flex min-w-[92px] items-center justify-center rounded-md border border-accent/50 bg-accent/10 px-2 py-[5px] text-[11px] font-semibold text-accent">
                        Pulsa una tecla…
                      </span>
                    ) : (
                      <Kbd>{formatCombo(shortcuts[action.id])}</Kbd>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>

          <p className="mt-2 min-h-[16px] px-3 text-[11px] text-red-300/90">{error}</p>

          <h3 className="mb-2 mt-4 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-white/40">
            Fijos
          </h3>
          <ul className="flex flex-col gap-0.5">
            {FIXED_SHORTCUTS.map((item) => (
              <li
                key={item.label}
                className="flex items-center justify-between gap-4 rounded-xl px-3 py-2 text-white/55"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Lock size={10} className="shrink-0 text-white/25" />
                  <div className="min-w-0">
                    <p className="truncate text-[12px]">{item.label}</p>
                    <p className="text-[10.5px] text-white/30">{item.where}</p>
                  </div>
                </div>
                <Kbd className="opacity-70">
                  {Array.isArray(item.keys)
                    ? item.keys.map(formatCombo).join(' / ')
                    : formatCombo(item.keys)}
                </Kbd>
              </li>
            ))}
          </ul>

        </div>

        <div className="flex items-center justify-between gap-3 border-t border-white/[0.08] px-5 py-3 text-[10.5px] text-white/35">
          <span>{persistNote}</span>
          <span
            className={`text-accent transition-opacity duration-300 ${saved ? 'opacity-100' : 'opacity-0'}`}
          >
            Guardado
          </span>
        </div>
      </div>
    </div>
  )
}
