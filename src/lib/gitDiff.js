const hunkPattern = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/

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
  const files = []
  let file = null
  let oldLine = 0
  let newLine = 0
  let removed = []
  let added = []

  const ensureFile = () => {
    if (!file) {
      file = { oldPath: '', newPath: '', header: [], rows: [] }
      files.push(file)
    }
    return file
  }

  for (const line of String(text).split('\n')) {
    if (line.startsWith('diff --git ')) {
      if (file) flushChanges(file.rows, removed, added)
      const match = line.match(/^diff --git a\/(.+) b\/(.+)$/)
      file = {
        oldPath: match?.[1] || '',
        newPath: match?.[2] || '',
        header: [line],
        rows: [],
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
  return files.filter((item) => item.header.some(Boolean) || item.rows.length)
}

export function unifiedRows(files = []) {
  const rows = []
  for (const file of files) {
    rows.push({ type: 'file', oldLine: null, newLine: null, text: file.newPath || file.oldPath || 'Diff' })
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
