/*
 * Configuración de la terminal integrada.
 *
 * Hereda shell y apariencia del emulador que el usuario ya usa: foot, kitty,
 * alacritty o ghostty. El archivo se lee en cada apertura de sesión, así que un
 * cambio en el foot.ini/kitty.conf se nota al reiniciar la terminal.
 *
 * La paleta que realmente se ve en fish/zsh no sale de aquí: esos shells
 * mandan OSC 4/10/11 al arrancar (Caelestia lo hace desde sequences.txt) y
 * xterm.js los aplica. Esto solo define el punto de partida y lo que se ve
 * antes del primer prompt.
 */
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const HOME = os.homedir()

const XTERM_NAMES = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white']

const PROFILES = [
  { id: 'foot', label: 'foot', file: path.join(HOME, '.config', 'foot', 'foot.ini') },
  { id: 'kitty', label: 'kitty', file: path.join(HOME, '.config', 'kitty', 'kitty.conf') },
  {
    id: 'alacritty',
    label: 'alacritty',
    file: path.join(HOME, '.config', 'alacritty', 'alacritty.toml'),
  },
  { id: 'ghostty', label: 'ghostty', file: path.join(HOME, '.config', 'ghostty', 'config') },
]

// Tema propio de Aether, para quien no tiene (o no quiere) el de su terminal.
const AETHER = {
  background: '#0b0d11',
  foreground: '#e8e3dc',
  cursor: '#f2b596',
  cursorAccent: '#0b0d11',
  selectionBackground: 'rgba(242, 181, 150, 0.26)',
  selectionForeground: '#fffaf5',
  palette: [
    '#1b1e24', '#e07a7a', '#8fd0a0', '#e0c080', '#8ab4e0', '#c79ae0', '#7fd0cf', '#d8d2c8',
    '#4a4f58', '#f09a9a', '#a8e0b6', '#f0d49a', '#a6c8f0', '#d8b4f0', '#9ae0df', '#fbf7f1',
  ],
}

// Valores por defecto de foot 1.28 (man foot.ini(5)).
const FOOT = {
  background: '#242424',
  foreground: '#ffffff',
  cursor: null,
  cursorAccent: null,
  selectionBackground: null,
  selectionForeground: null,
  palette: [
    '#242424', '#f62b5a', '#47b413', '#e3c401', '#24acd4', '#f2affd', '#13c299', '#e6e6e6',
    '#616161', '#ff4d51', '#35d450', '#e9e836', '#5dc5f8', '#feabf2', '#24dfc4', '#ffffff',
  ],
}

// Valores por defecto de kitty (colores documentados del emulador).
const KITTY = {
  background: '#000000',
  foreground: '#ffffff',
  cursor: null,
  cursorAccent: null,
  selectionBackground: null,
  selectionForeground: null,
  palette: [
    '#000000', '#cc0403', '#19cb00', '#cecb00', '#0d73cc', '#cb1ed1', '#0dcdcd', '#dddddd',
    '#767676', '#f2201f', '#23fd00', '#ffef00', '#1a8fff', '#fd28ff', '#14ffff', '#ffffff',
  ],
}

// Alacritty no publica una paleta de referencia; se usa la de kitty y el
// usuario la sobreescribe en su alacritty.toml.
const ALACRITTY = { ...KITTY, background: '#000000', foreground: '#ffffff' }

// Tema oscuro por defecto de ghostty (One Dark).
const GHOSTTY = {
  background: '#282c34',
  foreground: '#ffffff',
  cursor: null,
  cursorAccent: null,
  selectionBackground: null,
  selectionForeground: null,
  palette: [
    '#282c34', '#e06c75', '#98c379', '#e5c07b', '#61afef', '#c678dd', '#56b6c2', '#abb2bf',
    '#5c6370', '#e06c75', '#98c379', '#e5c07b', '#61afef', '#c678dd', '#56b6c2', '#ffffff',
  ],
}

const hex6 = (value, fallback) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(value ?? '').trim())
  return m ? `#${m[1].toLowerCase()}` : fallback
}

const unquote = (value) => {
  const text = String(value ?? '').trim()
  if (
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith("'") && text.endsWith("'"))
  ) {
    return text.slice(1, -1)
  }
  return text
}

const onOff = (value, fallback) => {
  if (value == null) return fallback
  return /^(yes|true|1|on)$/i.test(String(value).trim())
}

const clamp = (value, min, max, fallback) => {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, Math.round(n)))
}

function themeFrom(colors) {
  const theme = {
    background: colors.background,
    foreground: colors.foreground,
    cursor: colors.cursor || colors.foreground,
    cursorAccent: colors.cursorAccent || colors.background,
    // Sin color propio, xterm usa su selección translúcida por defecto; poner
    // el color de texto dejaría bloques sólidos al seleccionar.
    selectionBackground: colors.selectionBackground || 'rgba(255, 255, 255, 0.28)',
  }
  if (colors.selectionForeground) theme.selectionForeground = colors.selectionForeground
  colors.palette.forEach((color, i) => {
    const name = XTERM_NAMES[i % 8]
    theme[i < 8 ? name : `bright${name[0].toUpperCase()}${name.slice(1)}`] = color
  })
  return theme
}

const cursorStyle = (value, fallback = 'bar') => {
  const style = String(value || fallback).toLowerCase()
  if (style === 'beam' || style === 'bar') return 'bar'
  if (style === 'underline') return 'underline'
  return 'block'
}

/* ------------------------------- foot ------------------------------- */

// INI mínimo de foot: secciones, clave=valor y comentarios con `#`.
function parseIni(text) {
  const out = { main: {} }
  let section = 'main'
  for (const raw of String(text).split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const head = /^\[([^\]]+)\]$/.exec(line)
    if (head) {
      section = head[1].trim()
      out[section] = out[section] || {}
      continue
    }
    const at = line.indexOf('=')
    if (at < 0) continue
    out[section][line.slice(0, at).trim()] = unquote(line.slice(at + 1))
  }
  return out
}

// "JetBrains Mono Nerd Font:size=12" → { family, size }
function footFont(value) {
  if (!value) return null
  const [familyPart, ...options] = String(value).split(':')
  const family = familyPart.trim()
  if (!family) return null
  let size = null
  for (const option of options) {
    const m = /^size=([\d.]+)$/i.exec(option.trim())
    if (m) size = Number(m[1])
  }
  return { family, size: Number.isFinite(size) && size > 0 ? size : null }
}

function parseFoot(text) {
  const ini = parseIni(text)
  const colors = { ...FOOT, ...(ini.colors || {}), ...(ini['colors-dark'] || {}) }
  const palette = FOOT.palette.slice()
  Object.assign(palette, {
    0: hex6(colors.regular0, palette[0]),
    1: hex6(colors.regular1, palette[1]),
    2: hex6(colors.regular2, palette[2]),
    3: hex6(colors.regular3, palette[3]),
    4: hex6(colors.regular4, palette[4]),
    5: hex6(colors.regular5, palette[5]),
    6: hex6(colors.regular6, palette[6]),
    7: hex6(colors.regular7, palette[7]),
    8: hex6(colors.bright0, palette[8]),
    9: hex6(colors.bright1, palette[9]),
    10: hex6(colors.bright2, palette[10]),
    11: hex6(colors.bright3, palette[11]),
    12: hex6(colors.bright4, palette[12]),
    13: hex6(colors.bright5, palette[13]),
    14: hex6(colors.bright6, palette[14]),
    15: hex6(colors.bright7, palette[15]),
  })
  return {
    shell: ini.main.shell || null,
    font: footFont(ini.main.font),
    letterSpacing: Number(ini.main['letter-spacing'] ?? 0) || 0,
    cursor: {
      style: cursorStyle(ini.cursor?.style, 'bar'),
      blink: onOff(ini.cursor?.blink, false),
    },
    scrollback: clamp(ini.scrollback?.lines ?? 10000, 100, 100000, 10000),
    boldTextInBright: onOff(ini.main['bold-text-in-bright'], false),
    colors: {
      ...colors,
      background: hex6(colors.background, FOOT.background),
      foreground: hex6(colors.foreground, FOOT.foreground),
      cursor: hex6(colors.cursor, null),
      cursorAccent: hex6(colors['cursor-accent'], null),
      selectionBackground: hex6(colors['selection-background'], null),
      selectionForeground: hex6(colors['selection-foreground'], null),
      palette,
    },
  }
}

/* ------------------------------- kitty ------------------------------ */

// kitty.conf: `clave valor1 valor2`, comentarios con `#`.
function parseKitty(text) {
  const values = {}
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const at = line.search(/\s/)
    if (at < 0) continue
    values[line.slice(0, at)] = unquote(line.slice(at + 1))
  }
  const num = (key, fallback) => {
    const n = Number(values[key])
    return Number.isFinite(n) ? n : fallback
  }
  const palette = KITTY.palette.map((color, i) => hex6(values[`color${i}`], color))
  return {
    shell: values.shell || null,
    font: values.font_family
      ? { family: values.font_family, size: num('font_size', 11) }
      : null,
    letterSpacing: num('letter_spacing', 0),
    cursor: {
      style: cursorStyle(values.cursor_shape, 'block'),
      blink: num('cursor_blink_interval', 0) > 0,
    },
    scrollback: clamp(values.scrollback_lines, 100, 100000, 10000),
    boldTextInBright: true,
    colors: {
      background: hex6(values.background, KITTY.background),
      foreground: hex6(values.foreground, KITTY.foreground),
      cursor: hex6(values.cursor, null),
      cursorAccent: hex6(values.cursor_text_color, null),
      selectionBackground: hex6(values.selection_background, null),
      selectionForeground: hex6(values.selection_foreground, null),
      palette,
    },
  }
}

/* ---------------------------- alacritty ----------------------------- */

// TOML mínimo: secciones, clave = valor y tablas en línea para el cursor.
function parseAlacritty(text) {
  const flat = {}
  let section = ''
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const head = /^\[([^\]]+)\]$/.exec(line)
    if (head) {
      section = head[1].trim()
      continue
    }
    const at = line.indexOf('=')
    if (at < 0) continue
    const key = `${section}.${line.slice(0, at).trim()}`
    flat[key] = unquote(line.slice(at + 1))
  }
  const num = (key, fallback) => {
    const n = Number(flat[key])
    return Number.isFinite(n) ? n : fallback
  }
  const palette = KITTY.palette.slice()
  for (let i = 0; i < 8; i += 1) {
    palette[i] = hex6(flat[`colors.normal.${XTERM_NAMES[i]}`], palette[i])
    palette[i + 8] = hex6(flat[`colors.bright.${XTERM_NAMES[i]}`], palette[i + 8])
  }
  const style =
    flat['cursor.style.shape'] || flat['cursor.style'] || flat['cursor.shape'] || ''
  const shape = /shape\s*=\s*"?([a-z]+)"?/i.exec(style)?.[1] || style
  const blinking =
    flat['cursor.style.blinking'] || flat['cursor.blinking'] || flat['cursor.blink'] || ''
  const blinkText = /blinking\s*=\s*"?([a-z]+)"?/i.exec(blinking)?.[1] || blinking
  const shellArgs = [...String(flat['terminal.shell.args'] || '').matchAll(/"([^"]*)"/g)].map(
    (m) => m[1],
  )
  return {
    shell: flat['terminal.shell.program']
      ? [flat['terminal.shell.program'], ...shellArgs].join(' ')
      : null,
    font: flat['font.normal.family']
      ? { family: flat['font.normal.family'], size: num('font.size', 11) }
      : null,
    letterSpacing: 0,
    cursor: {
      style: cursorStyle(shape, 'block'),
      blink: /^(on|true|yes|always)$/i.test(blinkText || ''),
    },
    scrollback: clamp(flat['scrolling.history'], 100, 100000, 10000),
    boldTextInBright: true,
    colors: {
      background: hex6(flat['colors.primary.background'], ALACRITTY.background),
      foreground: hex6(flat['colors.primary.foreground'], ALACRITTY.foreground),
      cursor: hex6(flat['colors.cursor.cursor'], null),
      cursorAccent: hex6(flat['colors.cursor.text'], null),
      selectionBackground: hex6(flat['colors.selection.background'], null),
      selectionForeground: hex6(flat['colors.selection.text'], null),
      palette,
    },
  }
}

/* ----------------------------- ghostty ------------------------------ */

// ghostty config: `clave = valor`; `palette = 0=#rrggbb` se repite.
function parseGhostty(text) {
  const values = {}
  const palette = GHOSTTY.palette.slice()
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const at = line.indexOf('=')
    if (at < 0) continue
    const key = line.slice(0, at).trim()
    const value = unquote(line.slice(at + 1))
    if (key === 'palette') {
      const m = /^(\d+)\s*=\s*(#[0-9a-f]{6})$/i.exec(value)
      if (m && Number(m[1]) < 16) palette[Number(m[1])] = m[2].toLowerCase()
      continue
    }
    values[key] = value
  }
  const num = (key, fallback) => {
    const n = Number(values[key])
    return Number.isFinite(n) ? n : fallback
  }
  return {
    shell: values.command || null,
    font: values['font-family']
      ? { family: values['font-family'], size: num('font-size', 12) }
      : null,
    letterSpacing: num('adjust-cell-width', 0),
    cursor: {
      style: cursorStyle(values['cursor-style'], 'block'),
      blink: onOff(values['cursor-style-blink'], false),
    },
    scrollback: 10000,
    boldTextInBright: true,
    colors: {
      background: hex6(values.background, GHOSTTY.background),
      foreground: hex6(values.foreground, GHOSTTY.foreground),
      cursor: hex6(values['cursor-color'], null),
      cursorAccent: hex6(values['cursor-text'], null),
      selectionBackground: hex6(values['selection-background'], null),
      selectionForeground: hex6(values['selection-foreground'], null),
      palette,
    },
  }
}

const PARSERS = {
  foot: parseFoot,
  kitty: parseKitty,
  alacritty: parseAlacritty,
  ghostty: parseGhostty,
}

function profileSettings(id) {
  const meta = PROFILES.find((profile) => profile.id === id)
  if (!meta) return null
  let text
  try {
    text = fs.readFileSync(meta.file, 'utf8')
  } catch {
    return null
  }
  try {
    return { ...PARSERS[id](text), id, label: meta.label, file: meta.file, found: true }
  } catch (error) {
    console.error(`No se pudo leer ${meta.file}:`, error.message)
    return null
  }
}

function aetherSettings() {
  return {
    id: 'aether',
    label: 'Aether',
    file: null,
    found: true,
    shell: null,
    font: null,
    letterSpacing: 0,
    cursor: { style: 'bar', blink: false },
    scrollback: 10000,
    boldTextInBright: false,
    colors: AETHER,
  }
}

function which(command) {
  for (const dir of String(process.env.PATH || '').split(path.delimiter)) {
    if (!dir) continue
    const full = path.join(dir, command)
    try {
      fs.accessSync(full, fs.constants.X_OK)
      return full
    } catch {
      /* sigue buscando */
    }
  }
  return null
}

// Orden: AETHER_SHELL, valor explícito, shell del perfil, $SHELL, fish, bash.
function resolveShell(explicit, profileShell) {
  const requested = explicit && explicit !== 'auto' ? explicit : null
  const candidates = [process.env.AETHER_SHELL, requested, profileShell, process.env.SHELL, 'fish', 'bash']
  for (const raw of candidates) {
    if (!raw) continue
    const parts = String(raw).trim().split(/\s+/).filter(Boolean)
    if (!parts.length) continue
    const command = path.isAbsolute(parts[0]) ? parts[0] : which(parts[0])
    if (!command) continue
    try {
      fs.accessSync(command, fs.constants.X_OK)
    } catch {
      continue
    }
    return {
      command,
      args: parts.slice(1),
      name: path.basename(command),
      requested: requested || 'auto',
      fallback: !!(requested && path.basename(requested.split(/\s+/)[0]) !== path.basename(command)),
    }
  }
  return { command: '/bin/bash', args: [], name: 'bash', requested: requested || 'auto', fallback: !!requested }
}

/*
 * prefs: { shell, profile } tal como se guardan en ~/.config/aether.json.
 *   shell   'auto' | 'fish' | 'bash' | 'zsh' | comando con argumentos
 *   profile 'auto' | 'foot' | 'kitty' | 'alacritty' | 'ghostty' | 'aether'
 */
function terminalSettings(prefs = {}) {
  const available = PROFILES.map((profile) => ({
    id: profile.id,
    label: profile.label,
    file: profile.file,
    found: fs.existsSync(profile.file),
  }))
  const wanted = prefs.profile && prefs.profile !== 'auto' ? prefs.profile : null
  let id = wanted
  if (!id) id = available.find((profile) => profile.found)?.id || 'aether'
  if (id !== 'aether' && !available.some((profile) => profile.id === id)) id = 'aether'

  const profile = (id === 'aether' ? aetherSettings() : profileSettings(id)) || aetherSettings()
  const shell = resolveShell(prefs.shell, profile.shell)

  return {
    shell,
    profile: {
      id: profile.id,
      label: profile.label,
      file: profile.file,
      found: profile.found,
    },
    profiles: available,
    font: profile.font,
    letterSpacing: profile.letterSpacing ?? 0,
    cursor: profile.cursor,
    scrollback: profile.scrollback,
    boldTextInBright: profile.boldTextInBright,
    theme: themeFrom(profile.colors),
  }
}

module.exports = { terminalSettings, PROFILES }
