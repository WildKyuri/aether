import { useState } from "react";
import {
  Command,
  ListChecks,
  Maximize2,
  Minimize2,
  RotateCw,
  Search,
  Settings,
} from "lucide-react";
import { useNow } from "../lib/useNow";
import { fmtTime, headerDate } from "../lib/date";

export default function Header({
  crumbs,
  onNavigate,
  onSearch,
  onCommands,
  onSettings,
  onRefresh,
  showFocus = false,
  focus = false,
  focusCombo = "Ctrl + Shift + F",
  onToggleFocus,
}) {
  const now = useNow(1000);
  const [spinning, setSpinning] = useState(false);

  const refresh = () => {
    setSpinning(true);
    onRefresh?.();
    window.setTimeout(() => setSpinning(false), 650);
  };

  return (
    <header className="relative z-20 flex shrink-0 items-center justify-between px-[5.5%] pb-3 pt-5">
      <nav className="flex min-w-0 items-center gap-2 text-[13px]">
        <button
          onClick={() => onNavigate("inicio")}
          aria-label="Inicio"
          title="Inicio"
          className="shrink-0 rounded-lg transition-transform hover:scale-105"
        >
          <img
            src="./aether-icon.png"
            alt="Aether"
            className="h-12 w-12 [image-rendering:pixelated]"
          />
        </button>
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <span
              key={`${c.label}-${i}`}
              className="flex min-w-0 items-center gap-2"
            >
              <span className="text-white/25">/</span>
              {c.to && !last ? (
                <button
                  onClick={() => onNavigate(c.to)}
                  className="truncate text-white/55 transition-colors hover:text-white"
                >
                  {c.label}
                </button>
              ) : (
                <span
                  className={`truncate ${last ? "text-white/90" : "text-white/55"}`}
                >
                  {c.label}
                </span>
              )}
            </span>
          );
        })}
      </nav>

      <div className="flex shrink-0 items-center gap-2.5">
        <button
          onClick={onSearch}
          aria-label="Buscar en el vault"
          title="Buscar en el vault (Ctrl K)"
          className="glass grid h-8 w-8 place-items-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white"
        >
          <Search size={14} />
        </button>

        <button
          onClick={onCommands}
          aria-label="Paleta de comandos"
          title="Paleta de comandos (Ctrl P)"
          className="glass grid h-8 w-8 place-items-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white"
        >
          <Command size={14} />
        </button>

        {showFocus && (
          <button
            onClick={onToggleFocus}
            aria-label={focus ? "Salir del modo Focus" : "Entrar al modo Focus"}
            title={`${focus ? "Salir del" : "Entrar al"} modo Focus (${focusCombo})`}
            className="glass grid h-8 w-8 place-items-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            {focus ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        )}

        <div className="mx-1 text-right leading-tight">
          <div className="num font-display text-[27px] font-extrabold leading-none tracking-[-0.03em]">
            {fmtTime(now)}
          </div>
          <div className="mt-0.5 hidden text-[11px] text-white/50 min-[1150px]:block">
            {headerDate(now)}
          </div>
        </div>

        <button
          onClick={() => onNavigate("tareas")}
          className="glass flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11.5px] font-semibold text-white/85 transition-colors hover:bg-white/10"
        >
          <ListChecks size={13} className="text-accent" />
          <span className="hidden min-[1080px]:inline">Tareas de hoy</span>
        </button>

        <button
          onClick={refresh}
          aria-label="Recargar el vault"
          title="Volver a leer el vault"
          className="glass grid h-8 w-8 place-items-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white"
        >
          <RotateCw size={14} className={spinning ? "animate-spin" : ""} />
        </button>

        <button
          onClick={onSettings}
          aria-label="Configuración"
          title="Configuración (Ctrl+,)"
          className="glass grid h-8 w-8 place-items-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white"
        >
          <Settings size={14} />
        </button>
      </div>
    </header>
  );
}
