const assert = require('node:assert/strict')
const { test } = require('node:test')

test('interpreta tablas sheet con metadatos JSON5, estilos y delimitadores', async () => {
  const { parseSheet, parseCell } = await import('../src/lib/sheet.js')
  const source = `{
  classes:
	{
   class1: {
      "text-align": "center",
      "color": "#fff",
    },
   class5: {
      "background": "#a3ffe4",
    },
  }
}
---
| -: ~.class1 | -: ~.class1 | -: ~.class1 |
| Etiqueta~.class5 | Subnet: x.0.0.0 | < |
| ^ | /1 | /2 |
| celda~.class5 {"color": "#000"} | valor | otro |`

  const model = parseSheet(source)
  assert.equal(model.delimiter, 0)
  assert.equal(model.headerColumn, -1)
  assert.equal(model.visual.length, 3)
  assert.equal(model.visual[0].length, 3)
  assert.deepEqual(model.options.columns.map((c) => c.align), ['right', 'right', 'right'])
  assert.deepEqual(model.options.classes.class5, { background: '#a3ffe4' })

  const first = parseCell(model.visual[0][0])
  assert.equal(first.visible, 'Etiqueta')
  assert.deepEqual(first.classes, ['class5'])
  assert.equal(first.hasStyle, true)

  const inline = parseCell('celda~.class5 {"color": "#000"}')
  assert.equal(inline.visible, 'celda')
  assert.deepEqual(inline.classes, ['class5'])
  assert.deepEqual(inline.style, { color: '#000' })
  assert.equal(parseCell('<').mergeLeft, true)
  assert.equal(parseCell('^').mergeUp, true)
  assert.throws(() => parseSheet('{ classes: \n---\n| a |'), /JSON5/)
  assert.throws(() => parseSheet('{ classes: {} }\n---\n'), /No table rows/)
})
