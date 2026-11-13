import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

const TITLE = "Aether".split("");
// El gif dura 2,9 s; con 1,5 s se ve más de medio ciclo y no estorba.
// const HOLD_MS = 1500
const HOLD_MS = 2500;
const EXIT_S = 0.35;

export default function Splash() {
  const [visible, setVisible] = useState(true);
  const reduce = useReducedMotion();

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), HOLD_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const ease = [0.22, 1, 0.36, 1];

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="splash"
          className="fixed inset-0 z-[200] grid place-items-center overflow-hidden bg-[#0b0c0f]"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: EXIT_S, ease: "easeInOut" }}
        >
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(42% 42% at 50% 36%, rgba(124,92,255,0.20), transparent 72%), radial-gradient(38% 38% at 78% 84%, rgba(242,181,150,0.09), transparent 72%)",
            }}
          />

          <div className="relative flex flex-col items-center">
            <motion.img
              src="./aether-loading.webp"
              alt=""
              draggable={false}
              className="w-[210px] max-w-[46vw] select-none drop-shadow-[0_18px_40px_rgba(124,92,255,0.28)]"
              style={{ imageRendering: "pixelated" }}
              initial={
                reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 10 }
              }
              animate={
                reduce
                  ? { opacity: 1 }
                  : { opacity: 1, scale: 1, y: [0, -5, 0] }
              }
              transition={
                reduce
                  ? { duration: 0.2 }
                  : {
                      opacity: { duration: 0.45 },
                      scale: { duration: 0.6, ease },
                      y: {
                        duration: 3.2,
                        repeat: Infinity,
                        ease: "easeInOut",
                        delay: 0.6,
                      },
                    }
              }
            />

            <div
              className="mt-5 flex font-display text-[40px] font-extrabold leading-none tracking-[0.14em] text-white"
              aria-label="Aether"
            >
              {TITLE.map((letter, i) => (
                <motion.span
                  key={`${letter}-${i}`}
                  aria-hidden="true"
                  className="inline-block"
                  initial={
                    reduce
                      ? { opacity: 0 }
                      : { opacity: 0, y: 16, filter: "blur(7px)" }
                  }
                  animate={
                    reduce
                      ? { opacity: 1 }
                      : { opacity: 1, y: 0, filter: "blur(0px)" }
                  }
                  transition={
                    reduce
                      ? { duration: 0.2, delay: 0.1 }
                      : { duration: 0.5, delay: 0.18 + i * 0.055, ease }
                  }
                >
                  {letter}
                </motion.span>
              ))}
            </div>

            <motion.div
              className="mt-5 h-px w-44 bg-gradient-to-r from-transparent via-accent/80 to-transparent"
              initial={{ opacity: 0, scaleX: 0 }}
              animate={{ opacity: 1, scaleX: 1 }}
              transition={{
                duration: 0.9,
                delay: reduce ? 0.15 : 0.4,
                ease: "easeInOut",
              }}
            />

            <motion.p
              className="mt-3 text-[10px] uppercase tracking-[0.34em] text-white/35"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: reduce ? 0.2 : 0.62 }}
            >
              Panel del vault
            </motion.p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
