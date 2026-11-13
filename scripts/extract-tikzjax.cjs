#!/usr/bin/env node
// Extrae el script de TikZJax que viene dentro del plugin de Obsidian.
// El plugin guarda todo el motor (wasm, paquetes TeX y caché) como una cadena
// de plantilla en main.js; aquí se saca tal cual a public/tikzjax.js.
//
// Uso:
//   node scripts/extract-tikzjax.cjs [ruta/al/main.js]
// Por defecto lee el plugin instalado en el vault de casa.

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const DEFAULT_PLUGIN = path.join(
  os.homedir(),
  'all-in/obsidian/.obsidian/plugins/obsidian-tikzjax/main.js'
)
const source = path.resolve(
  process.argv[2] || process.env.AETHER_TIKZ_PLUGIN || process.env.HQ_TIKZ_PLUGIN || DEFAULT_PLUGIN
)
const target = path.join(__dirname, '..', 'public', 'tikzjax.js')

if (!fs.existsSync(source)) {
  console.error(`No existe el plugin de TikZJax: ${source}`)
  process.exit(1)
}

const bundle = fs.readFileSync(source, 'utf8')
const start = bundle.indexOf('var tikzjax_default = `')
if (start < 0) {
  console.error('No se encontró tikzjax_default en main.js')
  process.exit(1)
}

// La cadena usa comillas invertidas escapadas dentro del propio código, así que
// se recorre carácter a carácter: una barra invierte el siguiente y solo una
// comilla sin escapar cierra el literal.
const literalStart = start + 'var tikzjax_default = '.length
let i = literalStart + 1
while (i < bundle.length) {
  if (bundle[i] === '\\') {
    i += 2
    continue
  }
  if (bundle[i] === '`') break
  i++
}
if (i >= bundle.length) {
  console.error('No se pudo encontrar el cierre de tikzjax_default')
  process.exit(1)
}

const literal = bundle.slice(literalStart, i + 1)
let script
try {
  script = new Function(`return ${literal}`)()
} catch (error) {
  console.error(`No se pudo evaluar tikzjax_default: ${error.message}`)
  process.exit(1)
}

if (typeof script !== 'string' || !script.includes('text/tikz')) {
  console.error('El contenido extraído no parece el motor de TikZJax')
  process.exit(1)
}

fs.mkdirSync(path.dirname(target), { recursive: true })
fs.writeFileSync(target, script)
console.log(`TikZJax: ${(script.length / 1024 / 1024).toFixed(2)} MB → ${target}`)
