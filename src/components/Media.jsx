import { config } from '../config'

const VIDEO = /\.(mp4|webm|mov|mkv)$/i

// Fondo desde public/backgrounds/<src>: imagen, gif o vídeo en bucle.
export default function Media({ src, className = '' }) {
  const url = `./backgrounds/${src}`
  const cls = `absolute inset-0 h-full w-full object-cover ${className}`
  if (VIDEO.test(src)) {
    return <video className={cls} src={url} autoPlay loop muted playsInline />
  }
  return (
    <img
      className={cls}
      src={url}
      alt=""
      draggable={false}
      style={config.pixelArt ? { imageRendering: 'pixelated' } : undefined}
    />
  )
}
