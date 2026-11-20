import { AnimatePresence, motion } from 'framer-motion'
import { config } from '../config'
import { assetUrl } from '../lib/api'

const alpha = (a) => Math.round(a * 255).toString(16).padStart(2, '0')

// Fondo de la ventana: base translúcida (deja pasar el blur de Hyprland),
// la portada de la sección muy desenfocada y un tinte de su paleta.
export default function Ambient({ module, covers = {}, transparency = true }) {
  const [, a, b] = module.palette
  const cover = module.cover ? covers[module.cover] : null

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          background: transparency ? `#080a0d${alpha(config.windowOpacity)}` : '#080a0d',
        }}
      />

      <AnimatePresence initial={false}>
        <motion.div
          key={module.id}
          className="absolute inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.9 }}
        >
          {cover && transparency && (
            <div
              className="absolute -inset-[12%] scale-110 blur-[70px] saturate-[1.15]"
              style={{ backgroundImage: `url(${assetUrl(cover)})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
            />
          )}
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(62% 58% at 12% 8%, ${a}66, transparent 72%), radial-gradient(55% 60% at 92% 88%, ${b}3d, transparent 72%)`,
            }}
          />
          <div className="absolute inset-0" style={{ background: `#08090c${alpha(0.55)}` }} />
        </motion.div>
      </AnimatePresence>

      <div
        className="absolute inset-0 opacity-[0.16]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,.16) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.16) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
          maskImage: 'radial-gradient(90% 80% at 50% 40%, black, transparent 78%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{ background: 'radial-gradient(120% 92% at 50% 38%, transparent 52%, rgba(0,0,0,.5))' }}
      />
    </div>
  )
}
