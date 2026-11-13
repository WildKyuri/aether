import { assetUrl, fileExt, VIDEO_RE } from '../lib/api'

const GIF = new Set(['gif', 'webp', 'apng'])

/**
 * Portada de una sección: imagen, gif animado o vídeo en bucle.
 * `rel` es la ruta dentro del vault.
 */
export default function Cover({ rel, position = '50% 50%', className = '', animate = true, children }) {
  if (!rel) return null
  const url = assetUrl(rel)
  const ext = fileExt(rel)
  const isVideo = VIDEO_RE.test(rel)
  const animated = GIF.has(ext)

  return (
    <div className={`cover absolute inset-0 overflow-hidden ${className}`}>
      {isVideo ? (
        <video className="h-full w-full object-cover" src={url} autoPlay loop muted playsInline />
      ) : (
        <img
          className={`h-full w-full object-cover ${animate && !animated ? 'animate-drift' : ''}`}
          src={url}
          alt=""
          draggable={false}
          style={{ objectPosition: position }}
        />
      )}
      {children}
    </div>
  )
}
