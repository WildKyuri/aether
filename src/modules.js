import {
  House,
  ListChecks,
  GraduationCap,
  Code2,
  TrendingUp,
  Inbox,
  FolderGit2,
  Wallet,
  BrainCircuit,
  Lightbulb,
  SquareTerminal,
} from 'lucide-react'

// La sección deja de estar en el dock, pero su descriptor y sus rutas se
// conservan para no perder la configuración histórica de Finanzas.
export const financeModule = {
  id: 'finanzas',
  label: 'Finanzas',
  title: 'Finanzas',
  icon: Wallet,
  screen: 'browse',
  folder: '30 Trade',
  pins: ['compras.md'],
  cover: 'finanzas',
  coverPos: '50% 55%',
  palette: ['#151a0b', '#6a7a22', '#c0b040'],
  crumb: ['Finanzas'],
  group: 0,
}

/*
 * Registro de secciones. El dock, el carrusel y las rutas salen de esta lista.
 *
 *  id         identificador y hash de la ruta (#dev)
 *  label      texto del dock
 *  title      título grande del carrusel y del banner
 *  icon       icono de lucide-react
 *  screen     'home' | 'tasks' | 'browse' | 'inbox' | 'note' | 'terminal' | 'git'
 *  folder     carpeta del vault que alimenta la sección (screen: browse)
 *  note       nota concreta que alimenta la sección (screen: note)
 *  pins       notas que se muestran destacadas dentro de la sección
 *  cover      nombre del archivo en _assets/aether/covers (sin extensión)
 *  coverPos   object-position de la portada, para recortes verticales
 *  palette    [base, tono1, tono2] cuando no hay portada
 *  group      0 o 1: grupos separados por una línea en el dock
 */
export const modules = [
  {
    id: 'inicio',
    label: 'Inicio',
    title: 'Inicio',
    icon: House,
    screen: 'home',
    cover: 'inicio',
    coverPos: '50% 55%',
    palette: ['#07161a', '#124a48', '#1c5d6a'],
    crumb: ['Inicio'],
    group: 0,
  },
  {
    id: 'tareas',
    label: 'Tareas',
    title: 'Tareas',
    icon: ListChecks,
    screen: 'tasks',
    note: 'Tareas.md',
    cover: 'tareas',
    coverPos: '50% 45%',
    palette: ['#1a0f0b', '#8a3b22', '#c0603a'],
    crumb: ['Tareas'],
    group: 0,
  },
  {
    id: 'uni',
    label: 'Uni',
    title: 'Uni',
    icon: GraduationCap,
    screen: 'browse',
    folder: '12 Unitec',
    cover: 'uni',
    coverPos: '55% 45%',
    palette: ['#2a1030', '#7a3a8a', '#c06ac0'],
    crumb: ['Uni'],
    group: 0,
  },
  {
    id: 'dev',
    label: 'Dev',
    title: 'Dev',
    icon: Code2,
    screen: 'browse',
    folder: '22 Dev',
    cover: 'dev',
    coverPos: '50% 50%',
    palette: ['#0c1a2a', '#2a5a8a', '#5a9ac0'],
    crumb: ['Dev'],
    group: 0,
  },
  {
    id: 'ventas',
    label: 'Ventas',
    title: 'Ventas',
    icon: TrendingUp,
    screen: 'browse',
    folder: '12 Unitec/Lindsay/ventas y comercializacion',
    cover: 'ventas',
    coverPos: '50% 45%',
    palette: ['#161026', '#5a3a9a', '#a06ad0'],
    crumb: ['Ventas'],
    group: 0,
  },
  {
    id: 'bandeja',
    label: 'Bandeja',
    title: 'Bandeja',
    icon: Inbox,
    screen: 'inbox',
    cover: 'bandeja',
    coverPos: '60% 78%',
    palette: ['#0a1a2a', '#1e6aa0', '#5fb8d8'],
    crumb: ['Bandeja'],
    group: 0,
  },
  {
    id: 'git',
    label: 'Git',
    title: 'Git Workspace',
    icon: FolderGit2,
    screen: 'git',
    cover: 'Github',
    coverPos: '50% 55%',
    palette: ['#0b1416', '#1d5960', '#55a9a8'],
    crumb: ['Git Workspace'],
    group: 0,
  },
  {
    id: 'terminal',
    label: 'Terminal',
    title: 'Terminal',
    icon: SquareTerminal,
    screen: 'terminal',
    palette: ['#0a0c10', '#243040', '#5a7a90'],
    crumb: ['Terminal'],
    group: 1,
  },
  {
    id: 'ia',
    label: 'La IA',
    title: 'La IA',
    icon: BrainCircuit,
    screen: 'browse',
    folder: '22 Dev/1 Projects/05 Manual del Agente',
    cover: 'ia',
    coverPos: '50% 50%',
    palette: ['#0b1720', '#1a6a7a', '#40c0c0'],
    crumb: ['La IA'],
    group: 1,
  },
  {
    id: 'aprendido',
    label: 'Aprendido',
    title: 'Aprendido',
    icon: Lightbulb,
    screen: 'note',
    note: '13 Limbo/Temporales/Lista de aprendizajes.md',
    cover: 'aprendido',
    coverPos: '50% 50%',
    palette: ['#1a1408', '#8a6a1a', '#e0c060'],
    crumb: ['Aprendido'],
    group: 1,
  },
]

export const getModule = (id) => modules.find((m) => m.id === id) ?? modules[0]

// Carpetas de la raíz del vault que no van al carrusel.
export const CAROUSEL_FOLDER_EXCLUDES = new Set(['99 Meta', 'Blackboard', 'Excalidraw', '40 Menus'])

// Portadas existentes que se reutilizan para una carpeta del vault.
export const FOLDER_COVER = {
  '12 Unitec': 'uni',
  '22 Dev': 'dev',
  '30 Trade': 'finanzas',
}

// Una carpeta entra al carrusel si empieza por su número de orden.
export const isCarouselFolder = (name = '') =>
  /^\d{2}\s+\S/.test(name) && !CAROUSEL_FOLDER_EXCLUDES.has(name)

// Módulo del dock que corresponde a una carpeta de la raíz, si existe.
export const moduleForFolder = (top = '') => modules.find((m) => m.folder === top) ?? null

function hslHex(h, s, l) {
  s /= 100
  l /= 100
  const k = (n) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  const hex = (x) => Math.round(255 * x).toString(16).padStart(2, '0')
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`
}

// Paleta estable por nombre de carpeta, para las carpetas sin portada.
export function folderPalette(name = '') {
  const seed = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0)
  const hue = seed % 360
  return [hslHex(hue, 42, 6), hslHex(hue, 52, 25), hslHex(hue, 58, 41)]
}

// Secciones del dock; el carrusel ya no sale de aquí.
export const carouselModules = modules.filter((m) => m.id !== 'inicio')

// El dock agrupa por `group`.
export const dockGroups = [0, 1].map((g) => modules.filter((m) => m.group === g))

// Atajo de una sección del dock: Ctrl+1…9 y Ctrl+0 para la décima.
export const dockCombo = (index) => `Ctrl+${(index + 1) % 10}`

export const sectionsForOverview = modules
  .filter((m) => m.folder)
  .map((m) => ({ id: m.id, path: m.folder }))

// Sección a la que pertenece una nota, para encender el dock y las migas.
export function moduleForNote(rel = '') {
  const path = String(rel)
  let best = null
  for (const m of modules) {
    if (m.folder && (path === m.folder || path.startsWith(`${m.folder}/`))) {
      if (!best || m.folder.length > best.folder.length) best = m
    }
  }
  if (best) return best
  const learned = modules.find((m) => m.note === path)
  if (learned) return learned
  const pinned = modules.find((m) => m.pins?.includes(path))
  if (pinned) return pinned
  return getModule('bandeja')
}
