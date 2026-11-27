// Manuales de Aether. No son notas del vault: viven en `manuals` de
// ~/.config/aether.json y se editan desde la sección Manuales del dock.
// Los textos usan Markdown y se renderizan con el mismo motor que las notas.

const SEEDED_AT = Date.parse('2026-11-26T12:00:00Z')
export const MANUALS_VERSION = 3

const keycap = (value) => `{{key:${value}}}`
const combo = (...keys) => keys.map(keycap).join(' + ')

function shortcutManual(id, title, intro, sections) {
  const body = [
    intro,
    '',
    '> Las teclas conservan el formato visual de los cheatsheets de Eww, adaptado a Aether.',
    '',
  ]
  for (const [section, rows] of sections) {
    body.push(`## ${section}`, '', '| Teclas | Acción |', '| --- | --- |')
    for (const [keys, description] of rows) {
      body.push(`| ${combo(...keys)} | ${description} |`)
    }
    body.push('')
  }
  return {
    id,
    title,
    createdAt: SEEDED_AT,
    updatedAt: SEEDED_AT,
    body: body.join('\n').trim(),
  }
}

function referenceManual(id, title, intro, sections) {
  const body = [intro, '']
  for (const [section, rows] of sections) {
    body.push(`## ${section}`, '', '| Referencia | Uso |', '| --- | --- |')
    for (const [reference, description] of rows) {
      body.push(`| \`${reference}\` | ${description} |`)
    }
    body.push('')
  }
  return {
    id,
    title,
    createdAt: SEEDED_AT,
    updatedAt: SEEDED_AT,
    body: body.join('\n').trim(),
  }
}

export const EWW_MANUALS = [
  shortcutManual(
    'eww-workspace',
    'Atajos del workspace',
    'Conversión del cheatsheet **Workspace** de Eww: Hyprland, ventanas, workspaces, utilidades y aplicaciones.',
    [
      ['Shell', [
        [['Super', '/'], 'Abrir cheatsheet'],
        [['Alt', 'Q'], 'Cerrar la ventana activa'],
        [['Super', 'Shift', 'Q'], 'Salir de Hyprland'],
        [['Super', 'Shift', 'W'], 'Reiniciar Waybar'],
        [['Super', 'S'], 'Mostrar u ocultar el minirreproductor de Spotify'],
      ]],
      ['Sesión', [
        [['Super', 'L'], 'Bloquear la sesión'],
      ]],
      ['Utilidades', [
        [['Super', 'H'], 'Elegir color y copiar el valor hexadecimal'],
        [['Super', 'Shift', 'H'], 'Captura al portapapeles'],
        [['Super', 'F12'], 'Captura a archivo'],
        [['Super', 'V'], 'Historial del portapapeles'],
      ]],
      ['Ventanas', [
        [['Super', 'F'], 'Pantalla completa'],
        [['Alt', 'Shift', 'Q'], 'Alternar ventana flotante'],
        [['Alt', 'Super', '←/↑/→/↓'], 'Mover una ventana flotante'],
        [['Alt', 'P'], 'Cambiar la dirección de la división'],
        [['Alt', 'Shift', 'H/L'], 'Mover ventana a izquierda o derecha'],
        [['Alt', 'Shift', 'K/J'], 'Mover ventana arriba o abajo'],
        [['Alt', '←/↑/→/↓'], 'Redimensionar ventana'],
        [['Alt', 'Shift', '#'], 'Mover al workspace 0–9'],
        [['Alt', 'Ctrl', 'Shift', '#'], 'Mover al workspace 11–20'],
        [['Alt', 'S/A'], 'Recorrer workspaces hacia izquierda o derecha'],
      ]],
      ['Workspaces', [
        [['Alt', '#'], 'Enfocar workspace 0–9'],
        [['Alt', 'Ctrl', '#'], 'Enfocar workspace 11–20'],
        [['Alt', 'H/L'], 'Mover el foco a izquierda o derecha'],
        [['Alt', 'K/J'], 'Mover el foco arriba o abajo'],
      ]],
      ['Cheatsheets de Eww', [
        [['Super', '0'], 'Workspace'],
        [['Super', '9'], 'Neovim'],
        [['Super', '8'], 'Comandos de Linux'],
        [['Super', '7'], 'Directorios de configuración'],
      ]],
      ['Spotify', [
        [['Super', 'F9'], 'Canción siguiente'],
        [['Super', 'F11'], 'Canción anterior'],
        [['Super', 'F10'], 'Reproducir o pausar'],
      ]],
      ['Aplicaciones', [
        [['Alt', 'Enter'], 'Terminal'],
        [['Alt', 'Space'], 'Launcher'],
        [['Super', 'Shift', 'Esc'], 'Monitor del sistema'],
        [['Super', 'Z'], 'Zen Browser'],
        [['Super', 'D'], 'Discord'],
      ]],
    ],
  ),
  shortcutManual(
    'eww-neovim',
    'Atajos de Neovim',
    'Conversión del cheatsheet **Neovim** de Eww. `Space` es la tecla líder.',
    [
      ['Navegación', [
        [['S'], 'Salto rápido visual'],
        [['S', 'H/J/K/L'], 'Mover el foco'],
        [['Ctrl', 'H/J/K/L'], 'Mover el cursor en inserción'],
      ]],
      ['Archivo', [
        [['Space', 'W'], 'Guardar'],
        [['Space', 'Q'], 'Cerrar ventana'],
        [['Space', 'Shift+Q'], 'Salir de Neovim'],
        [['Space', 'A D'], 'Seleccionar todo'],
      ]],
      ['Símbolos', [
        [['Space', 'A'], 'Outline lateral'],
        [['}'], 'Símbolo anterior'],
        [['}'], 'Símbolo siguiente'],
      ]],
      ['Pestañas', [
        [['T E'], 'Nueva pestaña'],
        [['T W'], 'Cerrar pestaña'],
        [['Tab'], 'Pestaña siguiente'],
        [['Shift', 'Tab'], 'Pestaña anterior'],
      ]],
      ['Buffers', [
        [['Shift', 'L'], 'Menú de buffers'],
        [['N B'], 'Buffer siguiente'],
        [['N Shift+B'], 'Buffer anterior'],
        [['Space', 'B B'], 'Último buffer'],
        [['Space', 'B D'], 'Cerrar buffer'],
        [['Space', 'B O'], 'Cerrar los demás buffers'],
      ]],
      ['Ventanas', [
        [['S S'], 'División horizontal'],
        [['S V'], 'División vertical'],
        [['S H'], 'Foco a la izquierda'],
        [['S J'], 'Foco abajo'],
        [['S K'], 'Foco arriba'],
        [['S L'], 'Foco a la derecha'],
        [['←/↑/→/↓'], 'Redimensionar ventana'],
      ]],
      ['Autocompletado y Focus', [
        [['Ctrl', 'N/P'], 'Opción siguiente o anterior'],
        [['X'], 'Borrar sin copiar al portapapeles'],
        [['Space', 'U D'], 'Resaltar bloque'],
        [['Space', 'U Z'], 'Modo concentración'],
      ]],
      ['Archivos', [
        [['Space', 'Space'], 'Buscar archivos'],
        [['Space', 'F G'], 'Buscar texto'],
        [['Space', 'F R'], 'Archivos recientes'],
        [['Space', 'F P'], 'Proyectos'],
        [['Space', 'F B'], 'Buffers'],
      ]],
      ['Git', [
        [['Space', 'G S'], 'Estado de Git'],
        [['Space', 'G L'], 'Historial de Git'],
        [['Space', 'G B'], 'Ramas'],
        [['Space', 'G P'], 'Vista previa del hunk'],
        [['Space', 'G Shift+D'], 'Diff contra el original'],
        [['Space', 'G D'], 'Diff de hunks'],
        [['Space', 'G Shift+I'], 'Issues de GitHub'],
        [['Space', 'G Shift+P'], 'Pull requests'],
      ]],
      ['Matchit y terminales', [
        [['[%'], 'Inicio del bloque'],
        [[']%'], 'Final del bloque'],
        [['G %'], 'Saltar al bloque asociado'],
        [['Space', '/'], 'Terminal temporal'],
        [['Space', '1/2/3'], 'Terminal persistente'],
      ]],
      ['LSP', [
        [['Space', 'C F'], 'Definición'],
        [['Space', 'C Shift+D'], 'Declaración'],
        [['Space', 'C I'], 'Implementación'],
        [['Space', 'C R'], 'Referencias'],
        [['Space', 'C A'], 'Acciones de código'],
        [['K'], 'Documentación rápida'],
        [['Space', 'S L H'], 'Ayuda de firma'],
        [['Space', 'R N'], 'Renombrar'],
      ]],
      ['Diagnósticos y depuración', [
        [['Space', 'S Shift+D'], 'Saltar al diagnóstico asociado'],
        [['F5'], 'Iniciar o continuar'],
        [['F10'], 'Step over'],
        [['F11'], 'Step into'],
        [['F12'], 'Step out'],
        [['Space', 'B'], 'Breakpoint'],
        [['Space', 'Shift+B'], 'Breakpoint condicional'],
      ]],
      ['Comentarios', [
        [['G C C'], 'Comentar línea'],
        [['G C O'], 'Comentario debajo'],
        [['G C Shift+O'], 'Comentario arriba'],
      ]],
    ],
  ),
  referenceManual(
    'eww-linux',
    'Comandos frecuentes de Linux',
    'Conversión del cheatsheet personal de Eww para Arch Linux, Caelestia, Fish y utilidades frecuentes.',
    [
      ['Transferencia, SSH y red', [
        ['ssh usuario@ip', 'Entrar por SSH a otra máquina'],
        ['ssh-copy-id usuario@ip', 'Copiar la llave SSH al host'],
        ['scp archivo usuario@ip:/ruta/', 'Enviar un archivo'],
        ['scp -r carpeta/ usuario@ip:/ruta/', 'Enviar una carpeta completa'],
        ['rsync -avhP carpeta/ usuario@ip:/ruta/', 'Enviar una carpeta con progreso'],
        ['rsync -avhP usuario@ip:/ruta/ carpeta/', 'Traer una carpeta remota'],
        ['rsync -avhP -e ssh origen usuario@ip:/ruta/', 'Forzar rsync por SSH'],
        ['rsync -avhP --delete origen/ destino/', 'Sincronizar y borrar extras del destino'],
        ['sftp usuario@ip', 'Abrir una sesión interactiva de transferencia'],
        ['python3 -m http.server 8000', 'Compartir la carpeta actual por LAN'],
      ]],
      ['Paquetes, caché y limpieza', [
        ['pacman -Qs nombre', 'Buscar paquetes'],
        ['pacman -Qi paquete', 'Ver información del paquete'],
        ['paccache -r', 'Dejar las últimas tres versiones en caché'],
        ['sudo paccache -rk1', 'Dejar una versión por paquete'],
        ['sudo paccache -ruk0', 'Borrar caché de paquetes desinstalados'],
        ['cliphist wipe', 'Borrar el historial de cliphist'],
      ]],
      ['Archivos útiles', [
        ['lsblk -f', 'Ver discos, particiones y sistemas de archivos'],
        ['df -h', 'Ver espacio disponible'],
        ['du -sh carpeta', 'Ver el peso total de una carpeta'],
        ["find . -name 'archivo'", 'Buscar por nombre'],
      ]],
      ['Caelestia, Eww y servicios', [
        ['hyprctl reload', 'Recargar Hyprland'],
        ['caelestia shell -k', 'Detener la interfaz de Caelestia'],
        ['caelestia shell -d', 'Levantar la interfaz de nuevo'],
        ['systemctl --user status servicio', 'Estado de un servicio del usuario'],
        ['sudo systemctl status servicio', 'Estado de un servicio del sistema'],
        ['sudo systemctl enable --now servicio', 'Activar e iniciar un servicio'],
        ['journalctl -xeu servicio', 'Ver errores detallados de un servicio'],
        ['sudo ntfsfix -d /dev/x', 'Quitar la marca dirty de un disco NTFS'],
      ]],
    ],
  ),
  referenceManual(
    'eww-directorios',
    'Directorios de configuración',
    'Conversión de la guía Sakura de Eww. `~` representa la carpeta personal.',
    [
      ['Centro de Caelestia', [
        ['~/.config/caelestia/', 'Directorio principal de ajustes personales'],
        ['~/.config/caelestia/hypr-vars.lua', 'Apps, atajos base, opacidad y bordes'],
        ['~/.config/caelestia/hypr-user.lua', 'Atajos extra, ventanas y workspaces'],
        ['~/.config/caelestia/shell.json', 'Barra, lockscreen, idle y animaciones'],
        ['~/.config/caelestia/cli.json', 'Colores de CLI y espacios especiales'],
        ['~/.config/caelestia/monitors/', 'Ajustes por pantalla'],
      ]],
      ['Referencias: no editar la base', [
        ['~/.config/hypr/', 'Archivos administrados por Caelestia'],
        ['/etc/xdg/quickshell/caelestia/', 'Implementación base de Quickshell'],
      ]],
      ['Aplicar configuraciones', [
        ['hyprctl reload', 'Recargar Hyprland'],
        ['caelestia shell -k', 'Detener la interfaz'],
        ['caelestia shell -d', 'Volver a iniciar la interfaz'],
      ]],
      ['Terminal y entorno', [
        ['~/.config/foot/foot.ini', 'Fuente, apariencia y shell de Foot'],
        ['~/.config/fish/config.fish', 'Alias, variables y ajustes de Fish'],
        ['~/.config/fish/functions/', 'Funciones, fzf y comandos propios'],
        ['~/.config/starship.toml', 'Prompt, módulos y colores de Starship'],
      ]],
      ['Teclado y herramientas', [
        ['~/.config/kanata/config.kbd', 'Caps/Esc, capas y scroll con J/K'],
        ['~/.config/yazi/yazi.toml', 'Abridores de archivos y visor imv'],
        ['~/.config/nvim/', 'Plugins, LSP y atajos de Neovim'],
        ['~/.config/eww/', 'Cheatsheets, ventanas y estilos de Eww'],
        ['~/.local/share/applications/', 'Lanzadores personalizados .desktop'],
      ]],
      ['Notas y recuperación', [
        ['~/.local/bin/obsidian', 'Lanzador CLI de Obsidian'],
        ['~/.local/state/nvim/', 'Estado y registros de Neovim'],
      ]],
      ['Bluetooth y archivos', [
        ['~/.local/share/bluetooth-inbox/', 'Entrada OBEX'],
        ['~/Imágenes/bluetooth/', 'Destino de fotos elegido en el PC'],
        ['~/.config/user-dirs.dirs', 'Carpetas personales XDG'],
      ]],
      ['Sistema y arranque: cuidado', [
        ['/etc/fstab', 'Particiones y puntos de montaje'],
        ['/etc/default/grub', 'Opciones de GRUB'],
        ['/etc/grub.d/', 'Scripts del menú de GRUB'],
        ['/boot/EFI/', 'Archivos de arranque EFI'],
      ]],
      ['Red y servicios', [
        ['/etc/ssh/sshd_config', 'Configuración del servidor SSH'],
        ['/etc/NetworkManager/', 'Ajustes de NetworkManager'],
        ['/etc/systemd/system/', 'Unidades systemd del sistema'],
      ]],
    ],
  ),
]

const escapeHtml = (value = '') =>
  String(value).replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  )

// Sintaxis propia de Manuales. Se transforma antes de pasar por el renderer
// Markdown y DOMPurify, por lo que el texto escrito por el usuario sigue saneado.
export function renderManualKeycaps(body = '') {
  const render = (raw) => {
    const value = raw.trim()
    const display = value.toLowerCase() === 'super' ? '⊞' : value
    const modifier = /^(super|ctrl|alt|shift|space|tab|enter|esc)$/i.test(value)
    return `<kbd class="manual-keycap${modifier ? ' manual-keycap-special' : ''}" title="${escapeHtml(value)}">${escapeHtml(display)}</kbd>`
  }
  return String(body)
    .replace(/\{\{key:\}\}\}/g, () => render('}'))
    .replace(/\{\{key:([^}\n]{1,40})\}\}/g, (_match, raw) => render(raw))
}

export const DEFAULT_MANUALS = [
  {
    id: 'primeros-pasos',
    title: 'Primeros pasos',
    createdAt: SEEDED_AT,
    updatedAt: SEEDED_AT,
    body: `Aether lee el vault de Obsidian y no guarda notas propias. El dock inferior cambia de sección; el carrusel de **Inicio** también abre carpetas.

## Moverse

- \`Ctrl+1…9\` y \`Ctrl+0\` saltan a las secciones del dock.
- \`←\` \`→\` cambian de tarjeta en el carrusel y \`Enter\` abre la activa.
- \`Esc\` cierra la búsqueda, vuelve de una nota a su sección y de un visor a su carpeta.

## Secciones

Inicio · Tareas · Uni · Dev · Manuales · Bandeja · Git · Terminal · La IA · Aprendido.

Las carpetas que no tienen sección propia se abren desde el carrusel o desde el explorador de su sección.`,
  },
  {
    id: 'navegacion',
    title: 'Navegación e historial',
    createdAt: SEEDED_AT,
    updatedAt: SEEDED_AT,
    body: `## Historial de pantallas

\`Alt+←\` y \`Alt+→\`, o los botones laterales del mouse, recorren secciones, carpetas, el lector y visores. Las lecturas consecutivas cuentan como una sola pantalla: si alternas entre notas, \`Alt+←\` vuelve directo a la carpeta o sección anterior.

## Historial de notas

\`Ctrl+←\` y \`Ctrl+→\` recorren solo las notas abiertas, salto por salto. Sirven para deshacer una alternancia entre notas sin perder el recorrido completo.

Ambos historiales se reinician al recargar Aether.`,
  },
  {
    id: 'busqueda',
    title: 'Búsqueda y reemplazo',
    createdAt: SEEDED_AT,
    updatedAt: SEEDED_AT,
    body: `- \`Ctrl+K\` o \`/\` abren la búsqueda global.
- Dentro de la búsqueda, \`Tab\` cambia entre Notas, Rutas, Texto y Reemplazar.
- \`↑\` \`↓\` y \`Enter\` recorren los resultados.
- \`Ctrl+F\` busca dentro de la nota o del panel activo; \`Enter\` avanza y \`Shift+Enter\` retrocede.
- Reemplazar exige seleccionar los resultados y confirmar dos veces antes de escribir en el vault.`,
  },
  {
    id: 'lectura',
    title: 'Lectura y pantalla dividida',
    createdAt: SEEDED_AT,
    updatedAt: SEEDED_AT,
    body: `- \`Ctrl+T\` abre una segunda nota en pantalla dividida.
- \`s\` y luego \`h\` o \`l\` cambian de panel; \`Ctrl+W\` cierra el panel activo.
- \`Ctrl+Shift+F\` activa el modo Focus.
- \`Ctrl+Alt+P\` presenta la nota o el panel activo; una línea \`---\` separa cada diapositiva.
- \`Ctrl+P\` abre la paleta: crea marcadores en la posición actual de lectura y los reabre después.

Los wikilinks se abren en el mismo panel donde se pulsaron.`,
  },
  {
    id: 'terminal-git',
    title: 'Terminal y Git',
    createdAt: SEEDED_AT,
    updatedAt: SEEDED_AT,
    body: `## Terminal

El dock abre una terminal con PTY real en la raíz del vault. Cada nota puede tener la suya. Con el foco dentro, las teclas van al shell; \`Ctrl+1…0\` sigue cambiando de sección.

## Git Workspace

\`Ctrl+Shift+G\` o la sección **Git** abren repositorios locales y de GitHub. Permite revisar estado, historial, ramas, cambios y comparar archivos; no hace commits ni push.`,
  },
  {
    id: 'configuracion',
    title: 'Configuración y vault',
    createdAt: SEEDED_AT,
    updatedAt: SEEDED_AT,
    body: `\`Ctrl+,\` abre el menú de configuración. Ahí se cambian los atajos, la apariencia, el shell de la terminal y la carpeta del vault.

- Los atajos, la apariencia, los marcadores y estos manuales se guardan en \`~/.config/aether.json\`.
- **Elegir vault** cambia la carpeta raíz y reinicia Aether.
- Los manuales se crean, editan y eliminan desde esta sección; no se escriben en el vault.`,
  },
  ...EWW_MANUALS,
]

export function newManualId() {
  return (
    globalThis.crypto?.randomUUID?.() ||
    `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  )
}
