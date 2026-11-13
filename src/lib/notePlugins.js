// Renderizadores que necesitan el DOM o el proceso principal: TikZ (TikZJax)
// y PlantUML (jar local). El Markdown deja bloques con data-tikz y
// data-plantuml; aquí se hidratan después de que React pinta la nota.

const TIKZ_SCRIPT = 'tikzjax.js'

let tikzLoader = null
let tikzTheme = false

function cleanError(error) {
  return String(error?.message || error || 'error')
    .replace(/^Error invoking remote method '[^']+':\s*/, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' · ')
    .slice(0, 220)
}

function markError(block, name, error) {
  if (block.dataset.diagramError === '1') return
  block.dataset.diagramError = '1'
  block.dataset.diagramState = 'error'
  const hint = document.createElement('span')
  hint.className = 'md-diagram-hint'
  hint.textContent = `${name}: ${cleanError(error)}`
  block.prepend(hint)
}

function tidyTikz(source) {
  return String(source || '')
    .replaceAll('&nbsp;', '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
}

// El plugin de Obsidian pinta en claro lo que TikZ dibuja en negro.
function installTikzTheme() {
  if (tikzTheme) return
  tikzTheme = true
  document.addEventListener('tikzjax-load-finished', (event) => {
    const svg = event.target
    if (!svg || svg.tagName?.toLowerCase() !== 'svg') return
    const host = svg.closest?.('[data-tikz]')
    svg.outerHTML = svg.outerHTML
      .replace(/"#000"|"black"/g, '"currentColor"')
      .replace(/"#fff"|"white"/g, '"#f7f3ee"')
    if (host) {
      host.dataset.diagramState = 'done'
      host.querySelector('.md-diagram-label')?.remove()
      host.querySelector('.md-diagram-source')?.remove()
    }
  })
}

function loadTikzJax() {
  if (window.TikzJax) return Promise.resolve()
  if (tikzLoader) return tikzLoader
  tikzLoader = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = new URL(TIKZ_SCRIPT, document.baseURI).href
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => {
      tikzLoader = null
      reject(new Error('no se pudo cargar tikzjax.js'))
    }
    document.head.appendChild(script)
  })
  return tikzLoader
}

async function hydrateTikz(blocks) {
  if (!blocks.length) return
  installTikzTheme()
  try {
    await loadTikzJax()
  } catch (error) {
    for (const block of blocks) markError(block, 'TikZ', error)
    return
  }
  for (const block of blocks) {
    if (block.dataset.diagramState) continue
    const source = tidyTikz(block.querySelector('.md-diagram-source')?.textContent)
    if (!source) {
      markError(block, 'TikZ', new Error('bloque vacío'))
      continue
    }
    block.dataset.diagramState = 'rendering'
    const script = document.createElement('script')
    script.type = 'text/tikz'
    script.setAttribute('data-show-console', 'true')
    script.textContent = source
    // TikZJax cambia el script por un SVG o, si LaTeX falla, por una imagen
    // rota de invalid.site. Se vigila el bloque para avisar en ese caso.
    const observer = new MutationObserver(() => {
      const broken = block.querySelector('img[src*="invalid.site"]')
      if (!broken) return
      observer.disconnect()
      broken.remove()
      if (block.dataset.diagramState === 'rendering') {
        markError(block, 'TikZ', new Error('LaTeX no compiló el diagrama'))
      }
    })
    observer.observe(block, { childList: true, subtree: true })
    setTimeout(() => observer.disconnect(), 30000)
    block.append(script)
  }
}

async function hydratePlantuml(blocks) {
  if (!blocks.length) return
  for (const block of blocks) {
    if (block.dataset.diagramState) continue
    const source = block.querySelector('.md-diagram-source')?.textContent || ''
    if (!source.trim()) {
      markError(block, 'PlantUML', new Error('bloque vacío'))
      continue
    }
    block.dataset.diagramState = 'rendering'
    try {
      const result = await window.aether.vault.plantuml(source)
      if (block.dataset.diagramState !== 'rendering') break
      const img = document.createElement('img')
      img.className = 'md-diagram-img'
      img.alt = 'Diagrama PlantUML'
      img.loading = 'lazy'
      img.src = result.dataUrl
      block.querySelector('.md-diagram-source')?.remove()
      block.querySelector('.md-diagram-label')?.remove()
      block.prepend(img)
      block.dataset.diagramState = 'done'
    } catch (error) {
      markError(block, 'PlantUML', error)
    }
  }
}

export async function hydrateNote(root) {
  if (!root) return
  const tikz = [...root.querySelectorAll('[data-tikz]')]
  const plantuml = [...root.querySelectorAll('[data-plantuml]')]
  await Promise.allSettled([hydrateTikz(tikz), hydratePlantuml(plantuml)])
}
