import { useEffect, useRef } from 'react'
import { assetUrl, fileExt, VIDEO_RE } from '../lib/api'

const GIF = new Set(['gif', 'webp', 'apng'])

/**
 * Portada de una sección: imagen, gif animado o vídeo en bucle.
 * `rel` es la ruta dentro del vault.
 */
export default function Cover({
  rel,
  position = '50% 50%',
  className = '',
  animate = true,
  active = true,
  children,
}) {
  const videoRef = useRef(null)
  const url = assetUrl(rel)
  const ext = fileExt(rel)
  const isVideo = VIDEO_RE.test(rel)
  const animated = GIF.has(ext)

  useEffect(() => {
    if (!isVideo || !videoRef.current) return
    if (active) videoRef.current.play().catch(() => {})
    else videoRef.current.pause()
  }, [active, isVideo])

  if (!rel) return null

  return (
    <div className={`cover absolute inset-0 overflow-hidden ${className}`}>
      {isVideo ? (
        <video
          ref={videoRef}
          className="h-full w-full object-cover"
          src={url}
          autoPlay={active}
          preload={active ? 'auto' : 'metadata'}
          loop
          muted
          playsInline
        />
      ) : (
        <img
          className={`h-full w-full object-cover ${animate && !animated ? 'animate-drift' : ''}`}
          src={url}
          alt=""
          loading={active ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          style={{ objectPosition: position }}
        />
      )}
      {children}
    </div>
  )
}
