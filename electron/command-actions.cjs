/*
 * Acciones de la paleta que necesitan procesos del sistema.
 *
 * Las funciones de ~/.config/fish/functions no se modifican: fish las carga
 * por autoload y Aether solo les pasa argumentos. `oexport` sigue usando
 * Better Export PDF dentro de Obsidian, pero la nota se elige en Aether.
 */
const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const vault = require('./vault.cjs')

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function which(command) {
  for (const dir of String(process.env.PATH || '').split(path.delimiter)) {
    if (!dir) continue
    const file = path.join(dir, command)
    try {
      fs.accessSync(file, fs.constants.X_OK)
      return file
    } catch {
      /* sigue buscando */
    }
  }
  return null
}

function run(command, args, { env, timeout = 30_000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    const append = (current, chunk) => (current + chunk).slice(-1024 * 1024)
    child.stdout.on('data', (chunk) => {
      stdout = append(stdout, String(chunk))
    })
    child.stderr.on('data', (chunk) => {
      stderr = append(stderr, String(chunk))
    })
    const timer = setTimeout(() => {
      child.kill('SIGTERM')
      reject(new Error(`La acción excedió ${Math.round(timeout / 1000)} segundos.`))
    }, timeout)
    child.once('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.once('exit', (code, signal) => {
      clearTimeout(timer)
      if (code === 0) resolve({ stdout, stderr })
      else {
        const detail = (stderr || stdout).trim().split('\n').slice(-4).join('\n')
        reject(new Error(detail || `El proceso terminó con código ${code ?? signal}.`))
      }
    })
  })
}

async function obsidianRunning() {
  const pgrep = which('pgrep')
  if (!pgrep) return false
  try {
    await run(pgrep, ['-f', 'obsidian/app.asar'], { timeout: 3_000 })
    return true
  } catch {
    return false
  }
}

async function ensureObsidian(rel) {
  if (await obsidianRunning()) return
  const executable = which('obsidian')
  if (!executable) throw new Error('No se encontró el comando `obsidian`.')

  const child = spawn(executable, ['vault=obsidian', 'open', `path=${rel}`], {
    detached: true,
    stdio: 'ignore',
  })
  child.unref()

  for (let i = 0; i < 60; i += 1) {
    if (await obsidianRunning()) {
      // El proceso aparece antes de que el renderer y los plugins estén listos.
      await sleep(7_000)
      return
    }
    await sleep(500)
  }
  throw new Error('Obsidian no terminó de iniciar.')
}

let exportRunning = false

async function exportPdf(rel, options = {}) {
  if (exportRunning) throw new Error('Ya hay una exportación en curso.')
  const normalized = String(rel || '').replace(/^\/+/, '')
  if (!/\.md$/i.test(normalized)) throw new Error('Elige una nota Markdown.')
  // `abs` valida que la ruta permanezca dentro del vault.
  const absolute = vault.abs(normalized)
  if (!fs.existsSync(absolute)) throw new Error(`No existe la nota: ${normalized}`)

  const fish = which('fish')
  if (!fish) throw new Error('No se encontró fish; `oexport` no está disponible.')

  exportRunning = true
  try {
    await ensureObsidian(normalized)
    const argv = [normalized]
    if (options.output) {
      const output = path.resolve(String(options.output))
      argv.push(output)
    }
    if (options.withTheme === false) argv.push('--sin-tema')

    const script = [
      'type -q oexport',
      'or begin',
      'echo "No se encontró ~/.config/fish/functions/oexport.fish" >&2',
      'exit 127',
      'end',
      'oexport $argv',
    ].join('; ')
    // fish entrega los argumentos posteriores a `-c <script>` directamente en
    // `$argv` (no reserva un $0 como sh).
    const result = await run(fish, ['-c', script, ...argv], {
      env: { OBSIDIAN_VAULT: vault.ROOT },
      timeout: 6 * 60_000,
    })
    const log = `${result.stdout}\n${result.stderr}`.trim()
    const output =
      [...log.matchAll(/listo:\s+(.+?\.pdf)(?:\s+\(|$)/g)].at(-1)?.[1] ||
      (options.output ? path.resolve(String(options.output)) : null)
    return { ok: true, rel: normalized, output, log }
  } finally {
    exportRunning = false
  }
}

module.exports = { exportPdf }
