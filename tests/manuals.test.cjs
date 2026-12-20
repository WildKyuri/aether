const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')

test('migra, edita y manda a la papelera los manuales sin pisar notas', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-manuales-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  process.env.AETHER_VAULT = root
  fs.mkdirSync(path.join(root, '.obsidian'))
  fs.writeFileSync(path.join(root, '.obsidian/app.json'), '{"trashOption":"local"}')
  const manuals = require('../electron/manuals.cjs')
  const dir = path.join(root, manuals.FOLDER)
  fs.mkdirSync(dir, { recursive: true })

  const title = 'Guía de prueba'
  const body = '\n  Espacios y {{key:Ctrl}}.\r\n\n```js\nconst n = 1;\n```\n\n'
  const existing = path.join(dir, `${title}.md`)
  fs.writeFileSync(existing, 'Ya existía.')
  const legacy = [{ title, body, updatedAt: 1_795_694_400_000 }]
  const migrated = manuals.list({ legacy }).find((entry) => entry.body === body)
  assert.equal(migrated.title, title)
  assert.equal(migrated.id, `${title} (2).md`)
  assert.equal(migrated.updatedAt, legacy[0].updatedAt)
  assert.equal(fs.readFileSync(existing, 'utf8'), 'Ya existía.')
  assert.equal(manuals.list({ legacy }).length, 2)

  const file = path.join(dir, migrated.id)
  fs.appendFileSync(file, 'Editado en Obsidian.\n')
  assert.throws(() => manuals.save({ ...migrated, body: 'Intento con datos viejos' }), /cambió/)
  const updated = manuals.list().find((entry) => entry.id === migrated.id)
  assert.equal(updated.body, `${body}Editado en Obsidian.\n`)
  assert.equal(manuals.save({ ...updated, title: 'Título nuevo', body: 'Texto nuevo\n' }), migrated.id)
  const renamed = manuals.list().find((entry) => entry.id === migrated.id)
  assert.equal(renamed.title, 'Título nuevo')
  assert.equal(renamed.body, 'Texto nuevo\n')
  await assert.rejects(async () => manuals.trash(renamed.id, updated.revision), /cambió/)
  await manuals.trash(renamed.id, renamed.revision)
  assert.match(fs.readFileSync(path.join(root, '.trash', manuals.FOLDER, renamed.id), 'utf8'), /Texto nuevo/)
  assert.equal(manuals.list({ defaults: legacy }).length, 1)
  assert.throws(() => manuals.save({ ...renamed, id: '../../Fuera.md' }), /no válido/)

  fs.symlinkSync(existing, path.join(dir, 'Enlace.md'))
  assert.equal(manuals.list().length, 1)
  assert.throws(() => manuals.save({ ...renamed, id: 'Enlace.md' }), { code: 'ELOOP' })
  const last = manuals.list()[0]
  await manuals.trash(last.id, last.revision)
  assert.deepEqual(manuals.list({ defaults: legacy }), [])
})
