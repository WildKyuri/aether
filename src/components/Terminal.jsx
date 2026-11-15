import { useEffect, useRef } from 'react'
import { Terminal as XTerm } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import {
  getSession,
  resizeSession,
  startSession,
  subscribeExit,
  subscribeSession,
  terminalConfig,
  writeSession,
} from '../lib/terminal'

// Respaldo si foot.ini no existe o Electron no expone la configuración.
const FALLBACK_THEME = {
  background: '#0b0d11',
  foreground: '#e8e3dc',
  cursor: '#f2b596',
  cursorAccent: '#0b0d11',
  selectionBackground: 'rgba(242, 181, 150, 0.26)',
  selectionForeground: '#fffaf5',
  black: '#1b1e24',
  red: '#e07a7a',
  green: '#8fd0a0',
  yellow: '#e0c080',
  blue: '#8ab4e0',
  magenta: '#c79ae0',
  cyan: '#7fd0cf',
  white: '#d8d2c8',
  brightBlack: '#4a4f58',
  brightRed: '#f09a9a',
  brightGreen: '#a8e0b6',
  brightYellow: '#f0d49a',
  brightBlue: '#a6c8f0',
  brightMagenta: '#d8b4f0',
  brightCyan: '#9ae0df',
  brightWhite: '#fbf7f1',
}

const FALLBACK_FONT =
  '"JetBrainsMono Nerd Font", "JetBrains Mono", "FiraCode Nerd Font", "Cascadia Code", monospace'

/*
 * Superficie de xterm sobre una sesión PTY. Fuente, cursor, scrollback y
 * colores salen de foot.ini (los aplica el proceso principal); la paleta de
 * Caelestia llega después por OSC desde config.fish.
 *
 * El proceso no se cierra al desmontar: de eso se encarga quien lo abre
 * (`stopSession`). Aquí solo se conecta la vista, se recupera el búfer y se
 * reenvían las teclas.
 */
export default function Terminal({ session = 'main', cwd, className = '', reset = 0, onExit }) {
  const hostRef = useRef(null)
  const exitRef = useRef(onExit)
  exitRef.current = onExit

  useEffect(() => {
    const host = hostRef.current
    if (!host) return undefined

    let disposed = false
    let teardown = null

    const boot = async () => {
      const config = await terminalConfig()
      if (disposed || !hostRef.current) return

      const font = config?.font
      const term = new XTerm({
        allowProposedApi: false,
        convertEol: false,
        cursorBlink: config?.cursor?.blink ?? false,
        cursorStyle: config?.cursor?.style || 'bar',
        drawBoldTextInBrightColors: config?.boldTextInBright ?? false,
        fontFamily: font?.family ? `"${font.family}", ${FALLBACK_FONT}` : FALLBACK_FONT,
        fontSize: font?.size || 12.5,
        fontWeight: 400,
        fontWeightBold: 700,
        letterSpacing: config?.letterSpacing ?? 0,
        lineHeight: 1.2,
        scrollback: config?.scrollback || 10000,
        theme: config?.theme || FALLBACK_THEME,
      })

      const fit = new FitAddon()
      term.loadAddon(fit)
      term.open(host)

      const safeFit = () => {
        if (!host.clientWidth || !host.clientHeight) return false
        try {
          fit.fit()
          return true
        } catch {
          return false
        }
      }

      safeFit()

      // Búfer primero, sin perder lo que llegue mientras xterm lo escribe.
      let replaying = true
      const pending = []
      const offData = subscribeSession(session, (data) => {
        if (replaying) pending.push(data)
        else term.write(data)
      })

      const flush = () => {
        replaying = false
        for (const chunk of pending.splice(0)) term.write(chunk)
      }

      const snapshot = getSession(session).buffer
      if (snapshot) term.write(snapshot, flush)
      else flush()

      const offExit = subscribeExit(session, (code) => {
        exitRef.current?.(code)
      })

      term.onData((data) => writeSession(session, data))
      term.onBinary((data) => writeSession(session, data))
      term.onResize(({ cols, rows }) => resizeSession(session, cols, rows))

      startSession(session, { cwd, cols: term.cols, rows: term.rows }).then((state) => {
        if (state?.error) term.write(`\r\n\x1b[38;5;203m${state.error}\x1b[0m\r\n`)
      })

      let frame = 0
      const observer = new ResizeObserver(() => {
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(() => {
          if (safeFit()) resizeSession(session, term.cols, term.rows)
        })
      })
      observer.observe(host)

      const focus = () => term.focus()
      host.addEventListener('pointerdown', focus)
      term.focus()

      teardown = () => {
        cancelAnimationFrame(frame)
        observer.disconnect()
        host.removeEventListener('pointerdown', focus)
        offData()
        offExit()
        term.dispose()
      }
    }

    boot()

    return () => {
      disposed = true
      teardown?.()
    }
  }, [session, cwd, reset])

  return (
    <div className={`aether-term ${className}`}>
      <div ref={hostRef} className="h-full w-full" />
    </div>
  )
}
