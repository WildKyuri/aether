/*
 * Empaquetado del AppImage.
 *
 * electron-builder crea un enlace simbólico para el icono dentro de su carpeta
 * de trabajo (direcciones.output). NTFS y otros sistemas montados sin soporte
 * de symlinks fallan con ENOENT. Si `release/` no admite enlaces, se compila
 * en ~/.cache/aether-build y se copian al proyecto solo los artefactos.
 */
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const root = path.join(__dirname, '..')
const release = path.join(root, 'release')

function supportsSymlinks(dir) {
  const probe = path.join(dir, '.symlink-probe')
  const target = path.join(dir, '.symlink-probe-target')
  try {
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(target, '')
    fs.symlinkSync('.symlink-probe-target', probe)
    return true
  } catch {
    return false
  } finally {
    for (const file of [probe, target]) {
      try {
        fs.rmSync(file, { force: true })
      } catch {
        /* nada que limpiar */
      }
    }
  }
}

const cache = path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'aether-build')
const output = supportsSymlinks(release) ? release : cache
const builder = path.join(root, 'node_modules', '.bin', 'electron-builder')

if (output !== release) {
  console.log(`release/ no admite symlinks; se compila en ${cache}`)
  fs.rmSync(output, { recursive: true, force: true })
}

execFileSync(builder, ['--linux', 'AppImage', `--config.directories.output=${output}`], {
  cwd: root,
  stdio: 'inherit',
})

if (output !== release) {
  fs.mkdirSync(release, { recursive: true })
  for (const name of fs.readdirSync(output)) {
    if (name.endsWith('.AppImage') || name === 'latest-linux.yml') {
      // No se escribe encima del AppImage directamente: si la versión anterior
      // está abierta, NTFS responde ETXTBSY. Copiar a un vecino y renombrarlo
      // reemplaza la entrada de forma atómica sin cerrar la aplicación vigente.
      const destination = path.join(release, name)
      const temporary = path.join(release, `.${name}.new`)
      fs.rmSync(temporary, { force: true })
      fs.copyFileSync(path.join(output, name), temporary)
      fs.renameSync(temporary, destination)
      console.log(`copiado a release/${name}`)
    }
  }
}
