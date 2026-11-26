const hunkPattern = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/
const MAX_DIFF_CHARS = 3_000_000
const MAX_DIFF_ROWS = 4_000

function flushChanges(rows, removed, added) {
  const length = Math.max(removed.length, added.length)
  for (let index = 0; index < length; index += 1) {
    const left = removed[index] || null
    const right = added[index] || null
    rows.push({
      type: left && right ? 'change' : left ? 'delete' : 'add',
      oldLine: left?.number ?? null,
      newLine: right?.number ?? null,
      oldText: left?.text ?? '',
      newText: right?.text ?? '',
    })
  }
  removed.length = 0
  added.length = 0
}

export function parseGitDiff(text = '') {
  const source = String(text)
  const clipped = source.slice(0, MAX_DIFF_CHARS)
  const files = []
  let file = null
  let oldLine = 0
  let newLine = 0
  let removed = []
  let added = []

  const ensureFile = () => {
    if (!file) {
      file = { oldPath: '', newPath: '', header: [], rows: [], status: 'modified', binary: false }
      files.push(file)
    }
    return file
  }

  for (const line of clipped.split('\n')) {
    if (line.startsWith('diff --git ')) {
      if (file) flushChanges(file.rows, removed, added)
      oldLine = 0
      newLine = 0
      const match = line.match(/^diff --git a\/(.+) b\/(.+)$/)
      file = {
        oldPath: match?.[1] || '',
        newPath: match?.[2] || '',
        header: [line],
        rows: [],
        status: 'modified',
        binary: false,
      }
      files.push(file)
      continue
    }
    const current = ensureFile()
    const hunk = line.match(hunkPattern)
    if (hunk) {
      flushChanges(current.rows, removed, added)
      oldLine = Number(hunk[1])
      newLine = Number(hunk[2])
      current.rows.push({ type: 'hunk', oldText: line, newText: line, oldLine: null, newLine: null })
      continue
    }
    if (!oldLine && !newLine) {
      current.header.push(line)
      if (line.startsWith('--- ')) current.oldPath = line.slice(4).replace(/^a\//, '')
      if (line.startsWith('+++ ')) current.newPath = line.slice(4).replace(/^b\//, '')
      if (line.startsWith('new file mode ')) current.status = 'added'
      if (line.startsWith('deleted file mode ')) current.status = 'deleted'
      if (line.startsWith('rename from ')) current.status = 'renamed'
      if (line.startsWith('rename to ')) current.status = 'renamed'
      if (/^(Binary files|Archivo binario)/.test(line)) current.binary = true
      continue
    }
    if (line.startsWith('-') && !line.startsWith('---')) {
      removed.push({ number: oldLine, text: line.slice(1) })
      oldLine += 1
      continue
    }
    if (line.startsWith('+') && !line.startsWith('+++')) {
      added.push({ number: newLine, text: line.slice(1) })
      newLine += 1
      continue
    }
    flushChanges(current.rows, removed, added)
    if (line.startsWith(' ')) {
      current.rows.push({
        type: 'context',
        oldLine,
        newLine,
        oldText: line.slice(1),
        newText: line.slice(1),
      })
      oldLine += 1
      newLine += 1
    } else if (line === '\\ No newline at end of file') {
      current.rows.push({ type: 'meta', oldLine: null, newLine: null, oldText: line, newText: line })
    } else {
      current.header.push(line)
    }
  }
  if (file) flushChanges(file.rows, removed, added)
  const result = []
  let remaining = MAX_DIFF_ROWS
  let truncated = source.length > MAX_DIFF_CHARS
  for (const item of files.filter((entry) => entry.header.some(Boolean) || entry.rows.length)) {
    if (remaining <= 0) {
      truncated = true
      break
    }
    if (item.rows.length > remaining) truncated = true
    result.push({ ...item, rows: item.rows.slice(0, remaining) })
    remaining -= Math.min(item.rows.length, remaining)
  }
  result.truncated = truncated
  return result
}

export function unifiedRows(files = []) {
  const rows = []
  for (const file of files) {
    rows.push({
      type: 'file',
      oldLine: null,
      newLine: null,
      text: file.newPath || file.oldPath || 'Diff',
      path: file.newPath || file.oldPath || '',
      oldPath: file.oldPath || '',
      status: file.status,
      binary: file.binary,
    })
    for (const row of file.rows) {
      if (row.type === 'hunk' || row.type === 'meta') {
        rows.push({ ...row, text: row.newText })
      } else if (row.type === 'delete' || row.type === 'change') {
        rows.push({ type: 'delete', oldLine: row.oldLine, newLine: null, text: row.oldText })
      }
      if (row.type === 'add' || row.type === 'change') {
        rows.push({ type: 'add', oldLine: null, newLine: row.newLine, text: row.newText })
      } else if (row.type === 'context') {
        rows.push({ type: 'context', oldLine: row.oldLine, newLine: row.newLine, text: row.oldText })
      }
    }
  }
  return rows
}
