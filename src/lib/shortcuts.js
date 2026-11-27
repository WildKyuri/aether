// Registro único de atajos. La interfaz compara contra estas combinaciones y
// el menú de configuración las reescribe; lo guardado vive en ~/.config/aether.json.

export const SHORTCUT_ACTIONS = [
  {
    id: 'search',
    label: 'Buscar en el vault',
    where: 'Global',
    def: 'Ctrl+K',
    scope: 'global',
  },
  {
    id: 'searchAlt',
    label: 'Buscar sin modificador',
    where: 'Global, fuera de un campo',
    def: '/',
    scope: 'global',
  },
  {
    id: 'commandPalette',
    label: 'Abrir la paleta de comandos',
    where: 'Global',
    def: 'Ctrl+P',
    scope: 'global',
  },
  {
    id: 'gitWorkspace',
    label: 'Abrir Git Workspace',
    where: 'Global',
    def: 'Ctrl+Shift+G',
    scope: 'global',
  },
  {
    id: 'navBack',
    label: 'Volver a la pantalla anterior',
    where: 'Global, fuera de un campo',
    def: 'Alt+ArrowLeft',
    scope: 'global',
  },
  {
    id: 'navForward',
    label: 'Avanzar a la pantalla siguiente',
    where: 'Global, fuera de un campo',
    def: 'Alt+ArrowRight',
    scope: 'global',
  },
  {
    id: 'historyBack',
    label: 'Nota anterior del historial',
    where: 'Global, fuera de un campo',
    def: 'Ctrl+ArrowLeft',
    scope: 'global',
  },
  {
    id: 'historyForward',
    label: 'Nota siguiente del historial',
    where: 'Global, fuera de un campo',
    def: 'Ctrl+ArrowRight',
    scope: 'global',
  },
  {
    id: 'prevCard',
    label: 'Tarjeta anterior',
    where: 'Inicio',
    def: 'ArrowLeft',
    scope: 'home',
  },
  {
    id: 'nextCard',
    label: 'Tarjeta siguiente',
    where: 'Inicio',
    def: 'ArrowRight',
    scope: 'home',
  },
  {
    id: 'openCard',
    label: 'Abrir la tarjeta activa',
    where: 'Inicio',
    def: 'Enter',
    scope: 'home',
  },
  {
    id: 'splitView',
    label: 'Elegir o reemplazar la segunda nota',
    where: 'Dentro de una nota',
    def: 'Ctrl+T',
    scope: 'note',
  },
  {
    id: 'findInNote',
    label: 'Buscar texto dentro de la nota',
    where: 'Dentro de una nota',
    def: 'Ctrl+F',
    scope: 'note',
  },
  {
    id: 'focusMode',
    label: 'Entrar o salir del modo Focus',
    where: 'Dentro de una nota',
    def: 'Ctrl+Shift+F',
    scope: 'note',
  },
  {
    id: 'presentationMode',
    label: 'Presentar la nota como diapositivas',
    where: 'Dentro de una nota',
    def: 'Ctrl+Alt+P',
    scope: 'note',
  },
  {
    id: 'noteTerminal',
    label: 'Abrir o cerrar la terminal de la nota',
    where: 'Dentro de una nota',
    def: 'Ctrl+Shift+T',
    scope: 'note',
  },
]

// Teclas que no se pueden reasignar: son parte del control o del sistema.
export const FIXED_SHORTCUTS = [
  { label: 'Cerrar búsqueda, volver atrás, cerrar configuración', where: 'Global', keys: 'Escape' },
  { label: 'Abrir o cerrar configuración', where: 'Global', keys: 'Ctrl+,' },
  { label: 'Ir a la sección del dock (1–9, 0)', where: 'Global', keys: ['Ctrl+1', '…', 'Ctrl+0'] },
  { label: 'Mover el cursor por los resultados', where: 'Búsqueda', keys: ['ArrowUp', 'ArrowDown'] },
  { label: 'Cambiar entre Notas, Rutas, Texto y Reemplazar', where: 'Búsqueda', keys: 'Tab' },
  { label: 'Abrir el resultado seleccionado', where: 'Búsqueda', keys: 'Enter' },
  { label: 'Cambiar de panel en la pantalla dividida', where: 'Nota dividida', keys: ['s h', 's l'] },
  { label: 'Cerrar el panel activo de la pantalla dividida', where: 'Nota dividida', keys: 'Ctrl+W' },
  { label: 'Añadir tarea o guardar la edición', where: 'Tareas', keys: 'Enter' },
  { label: 'Cancelar la edición de una tarea', where: 'Tareas', keys: 'Escape' },
  { label: 'DevTools', where: 'Solo con npm run dev', keys: 'F12' },
]

export const DEFAULT_SHORTCUTS = Object.fromEntries(
  SHORTCUT_ACTIONS.map((a) => [a.id, a.def]),
)

const NAMED_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Escape',
  'Enter',
  'Tab',
  'Backspace',
  'Delete',
  'Space',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Insert',
  ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`),
])

const MODIFIERS = new Set(['Control', 'Shift', 'Alt', 'Meta', 'CapsLock', 'Dead'])

const KEY_LABEL = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Escape: 'Esc',
  Space: 'Espacio',
  Backspace: 'Retroceso',
  Delete: 'Supr',
}

const RESERVED = new Set(['Escape', 'Tab', 'Ctrl+,', 'Meta+,', 'F12'])

// Teclas sueltas que no escriben: se aceptan sin modificador.
const BARE_OK = new Set(['/', '?', '.', ',', ';', ':', '-', '=', '[', ']', '\\', '`'])

function canonicalKey(key) {
  if (!key) return null
  if (key === ' ' || key === 'Spacebar') return 'Space'
  if (key === 'Esc') return 'Escape'
  if (key.length === 1) {
    const up = key.toUpperCase()
    return up === key.toLowerCase() ? key : up
  }
  return key
}

export function comboFromEvent(event) {
  const key = canonicalKey(event.key)
  if (!key || MODIFIERS.has(key)) return null
  const parts = []
  if (event.ctrlKey) parts.push('Ctrl')
  if (event.altKey) parts.push('Alt')
  if (event.shiftKey) parts.push('Shift')
  if (event.metaKey) parts.push('Meta')
  parts.push(key)
  return parts.join('+')
}

export function comboParts(combo = '') {
  const parts = String(combo).split('+')
  const key = parts.pop() || ''
  const mods = { ctrl: false, alt: false, shift: false, meta: false }
  for (const part of parts) {
    if (part === 'Ctrl') mods.ctrl = true
    else if (part === 'Alt') mods.alt = true
    else if (part === 'Shift') mods.shift = true
    else if (part === 'Meta') mods.meta = true
  }
  return { mods, key }
}

export function matches(event, combo) {
  if (!combo) return false
  const { mods, key } = comboParts(combo)
  if (canonicalKey(event.key) !== key) return false
  // Ctrl vale también como Cmd en Mac; si el atajo pide Meta, se exige Meta.
  if (mods.ctrl) {
    if (!event.ctrlKey && !event.metaKey) return false
  } else if (event.ctrlKey || event.metaKey) {
    return false
  }
  if (mods.meta && !event.metaKey) return false
  return !!event.altKey === mods.alt && !!event.shiftKey === mods.shift
}

export function formatCombo(combo) {
  if (!combo) return '—'
  const { mods, key } = comboParts(combo)
  const parts = []
  if (mods.ctrl) parts.push('Ctrl')
  if (mods.alt) parts.push('Alt')
  if (mods.shift) parts.push('Shift')
  if (mods.meta) parts.push('Meta')
  parts.push(KEY_LABEL[key] || key)
  return parts.join(' + ')
}

export function resolveShortcuts(stored) {
  const next = { ...DEFAULT_SHORTCUTS }
  if (!stored || typeof stored !== 'object') return next
  for (const action of SHORTCUT_ACTIONS) {
    const value = stored[action.id]
    if (typeof value === 'string' && value.trim()) next[action.id] = value.trim()
  }
  return next
}

export function validateCombo(actionId, combo, shortcuts) {
  const action = SHORTCUT_ACTIONS.find((a) => a.id === actionId)
  if (!action) return 'Acción desconocida.'
  const { mods, key } = comboParts(combo)
  if (!key) return 'Esa combinación no sirve.'
  if (!NAMED_KEYS.has(key) && key.length !== 1) return 'Esa tecla no se puede usar.'
  if (RESERVED.has(combo)) return 'Esa combinación está fija en la app.'
  if (key === 'Escape' || key === 'Tab') return 'Esa tecla está fija en la app.'
  if (/^(Ctrl|Meta)\+\d$/.test(combo)) return 'Los números con Ctrl están fijos para el dock.'

  const hasMod = mods.ctrl || mods.alt || mods.shift || mods.meta
  if (!hasMod && !BARE_OK.has(key) && !/^F\d{1,2}$/.test(key)) {
    if (action.scope === 'global') return 'Para un atajo global hace falta Ctrl, Alt o Meta.'
    if (action.scope === 'note') return 'Para este atajo hace falta Ctrl, Alt o Meta.'
    if (/^[A-Za-z0-9]$/.test(key)) return 'Una letra o número suelto se pulsaría sin querer.'
  }

  for (const other of SHORTCUT_ACTIONS) {
    if (other.id === actionId) continue
    if (shortcuts[other.id] === combo) return `Ya lo usa «${other.label}».`
  }
  for (const fixed of FIXED_SHORTCUTS) {
    const fixedKeys = Array.isArray(fixed.keys) ? fixed.keys : [fixed.keys]
    if (fixedKeys.includes(combo)) return 'Esa combinación está fija en la app.'
  }
  return null
}
