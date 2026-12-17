const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const test = require('node:test')

test('paths devuelve imágenes y PDF para el buscador y omite vídeos y carpetas internas', async (t) => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'aether-media-'))
  const root = path.join(temp, 'vault')
  t.after(() => fs.rm(temp, { recursive: true, force: true }))
  await fs.mkdir(path.join(root, 'Sub'), { recursive: true })
  await fs.mkdir(path.join(root, '.obsidian'))
  await fs.mkdir(path.join(root, '.trash'))
  await fs.writeFile(path.join(root, 'alfa.png'), 'imagen')
  await fs.writeFile(path.join(root, 'alfa.pdf'), 'pdf')
  await fs.writeFile(path.join(root, 'alfa.mp4'), 'video')
  await fs.writeFile(path.join(root, 'alfa.md'), '# nota')
  await fs.writeFile(path.join(root, 'Sub', 'Alfa Dos.pdf'), 'pdf')
  await fs.writeFile(path.join(root, '.obsidian', 'alfa.pdf'), 'oculto')
  await fs.writeFile(path.join(root, '.trash', 'alfa.pdf'), 'papelera')

  process.env.AETHER_VAULT = root
  const vault = require('../electron/vault.cjs')

  const byName = await vault.paths('alfa')
  assert.deepEqual(
    byName.files.map(({ rel, kind }) => `${kind}:${rel}`).sort(),
    ['image:alfa.png', 'pdf:Sub/Alfa Dos.pdf', 'pdf:alfa.pdf'],
  )
  assert.deepEqual(await vault.paths(''), {
    folders: [{ rel: 'Sub', name: 'Sub', parent: '.', count: 0 }],
    files: [],
  })
})
