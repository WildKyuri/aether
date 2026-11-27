// Manuales de Aether. No son notas del vault: viven en `manuals` de
// ~/.config/aether.json y se editan desde la sección Manuales del dock.
// Los textos usan Markdown y se renderizan con el mismo motor que las notas.

const SEEDED_AT = Date.parse('2026-11-26T12:00:00Z')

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
]

export function newManualId() {
  return (
    globalThis.crypto?.randomUUID?.() ||
    `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  )
}
