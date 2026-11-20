import katex from 'katex'
import 'katex/contrib/mhchem'

export function renderMathEntries(entries) {
  return entries.map((entry) => {
    try {
      return {
        ...entry,
        html: katex.renderToString(entry.latex, {
          displayMode: entry.display,
          throwOnError: false,
          strict: 'ignore',
          trust: true,
          output: 'html',
        }),
      }
    } catch {
      return { ...entry, error: true }
    }
  })
}
