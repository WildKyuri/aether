import { Marked } from 'marked'

const IMAGE_RE = /\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i
const VIDEO_RE = /\.(mp4|webm|mov|mkv)$/i
const esc = (value = '') =>
  String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  )

const wikilink = {
  name: 'wikilink',
  level: 'inline',
  start(source) {
    return source.indexOf('[[')
  },
  tokenizer(source) {
    const match = /^(!?)\[\[([^\]\n]+)\]\]/.exec(source)
    if (!match) return undefined
    const [targetPart, aliasRaw] = match[2].split('|')
    const [targetRaw, headingRaw] = targetPart.split('#')
    const target = targetRaw.trim()
    const alias = aliasRaw?.trim()
    const isImage = IMAGE_RE.test(target)
    const isVideo = VIDEO_RE.test(target)
    return {
      type: 'wikilink',
      raw: match[0],
      embed: match[1] === '!',
      target,
      heading: headingRaw?.trim() || null,
      text: alias || target,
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

self.onmessage = async (event) => {
  const { id, source, math } = event.data || {}
  try {
    const html = marked.parse(String(source || ''), { async: false })
    const renderedMath = math?.length
      ? (await import('./katex-render.js')).renderMathEntries(math)
      : []
    self.postMessage({ id, html, math: renderedMath })
  } catch (error) {
    self.postMessage({ id, error: error?.message || String(error) })
  }
}
