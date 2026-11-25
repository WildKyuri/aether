const COLORS = ['#7dd3fc', '#c4b5fd', '#6ee7b7', '#fbbf24', '#fb7185', '#67e8f9', '#f0abfc', '#a3e635']

const unique = (values) => [...new Set(values.filter(Boolean))]

export function parseRefs(value = '') {
  return String(value)
    .split(',')
    .map((ref) => ref.trim())
    .filter(Boolean)
    .map((ref) => {
      const clean = ref.replace(/^HEAD -> /, '')
      const kind = clean.startsWith('tag: ')
        ? 'tag'
        : clean.startsWith('origin/') || clean.startsWith('remotes/')
          ? 'remote'
          : 'branch'
      return { label: clean.replace(/^tag: /, '').replace(/^remotes\//, ''), kind }
    })
}

// Calcula carriles únicamente desde hashes y padres reales. No infiere enlaces
// por fecha, posición o nombre de rama.
export function buildCommitGraph(commits = []) {
  let lanes = []
  let nextColor = 0
  const colorForNewLane = () => COLORS[nextColor++ % COLORS.length]
  const rows = []

  for (const commit of commits) {
    let lane = lanes.findIndex((item) => item.hash === commit.hash)
    const hasIncoming = lane >= 0
    if (lane < 0) {
      lane = lanes.findIndex((item) => !item.hash)
      const entry = { hash: commit.hash, color: colorForNewLane() }
      if (lane < 0) {
        lane = lanes.length
        lanes.push(entry)
      } else {
        lanes[lane] = entry
      }
    }

    const current = lanes.map((item) => ({ ...item }))
    const nodeColor = current[lane]?.color || colorForNewLane()
    const parents = unique(commit.parents || [])
    let next = current.filter((_, index) => index !== lane)

    if (parents[0]) {
      const existing = next.findIndex((item) => item.hash === parents[0])
      if (existing < 0) next.splice(Math.min(lane, next.length), 0, { hash: parents[0], color: nodeColor })
    }
    for (let index = 1; index < parents.length; index += 1) {
      const parent = parents[index]
      if (next.some((item) => item.hash === parent)) continue
      next.splice(Math.min(lane + index, next.length), 0, {
        hash: parent,
        color: colorForNewLane(),
      })
    }

    const segments = []
    for (let index = 0; index < current.length; index += 1) {
      if (index === lane) continue
      const target = next.findIndex((item) => item.hash === current[index].hash)
      if (target >= 0) {
        segments.push({ from: index, to: target, color: current[index].color, kind: 'pass' })
      }
    }
    for (const parent of parents) {
      const target = next.findIndex((item) => item.hash === parent)
      if (target >= 0) {
        segments.push({
          from: lane,
          to: target,
          color: next[target].color,
          kind: target === lane ? 'line' : 'branch',
        })
      }
    }

    rows.push({
      ...commit,
      lane,
      color: nodeColor,
      hasIncoming,
      segments,
      laneCount: Math.max(current.length, next.length, 1),
      refsList: parseRefs(commit.refs),
    })
    lanes = next
  }

  return rows
}
