import { Marked } from 'marked'
import DOMPurify from 'dompurify'
import { IMAGE_RE, VIDEO_RE } from './api'
import { renderSheet } from './sheet'

const esc = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

export const slugify = (s) =>
  String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

const wikilink = {
  name: 'wikilink',
  level: 'inline',
  start(src) {
    return src.indexOf('[[')
  },
  tokenizer(src) {
    const m = /^(!?)\[\[([^\]\n]+)\]\]/.exec(src)
    if (!m) return
    const body = m[2]
    const [targetPart, aliasRaw] = body.split('|')
    // La sección es todo lo que sigue al primer `#`; se toleran los `#` extra
    // de enlaces como `[[###Encabezado]]`.
    const cut = targetPart.indexOf('#')
    const target = (cut >= 0 ? targetPart.slice(0, cut) : targetPart).trim()
    const alias = aliasRaw?.trim()
    const heading = cut >= 0 ? targetPart.slice(cut + 1).replace(/^#+/, '').trim() || null : null
    const isImage = IMAGE_RE.test(target)
    const isVideo = VIDEO_RE.test(target)
    return {
      type: 'wikilink',
      raw: m[0],
      embed: m[1] === '!',
      target,
      heading,
      // `[[#Sección]]` apunta a la misma nota: sin el título de la sección el
      // enlace quedaría sin texto, como ocurre en un índice.
      text: alias || target || heading || '',
      isImage,
      isVideo,
      width: isImage && alias && /^\d+$/.test(alias) ? alias : null,
    }
  },
  renderer(token) {
    if (token.embed && token.isImage) {
      const width = token.width ? ` width="${token.width}"` : ''
      return `<img class="md-embed" data-embed="${esc(token.target)}" alt="${esc(token.text)}"${width} />`
    }
    if (token.embed && token.isVideo) {
      return `<video class="md-video" data-embed="${esc(token.target)}" controls muted loop playsinline></video>`
    }
    if (token.embed) {
      return `<span class="md-embed-note" data-wikilink="${esc(token.target)}">${esc(token.text)}</span>`
    }
    return `<a class="md-wikilink" href="#" data-wikilink="${esc(token.target)}"${
      token.heading ? ` data-heading="${esc(token.heading)}"` : ''
    }>${esc(token.text)}</a>`
  },
}

const marked = new Marked({ gfm: true, breaks: false })
marked.use({ extensions: [wikilink] })

/* Bloques `col` y `col-md`: se convierten en un contenedor de columnas. El
   número sale de las celdas, igual que en el plugin de Obsidian. */
function expandColumns(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n')
  const out = []
  const stack = []
  const fence = /^(`{3,})\s*([\w-]*)\s*$/
  for (const line of lines) {
    const m = fence.exec(line)
    if (m) {
      const len = m[1].length
      const info = m[2]
      if (info === 'col') {
        out.push('<div class="md-cols">', '')
        stack.push(len)
        continue
      }
      if (info === 'col-md') {
        out.push('<div class="md-col">', '')
        stack.push(len)
        continue
      }
      if (!info && stack.length && len >= stack[stack.length - 1]) {
        out.push('', '</div>', '')
        stack.pop()
        continue
      }
    }
    out.push(line)
  }
  while (stack.length) {
    out.push('', '</div>', '')
    stack.pop()
  }
  return out.join('\n')
}

/* ------------------------------------------------------------------ */
/* Matemáticas: LaTeX de Obsidian y LaTeX Suite                       */
/* ------------------------------------------------------------------ */

const MATH_OPEN = '\uE000'
const MATH_CLOSE = '\uE001'
const MATH_TOKEN = new RegExp(`${MATH_OPEN}(\\d+)${MATH_CLOSE}`, 'g')

// Separa el texto en tramos normales y tramos de código. Las cercas se siguen
// por longitud, igual que en el parser de tareas, para no confundirse con los
// bloques de 5 y 6 backticks de Dataview.
function splitFences(lines) {
  const parts = []
  let buf = []
  let fence = 0
  for (const line of lines) {
    const m = /^\s*(`{3,})/.exec(line)
    if (m) {
      const ticks = m[1].length
      if (fence === 0) {
        if (buf.length) {
          parts.push({ code: false, text: buf.join('\n') })
          buf = []
        }
        fence = ticks
      } else if (ticks >= fence) {
        buf.push(line)
        parts.push({ code: true, text: buf.join('\n') })
        buf = []
        fence = 0
        continue
      }
    }
    buf.push(line)
  }
  parts.push({ code: fence > 0, text: buf.join('\n') })
  return parts
}

// Reconoce $…$, $$…$$, \(…\) y \[…\], que es lo que escribe LaTeX Suite.
function protectInlineMath(line, stash) {
  let out = ''
  let i = 0
  while (i < line.length) {
    const ch = line[i]
    if (ch === '`') {
      let run = 1
      while (line[i + run] === '`') run++
      const marker = '`'.repeat(run)
      const close = line.indexOf(marker, i + run)
      const end = close >= 0 ? close + run : i + run
      out += line.slice(i, end)
      i = end
      continue
    }
    if (ch === '\\') {
      if (line[i + 1] === '(') {
        const close = line.indexOf('\\)', i + 2)
        if (close >= 0) {
          out += stash(line.slice(i + 2, close), false)
          i = close + 2
          continue
        }
      }
      out += line.slice(i, i + 2)
      i += 2
      continue
    }
    if (ch === '$') {
      if (line[i + 1] === '$') {
        const close = line.indexOf('$$', i + 2)
        if (close >= 0) {
          out += stash(line.slice(i + 2, close), true)
          i = close + 2
          continue
        }
        out += '$$'
        i += 2
        continue
      }
      const next = line[i + 1] || ''
      // Regla tipo Pandoc: la apertura no puede ir seguida de un espacio y el
      // cierre no puede ir precedido de uno ni seguido de una cifra. Así se
      // distingue $270 – $499 (precio) de $98.1\Omega$ (fórmula).
      if (next && !/\s/.test(next)) {
        let j = i + 1
        while (j < line.length) {
          if (line[j] === '\\') {
            j += 2
            continue
          }
          if (line[j] === '$') break
          j++
        }
        if (j < line.length && j > i + 1) {
          const content = line.slice(i + 1, j)
          const before = content[content.length - 1]
          const after = line[j + 1] || ''
          if (content.trim() && !/\s/.test(before) && !/\d/.test(after)) {
            out += stash(content, false)
            i = j + 1
            continue
          }
        }
      }
    }
    out += ch
    i++
  }
  return out
}

// Una fórmula dentro de un callout llega con el prefijo "> " en cada línea. Ese
// ">" es un operador válido en LaTeX y KaTeX lo pintaría como una desigualdad al
// inicio de cada renglón. Se quita solo cuando la mayoría de las líneas lo llevan.
function stripBlockquote(text) {
  const lines = text.split('\n')
  const quoted = lines.filter((line) => /^\s*>/.test(line)).length
  const body = lines.filter((line) => line.trim()).length
  if (quoted < 2 || quoted < body / 2) return text
  return lines.map((line) => (/^\s*>/.test(line) ? line.replace(/^\s*(?:>\s?)+/, '') : line)).join('\n')
}

function protectMath(text, store) {
  const stash = (latex, display) => {
    store.push({ latex: stripBlockquote(latex).replace(/^\n+|\n+$/g, '').trim(), display })
    return `${MATH_OPEN}${store.length - 1}${MATH_CLOSE}`
  }
  return splitFences(text.split('\n'))
    .map((part) => {
      if (part.code) return part.text
      let chunk = part.text
      chunk = chunk.replace(/\$\$([\s\S]+?)\$\$/g, (_, latex) => stash(latex, true))
      chunk = chunk.replace(/\\\[([\s\S]+?)\\\]/g, (_, latex) => stash(latex, true))
      return chunk.split('\n').map((line) => protectInlineMath(line, stash)).join('\n')
    })
    .join('\n')
}

function mathNode(entry) {
  const span = document.createElement('span')
  span.className = entry.display ? 'md-math md-math-display' : 'md-math'
  if (entry.html && !entry.error) {
    span.innerHTML = entry.html
  } else {
    span.className = 'md-math md-math-error'
    span.textContent = entry.latex
  }
  return span
}

// Sustituye los marcadores por el HTML de KaTeX ya saneado.
function restoreMath(root, store) {
  if (!store.length) return
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes = []
  while (walker.nextNode()) {
    if (walker.currentNode.nodeValue.includes(MATH_OPEN)) nodes.push(walker.currentNode)
  }
  for (const node of nodes) {
    const text = node.nodeValue
    const frag = document.createDocumentFragment()
    let last = 0
    let m
    MATH_TOKEN.lastIndex = 0
    while ((m = MATH_TOKEN.exec(text))) {
      if (m.index > last) frag.append(document.createTextNode(text.slice(last, m.index)))
      const entry = store[Number(m[1])]
      frag.append(entry ? mathNode(entry) : document.createTextNode(m[0]))
      last = m.index + m[0].length
    }
    if (last < text.length) frag.append(document.createTextNode(text.slice(last)))
    node.replaceWith(frag)
  }
}

/* ------------------------------------------------------------------ */
/* Diagramas: TikZ y PlantUML                                         */
/* ------------------------------------------------------------------ */

function copyCodeButton() {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'md-copy-code'
  button.setAttribute('data-copy-code', '')
  button.setAttribute('aria-label', 'Copiar bloque de código')
  button.title = 'Copiar código'
  button.innerHTML = `
    <svg class="md-copy-icon" viewBox="0 0 24 24" aria-hidden="true">
      <rect width="14" height="14" x="8" y="8" rx="2"></rect>
      <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path>
    </svg>
    <svg class="md-copy-check" viewBox="0 0 24 24" aria-hidden="true">
      <path d="m5 12 4 4L19 6"></path>
    </svg>
  `
  return button
}

function codeBlock(pre, code, lang) {
  const box = document.createElement('div')
  box.className = 'md-codeblock'
  const toolbar = document.createElement('div')
  toolbar.className = 'md-codeblock-toolbar'
  const label = document.createElement('span')
  label.className = 'md-codeblock-label'
  label.textContent = lang || 'Código'
  code.setAttribute('data-code-source', '')
  pre.replaceWith(box)
  toolbar.append(label, copyCodeButton())
  box.append(toolbar, pre)
}

async function highlightCodeBlocks(root, signal) {
  let highlighter
  let remaining = 48_000
  for (const code of root.querySelectorAll('.md-codeblock > pre > code')) {
    const lang = [...code.classList]
      .find((name) => name.startsWith('language-'))
      ?.slice('language-'.length)
      .toLowerCase()
    if (!lang || code.childElementCount) continue
    const source = code.textContent
    // shortcut: limita el análisis en el hilo de la interfaz; subir el límite si se lleva al worker.
    if (source.length > Math.min(12_000, remaining) || !source.trim()) continue
    if (!highlighter) {
      highlighter = (await import('highlight.js/lib/common').catch(() => null))?.default
      if (signal?.aborted) throw new DOMException('Render cancelado', 'AbortError')
      if (!highlighter) return
    }
    const language = ['node', 'nodejs', 'node.js'].includes(lang) ? 'javascript' : lang
    if (!highlighter.getLanguage(language)) continue
    remaining -= source.length
    const { value } = highlighter.highlight(source, { language })
    const tokens = DOMPurify.sanitize(value, {
      ALLOWED_TAGS: ['span'],
      ALLOWED_ATTR: ['class'],
      ALLOW_ARIA_ATTR: false,
      ALLOW_DATA_ATTR: false,
      RETURN_DOM_FRAGMENT: true,
    })
    if (tokens.textContent === source) code.replaceChildren(tokens)
  }
}

function diagramBox(lang, source) {
  const box = document.createElement('div')
  box.className = `md-diagram md-diagram-${lang}`
  box.setAttribute(lang === 'tikz' ? 'data-tikz' : 'data-plantuml', '')
  const label = document.createElement('span')
  label.className = 'md-diagram-label'
  label.textContent = lang === 'tikz' ? 'TikZ' : 'PlantUML'
  const pre = document.createElement('pre')
  pre.className = 'md-diagram-source'
  pre.setAttribute('data-code-source', '')
  pre.textContent = source.replace(/\n+$/, '')
  box.append(label, copyCodeButton(), pre)
  return box
}

const CALLOUTS = {
  tip: 'Tip',
  info: 'Info',
  note: 'Nota',
  warning: 'Aviso',
  important: 'Importante',
  success: 'Hecho',
  question: 'Duda',
  example: 'Ejemplo',
  danger: 'Peligro',
  quote: 'Cita',
  abstract: 'Resumen',
  todo: 'Pendiente',
  failure: 'Fallo',
  bug: 'Bug',
  check: 'Hecho',
  summary: 'Resumen',
  cue: 'Pista',
}

// Obsidian cierra la cabecera del callout en el salto de línea: en
// `> [!note] Título` seguido de contenido sin línea en blanco, el título es
// solo la primera línea. marked une ambas en un mismo párrafo, así que aquí se
// mueve el resto a un párrafo aparte y se conserva el marcado del título.
function cutCalloutBody(paragraph) {
  const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode
    const at = node.nodeValue.indexOf('\n')
    if (at < 0) continue
    const rest = document.createElement('p')
    const tail = node.nodeValue.slice(at + 1)
    node.nodeValue = node.nodeValue.slice(0, at)
    if (tail.trim()) rest.append(document.createTextNode(tail))
    let sibling = node.nextSibling
    while (sibling) {
      const next = sibling.nextSibling
      rest.append(sibling)
      sibling = next
    }
    return rest
  }
  return null
}

// Columnas del plugin de Obsidian: `> [!col]` con una celda por `> > [!col-md]`.
// El plugin las resuelve solo con CSS (flex con wrap) y el título del callout
// queda oculto, así que aquí se quita la estructura de callout y se deja una
// celda por hijo. El número de columnas sale de las celdas: dos, tres o más.
function applyColumns(root) {
  for (const quote of root.querySelectorAll('blockquote.md-callout-col')) {
    const cols = document.createElement('div')
    cols.className = 'md-cols'
    for (const child of [...quote.children]) {
      if (child.classList.contains('md-callout-title')) continue
      const cell = document.createElement('div')
      cell.className = 'md-col'
      const span = [...child.classList]
        .map((name) => /^md-callout-col-md-([\d.]+)$/.exec(name))
        .find(Boolean)
      if (span && Number(span[1]) !== 1) {
        cell.dataset.span = span[1]
        cell.style.setProperty('--md-col-span', span[1])
      }
      const isColumn =
        child.classList.contains('md-callout-col-md') ||
        [...child.classList].some((name) => /^md-callout-col-md-/.test(name))
      if (isColumn) {
        const title = child.querySelector(':scope > .md-callout-title')
        if (title) title.remove()
        while (child.firstChild) cell.append(child.firstChild)
      } else {
        cell.append(child)
      }
      cols.append(cell)
    }
    quote.replaceWith(cols)
  }
}

function decorate(root, math) {
  // Callouts: > [!tipo] Título
  for (const quote of root.querySelectorAll('blockquote')) {
    const first = quote.firstElementChild
    if (!first || first.tagName !== 'P') continue
    const header = first.textContent.split('\n')[0].trim()
    const m = /^\[!([\w-]+)\][+-]?\s*(.*)$/s.exec(header)
    if (!m) continue
    const type = m[1].toLowerCase()
    const rest = first.textContent.includes('\n') ? cutCalloutBody(first) : null
    quote.className = `md-callout md-callout-${type}`
    // Quita `[!tipo]` del primer nodo de texto, sin tocar el marcado en línea
    // del título (*H2*, **H3** y `H4` en las notas Cornell).
    const lead = document.createTreeWalker(first, NodeFilter.SHOW_TEXT).nextNode()
    if (lead) {
      lead.nodeValue = lead.nodeValue.replace(/^\s*\[![\w-]+\][+-]?\s*/, '')
      if (!lead.nodeValue) lead.remove()
    }
    const head = document.createElement('p')
    head.className = 'md-callout-title'
    if (!first.textContent.trim()) head.textContent = CALLOUTS[type] || 'Nota'
    while (first.firstChild) head.append(first.firstChild)
    first.replaceWith(head)
    if (rest) head.after(rest)
  }

  applyColumns(root)

  // Bloques que se renderizan fuera del HTML: TikZ y PlantUML. Dataview y los
  // demás se anuncian, no se intentan ejecutar.
  for (const code of root.querySelectorAll('pre > code')) {
    const lang = [...code.classList].find((c) => c.startsWith('language-'))?.replace('language-', '')
    const pre = code.closest('pre')
    if (lang === 'tikz') {
      pre.replaceWith(diagramBox('tikz', code.textContent))
      continue
    }
    if (lang === 'plantuml' || lang === 'puml') {
      pre.replaceWith(diagramBox('plantuml', code.textContent))
      continue
    }
    if (lang === 'sheet') {
      const renderInline = (text) =>
        DOMPurify.sanitize(marked.parseInline(text, { async: false }), {
          ADD_TAGS: ['video', 'source', 'details', 'summary'],
          ADD_ATTR: ['target', 'rel', 'controls', 'muted', 'loop', 'playsinline', 'data-embed', 'data-wikilink', 'data-heading'],
        })
      pre.replaceWith(renderSheet(code.textContent.replace(/\n+$/, ''), renderInline))
      continue
    }
    if (!['dataview', 'functionplot'].includes(lang)) continue
    const box = document.createElement('div')
    box.className = `md-block md-block-${lang}`
    const label = document.createElement('span')
    label.className = 'md-block-label'
    label.textContent =
      lang === 'dataview' ? 'Dataview · se actualiza en Obsidian' : `${lang} · se renderiza en Obsidian`
    const body = document.createElement('pre')
    body.setAttribute('data-code-source', '')
    body.textContent = code.textContent.replace(/\n+$/, '')
    box.append(label, copyCodeButton(), body)
    pre.replaceWith(box)
  }

  // Los bloques normales conservan el `<pre><code>` de marked y reciben una
  // barra mínima. Los diagramas y bloques especiales ya fueron reemplazados.
  for (const code of root.querySelectorAll('pre > code')) {
    const lang = [...code.classList]
      .find((name) => name.startsWith('language-'))
      ?.replace('language-', '')
    codeBlock(code.closest('pre'), code, lang)
  }

  restoreMath(root, math)

  // Enlaces externos
  for (const a of root.querySelectorAll('a[href]')) {
    if (/^https?:/i.test(a.getAttribute('href'))) {
      a.setAttribute('target', '_blank')
      a.setAttribute('rel', 'noreferrer')
    }
  }

  // Anclas para enlaces a secciones [[Nota#Sección]]
  for (const h of root.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
    h.id = `s-${slugify(h.textContent)}`
  }
}

// La nota Cornell usa los callouts nativos como estructura: title, cue y
// summary. Se marca cada bloque directo con el mismo vocabulario del plugin de
// Obsidian y el CSS lo coloca en la rejilla de dos columnas.
function cornellRole(el) {
  if (el.matches('.md-callout-title')) return 'title'
  if (el.matches('.md-callout-cue')) return 'cue'
  if (el.matches('.md-callout-summary')) return 'summary'
  if (el.matches('hr')) return 'full'
  if (el.matches('h1,h2,h3,h4,h5,h6')) return 'heading'
  return 'body'
}

function applyCornell(root) {
  const slots = []
  let cueGroup = null
  let cueOrdinal = -1
  let titleSeen = false

  for (const el of root.children) {
    const role = cornellRole(el)
    const slot = { el, role, cueGroup }
    if (role === 'title') {
      slot.pageBreak = titleSeen
      titleSeen = true
      cueGroup = null
      slot.cueGroup = null
    } else if (role === 'summary') {
      cueGroup = null
      slot.cueGroup = null
    } else if (role === 'cue') {
      cueGroup = ++cueOrdinal
      slot.cueGroup = cueGroup
    } else if (role === 'heading') {
      slot.inRegion = cueGroup !== null
    }
    slots.push(slot)
  }

  const dividing = (slot) =>
    !!slot && (slot.role === 'body' || (slot.role === 'heading' && slot.cueGroup !== null))
  for (let i = 0; i < slots.length; i++) {
    slots[i].notesEnd = dividing(slots[i]) && !dividing(slots[i + 1])
  }

  for (const slot of slots) {
    // Cada bloque va dentro de un contenedor propio, igual que el plugin de
    // Obsidian: el contenedor lleva la línea divisoria y el contenido conserva
    // sus márgenes, de modo que la línea no se corta entre párrafos.
    const wrap = document.createElement('div')
    wrap.className = 'cornell-slot'
    wrap.setAttribute('data-cornell-slot', slot.role)
    slot.el.replaceWith(wrap)
    wrap.append(slot.el)
    if (slot.pageBreak) wrap.setAttribute('data-cornell-page-break', '')
    if (slot.inRegion) wrap.setAttribute('data-cornell-in-region', '')
    if (slot.notesEnd) wrap.setAttribute('data-cornell-notes-end', '')
  }
}

async function finalizeMarkdown(html, math, assets, options) {
  const clean = DOMPurify.sanitize(html, {
    ADD_TAGS: ['video', 'source', 'details', 'summary'],
    ADD_ATTR: ['target', 'rel', 'controls', 'muted', 'loop', 'playsinline', 'data-embed', 'data-wikilink', 'data-heading'],
  })
  const doc = new DOMParser().parseFromString(`<div id="md-root">${clean}</div>`, 'text/html')
  const root = doc.getElementById('md-root')
  decorate(root, math)
  await highlightCodeBlocks(root, options.signal)
  if (options.cornell) applyCornell(root)

  for (const img of root.querySelectorAll('img')) {
    let rel = img.getAttribute('data-embed')
    if (!rel) {
      const src = img.getAttribute('src') || ''
      if (/^https?:/i.test(src) || src.startsWith('vault://')) {
        img.setAttribute('loading', 'lazy')
        img.setAttribute('decoding', 'async')
        continue
      }
      rel = decodeURIComponent(src.split('/').pop() || '')
    }
    const found = assets?.images?.[rel.toLowerCase()] || assets?.images?.[rel.split('/').pop()?.toLowerCase()]
    if (found) {
      img.setAttribute('src', `vault://asset/${found.split('/').map(encodeURIComponent).join('/')}`)
      img.setAttribute('loading', 'lazy')
      img.setAttribute('decoding', 'async')
    } else {
      img.setAttribute('alt', `Imagen no encontrada: ${rel}`)
      img.classList.add('md-missing')
      img.removeAttribute('src')
    }
  }

  for (const video of root.querySelectorAll('video[data-embed]')) {
    const rel = video.getAttribute('data-embed')
    const found = assets?.images?.[rel.toLowerCase()] || assets?.images?.[rel.split('/').pop()?.toLowerCase()]
    if (found) {
      video.setAttribute('src', `vault://asset/${found.split('/').map(encodeURIComponent).join('/')}`)
      video.setAttribute('preload', 'metadata')
    }
  }

  for (const link of root.querySelectorAll('[data-wikilink]')) {
    const target = link.getAttribute('data-wikilink')
    if (!target) continue
    const key = target.toLowerCase().replace(/\.md$/, '')
    if (!assets?.notes?.[key]) link.setAttribute('data-missing', '1')
  }

  return root.innerHTML
}

function parseInWorker(source, math, signal) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./markdown.worker.js', import.meta.url), {
      type: 'module',
      name: 'aether-markdown',
    })
    const id = crypto.randomUUID()
    const stop = () => worker.terminate()
    const abort = () => {
      stop()
      reject(new DOMException('Render cancelado', 'AbortError'))
    }
    if (signal?.aborted) {
      abort()
      return
    }
    signal?.addEventListener('abort', abort, { once: true })
    worker.onmessage = (event) => {
      if (event.data?.id !== id) return
      signal?.removeEventListener('abort', abort)
      stop()
      if (event.data.error) reject(new Error(event.data.error))
      else resolve(event.data)
    }
    worker.onerror = (event) => {
      signal?.removeEventListener('abort', abort)
      stop()
      reject(new Error(event.message || 'El worker de Markdown falló'))
    }
    worker.postMessage({ id, source, math })
  })
}

export async function renderMarkdown(text, assets = null, options = {}) {
  const math = []
  const source = protectMath(
    expandColumns(String(text || '').replace(/%%[\s\S]*?%%/g, '')),
    math
  )
  const useWorker = source.length >= 20_000 || math.length >= 40
  if (math.length) await import('katex/dist/katex.min.css')
  if (useWorker) {
    const parsed = await parseInWorker(source, math, options.signal)
    return finalizeMarkdown(parsed.html, parsed.math, assets, options)
  }
  const html = marked.parse(source, { async: false })
  const renderedMath = math.length
    ? (await import('./katex-render.js')).renderMathEntries(math)
    : math
  if (options.signal?.aborted) throw new DOMException('Render cancelado', 'AbortError')
  return finalizeMarkdown(html, renderedMath, assets, options)
}
