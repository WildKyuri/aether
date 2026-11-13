// Puente con Electron. Si la app se abre fuera de Electron, no hay vault.
const bridge = typeof window !== 'undefined' ? window.aether?.vault : null

export const hasVault = !!bridge
export const vault = bridge
export const platform = typeof window !== 'undefined' ? window.aether?.platform : null

export const chooseVault = () => (bridge ? bridge.chooseVault() : Promise.resolve({ ok: false }))

export const assetUrl = (rel) => (rel && bridge ? bridge.assetUrl(rel) : '')

export const IMAGE_RE = /\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i
export const VIDEO_RE = /\.(mp4|webm|mov|mkv)$/i

export const fileExt = (name = '') => {
  const m = /\.([a-z0-9]+)$/i.exec(name)
  return m ? m[1].toLowerCase() : ''
}
