// Tablas del plugin Sheets Extended de Obsidian (` ```sheet `): metadatos
// JSON5 con clases CSS, fila delimitadora, columna de encabezado vertical,
// celdas combinadas (`<` y `^`) y estilos por celda (`~.clase { ... }`).

const MERGE_LEFT = '<'
const MERGE_UP = '^'
const CELL_STYLE_SEPARATOR = /~(?=\s*[.{])/
const DASH_ONLY = /^\s*:?-+:?\s*$/

function parseJSON5(source) {
  let i = 0
  const fail = () => {
    throw new Error('JSON5: entrada no válida')
  }
  const skip = () => {
    for (;;) {
      while (i < source.length && /\s/.test(source[i])) i++
      if (source.startsWith('//', i)) {
        const end = source.indexOf('\n', i)
        i = end < 0 ? source.length : end
        continue
      }
      if (source.startsWith('/*', i)) {
        const end = source.indexOf('*/', i + 2)
        if (end < 0) fail()
        i = end + 2
        continue
      }
      break
    }
  }
  const parseString = () => {
    const quote = source[i++]
    let out = ''
    while (i < source.length) {
      const ch = source[i++]
      if (ch === quote) return out
      if (ch === '\n' || ch === '\r') fail()
      if (ch !== '\\') {
        out += ch
        continue
      }
      const esc = source[i++]
      if (esc === 'u') {
        const hex = source.slice(i, i + 4)
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail()
        out += String.fromCharCode(parseInt(hex, 16))
        i += 4
      } else if (esc === 'x') {
        const hex = source.slice(i, i + 2)
        if (!/^[0-9a-fA-F]{2}$/.test(hex)) fail()
        out += String.fromCharCode(parseInt(hex, 16))
        i += 2
      } else if (esc === 'n') out += '\n'
      else if (esc === 'r') out += '\r'
      else if (esc === 't') out += '\t'
      else if (esc === 'b') out += '\b'
      else if (esc === 'f') out += '\f'
      else if (esc === 'v') out += '\v'
      else if (esc === '0') out += '\0'
      else if (esc === '\n') continue
      else if (esc === '\r') {
        if (source[i] === '\n') i++
      } else out += esc
    }
    return fail()
  }
  const parseIdentifier = () => {
    const m = /^[A-Za-z_$][\w$]*/.exec(source.slice(i))
    if (!m) fail()
    i += m[0].length
    return m[0]
  }
  const parseValue = () => {
    skip()
    const ch = source[i]
    if (ch === '{') {
      i++
      const obj = {}
      for (;;) {
        skip()
        if (source[i] === '}') {
          i++
          return obj
        }
        const key = source[i] === '"' || source[i] === "'" ? parseString() : parseIdentifier()
        skip()
        if (source[i++] !== ':') fail()
        const value = parseValue()
        if (!['__proto__', 'constructor', 'prototype'].includes(key)) obj[key] = value
        skip()
        if (source[i] === ',') {
          i++
          continue
        }
        if (source[i] === '}') {
          i++
          return obj
        }
        fail()
      }
    }
    if (ch === '[') {
      i++
      const arr = []
      for (;;) {
        skip()
        if (source[i] === ']') {
          i++
          return arr
        }
        arr.push(parseValue())
        skip()
        if (source[i] === ',') {
          i++
          continue
        }
        if (source[i] === ']') {
          i++
          return arr
        }
        fail()
      }
    }
    if (ch === '"' || ch === "'") return parseString()
    const number = /^[+-]?(?:0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(source.slice(i))
    if (number) {
      i += number[0].length
      const raw = number[0]
      const sign = raw.startsWith('-') ? -1 : 1
      const body = raw.replace(/^[+-]/, '')
      return body.startsWith('0x') || body.startsWith('0X')
        ? sign * parseInt(body.slice(2), 16)
        : sign * Number(body)
    }
    const ident = parseIdentifier()
    if (ident === 'true') return true
    if (ident === 'false') return false
    if (ident === 'null') return null
    if (ident === 'Infinity') return Infinity
    if (ident === 'NaN') return NaN
    return fail()
  }
  const result = parseValue()
  skip()
  if (i < source.length) fail()
  return result
}

function findStyleSeparator(text) {
  let codeTicks = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\') {
      i++
      continue
    }
    if (text[i] === '`') {
      let ticks = 1
      while (text[i + ticks] === '`') ticks++
      if (codeTicks === ticks) codeTicks = 0
      else if (!codeTicks && text.indexOf('`'.repeat(ticks), i + ticks) >= 0) codeTicks = ticks
      i += ticks - 1
      continue
    }
    if (!codeTicks && text[i] === '~' && !/[~=]/.test(text[i - 1] || '') && text.slice(i).search(CELL_STYLE_SEPARATOR) === 0) {
      return i
    }
  }
  return -1
}

function parseStyleDirective(directive) {
  const inlineMatch = directive.match(/\{[\s\S]*\}/)
  const inline = inlineMatch?.[0]
  const classPart = inlineMatch ? directive.replace(inlineMatch[0], '') : directive
  const classes = Array.from(classPart.matchAll(/\.([^\s.{}]+)/g), (match) => match[1])
  let style = {}
  if (inline) {
    try {
      const value = parseJSON5(inline)
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        style = Object.fromEntries(Object.entries(value).filter(([, v]) => typeof v === 'string' || typeof v === 'number'))
      }
    } catch {
      // Estilo en línea inválido: se ignora, como en el plugin.
    }
  }
  return { classes, style }
}

export function parseCell(raw) {
  const trimmed = raw.trim()
  const separator = findStyleSeparator(raw)
  const hasStyle = separator >= 0
  const visible = hasStyle ? raw.slice(0, separator) : raw
  const directive = hasStyle ? raw.slice(separator + 1) : ''
  const { classes, style } = hasStyle ? parseStyleDirective(directive) : { classes: [], style: {} }
  const dashCandidate = visible.trim()
  let align
  if (DASH_ONLY.test(dashCandidate)) {
    const left = dashCandidate.startsWith(':')
    const right = dashCandidate.endsWith(':')
    if (left && right) align = 'center'
    else if (right) align = 'right'
    else if (left) align = 'left'
  }
  return {
    raw,
    trimmed,
    visible,
    mergeLeft: visible.trim() === MERGE_LEFT,
    mergeUp: visible.trim() === MERGE_UP,
    dashOnly: DASH_ONLY.test(visible.trim()),
    hasStyle,
    classes,
    style,
    align,
  }
}

function splitTableSource(source) {
  return source
    .split('\n')
    .map((line) => {
      const cells = []
      let start = 0
      for (let i = 0; i < line.length; i++) {
        if (line[i] === '\\') {
          i++
          continue
        }
        if (line[i] === '|') {
          cells.push(line.slice(start, i).trim())
          start = i + 1
        }
      }
      if (!cells.length) return []
      cells.push(line.slice(start).trim())
      if (cells.length && cells[0] === '') cells.shift()
      if (cells.length && cells[cells.length - 1] === '') cells.pop()
      return cells
    })
    .filter((row) => row.length > 0)
}

function findDelimiterRow(grid) {
  return grid.findIndex((row) => row.length > 0 && row.every((cell) => parseCell(cell).dashOnly))
}

function findHeaderColumn(grid) {
  if (!grid.length) return -1
  const width = Math.max(...grid.map((r) => r.length))
  for (let col = 0; col < width; col++) {
    let sawDash = false
    const allDash = grid.every((row) => {
      if (col >= row.length) return true
      const parsed = parseCell(row[col])
      if (parsed.dashOnly) sawDash = true
      return parsed.dashOnly || (col > 0 && parsed.mergeLeft)
    })
    if (sawDash && allDash) return col
  }
  return -1
}

export function parseSheet(source) {
  const lines = source.split('\n')
  const separator = lines.findIndex((line) => /^---(?:\s*~.*)?\s*$/.test(line))
  let metadata = {}
  let tableStyle
  let tableSource = source
  if (separator >= 0) {
    const metaSource = lines.slice(0, separator).join('\n').trim()
    if (metaSource) {
      const parsed = parseJSON5(metaSource)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Metadata must be a JSON object')
      }
      metadata = parsed
    }
    const styleSource = lines[separator].match(/^---\s*~(.*)$/)?.[1]
    if (styleSource) tableStyle = parseStyleDirective(styleSource)
    tableSource = lines.slice(separator + 1).join('\n')
  }
  const sourceGrid = splitTableSource(tableSource)
  if (!sourceGrid.length) throw new Error('No table rows found')
  const width = Math.max(...sourceGrid.map((row) => row.length))
  const normalized = sourceGrid.map((row) =>
    Array.from({ length: width }, (_, col) => row[col] ?? '')
  )
  const delimiter = findDelimiterRow(normalized)
  const visual = normalized.filter((_, row) => row !== delimiter)
  const headerColumn = findHeaderColumn(visual)
  const classes = metadata.classes && typeof metadata.classes === 'object' && !Array.isArray(metadata.classes)
    ? metadata.classes
    : undefined
  const options = {
    classes,
    tableStyle,
    columns: delimiter >= 0 ? normalized[delimiter].map(parseCell) : undefined,
    rows: headerColumn >= 0 ? visual.map((row) => parseCell(row[headerColumn])) : undefined,
  }
  return { visual, delimiter, headerColumn, options }
}

function stylePropertyName(key) {
  return key.startsWith('--') ? key : key.replace(/[A-Z]/g, (char) => '-' + char.toLowerCase())
}

function applyCellStyle(el, parsed, groups, options) {
  for (const group of [...groups, parsed]) {
    if (!group) continue
    if (group.align) el.style.setProperty('text-align', group.align)
    for (const name of group.classes || []) {
      el.classList.add(name)
      const style = options.classes?.[name]
      if (style && typeof style === 'object' && !Array.isArray(style)) {
        for (const [key, value] of Object.entries(style)) {
          if (typeof value === 'string' || typeof value === 'number') {
            el.style.setProperty(stylePropertyName(key), String(value))
          }
        }
      }
    }
    if (group.style && typeof group.style === 'object') {
      for (const [key, value] of Object.entries(group.style)) {
        if (typeof value === 'string' || typeof value === 'number') {
          el.style.setProperty(stylePropertyName(key), String(value))
        }
      }
    }
  }
}

export function renderSheet(source, renderInline) {
  const root = document.createElement('div')
  root.className = 'md-sheet'
  let model
  try {
    model = parseSheet(source)
  } catch (error) {
    root.className = 'md-sheet md-sheet-error'
    root.textContent = `Sheets Extended: ${error instanceof Error ? error.message : String(error)}`
    return root
  }
  const { visual, delimiter, headerColumn, options } = model
  const scroll = document.createElement('div')
  scroll.className = 'md-sheet-scroll'
  scroll.tabIndex = 0
  scroll.setAttribute('role', 'region')
  scroll.setAttribute('aria-label', 'Tabla sheet')
  const table = document.createElement('table')
  table.className = 'md-sheet-table'
  if (options.tableStyle?.classes?.length) table.classList.add(...options.tableStyle.classes)
  const head = table.createTHead()
  const body = table.createTBody()
  const grid = []
  const parsedGrid = []
  for (let row = 0; row < visual.length; row++) {
    const isHeader = delimiter >= 0 && row < delimiter
    const tr = (isHeader ? head : body).insertRow()
    const cells = []
    const parsedCells = []
    for (const raw of visual[row]) {
      const cell = tr.insertCell()
      if (isHeader) {
        // insertCell crea <td>; en una tabla semántica la cabecera es <th>.
        const th = document.createElement('th')
        th.dir = 'auto'
        cell.replaceWith(th)
        const parsed = parseCell(raw)
        th.innerHTML = parsed.visible.trim() ? renderInline(parsed.visible) : ''
        cells.push({ el: th, parsed })
        parsedCells.push(parsed)
        continue
      }
      cell.dir = 'auto'
      const parsed = parseCell(raw)
      cell.innerHTML = parsed.visible.trim() ? renderInline(parsed.visible) : ''
      cells.push({ el: cell, parsed })
      parsedCells.push(parsed)
    }
    grid.push(cells)
    parsedGrid.push(parsedCells)
  }
  const anchor = grid.map((row) => row.map(() => null))
  const origins = new WeakMap()
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      const cell = grid[r][c]
      const p = parsedGrid[r][c]
      if (headerColumn >= 0 && c === headerColumn) {
        cell.el.classList.add('sheets-hidden-cell')
        anchor[r][c] = c > 0 ? anchor[r][c - 1] : null
        continue
      }
      const above = r > 0 ? anchor[r - 1][c] : null
      const rowGroup = cell.el.parentElement?.parentElement
      const canMergeUp =
        above &&
        rowGroup?.tagName === 'TBODY' &&
        above.el.parentElement?.parentElement === rowGroup &&
        above.el.tagName !== 'TH'
      let cellAnchor = null
      if (p.mergeLeft && c > 0 && anchor[r][c - 1]) {
        cellAnchor = anchor[r][c - 1]
        cell.el.classList.add('sheets-hidden-cell')
      } else if (p.mergeUp && canMergeUp) {
        cellAnchor = above
        cell.el.classList.add('sheets-hidden-cell')
      } else if (canMergeUp && c > 0 && anchor[r][c - 1] && above === anchor[r][c - 1]) {
        cellAnchor = above
        cell.el.classList.add('sheets-hidden-cell')
      } else {
        cellAnchor = cell
        origins.set(cell.el, { row: r, col: c })
      }
      anchor[r][c] = cellAnchor
      if (cellAnchor !== cell && cellAnchor) {
        const origin = origins.get(cellAnchor.el)
        if (origin) {
          cellAnchor.el.classList.add('sheets-merged-anchor')
          const crossesDash = headerColumn > origin.col && headerColumn < c
          cellAnchor.el.colSpan = Math.max(
            cellAnchor.el.colSpan || 1,
            c - origin.col + 1 - (crossesDash ? 1 : 0)
          )
          cellAnchor.el.rowSpan = Math.max(cellAnchor.el.rowSpan || 1, r - origin.row + 1)
        }
      } else {
        if (headerColumn > 0 && c < headerColumn) cell.el.classList.add('sheets-row-header')
        const groups = [options.tableStyle, options.rows?.[r], options.columns?.[c]]
        applyCellStyle(cell.el, p, groups, options)
      }
    }
  }
  scroll.append(table)
  root.append(scroll)
  return root
}
