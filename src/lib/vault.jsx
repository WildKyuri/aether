import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { hasVault, vault } from './api'

const VaultContext = createContext({
  version: 0,
  refresh: () => {},
  notify: () => {},
  root: null,
  ready: false,
  covers: {},
  assets: { images: {}, notes: {} },
})

export function VaultProvider({ children }) {
  const [version, setVersion] = useState(0)
  const [root, setRoot] = useState(null)
  const [ready, setReady] = useState(!hasVault)
  const [covers, setCovers] = useState({})
  const [assets, setAssets] = useState({ images: {}, notes: {} })
  const [toasts, setToasts] = useState([])
  const counter = useRef(0)

  const notify = useCallback((message, tone = 'info') => {
    const id = ++counter.current
    setToasts((list) => [...list.slice(-3), { id, message, tone }])
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 3400)
  }, [])

  const refresh = useCallback(() => {
    if (!vault) return
    vault.refresh().finally(() => setVersion((v) => v + 1))
  }, [])

  useEffect(() => {
    if (!vault) return
    let alive = true
    vault
      .root()
      .then((info) => alive && (setRoot(info), setReady(true)))
      .catch(() => alive && setReady(true))
    const off = vault.onChange(() => setVersion((v) => v + 1))
    return () => {
      alive = false
      off()
    }
  }, [])

  useEffect(() => {
    if (!vault) return
    let alive = true
    Promise.all([vault.covers(), vault.assets()])
      .then(([c, a]) => {
        if (!alive) return
        setCovers(c || {})
        setAssets(a || { images: {}, notes: {} })
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [version])

  const value = useMemo(
    () => ({ version, refresh, notify, root, ready, covers, assets }),
    [version, refresh, notify, root, ready, covers, assets]
  )

  return (
    <VaultContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-[86px] right-6 z-[80] flex w-[320px] flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`animate-toast pointer-events-auto rounded-xl border px-4 py-3 text-[12.5px] shadow-2xl shadow-black/40 backdrop-blur-xl ${
              t.tone === 'error'
                ? 'border-red-400/30 bg-red-950/70 text-red-100'
                : 'border-white/12 bg-[#141518]/85 text-white/85'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </VaultContext.Provider>
  )
}

export const useVault = () => useContext(VaultContext)

/**
 * Carga datos del vault y los vuelve a pedir cuando cambia un archivo
 * o cuando se pulsa recargar. `loader` no necesita ser estable.
 */
export function useVaultData(loader, deps = []) {
  const { version } = useVault()
  const [state, setState] = useState({ data: null, error: null, loading: true })
  const loaderRef = useRef(loader)
  loaderRef.current = loader

  useEffect(() => {
    if (!hasVault) {
      setState({ data: null, error: new Error('Sin vault'), loading: false })
      return
    }
    let alive = true
    setState((s) => ({ ...s, loading: true }))
    Promise.resolve()
      .then(() => loaderRef.current())
      .then((data) => alive && setState({ data, error: null, loading: false }))
      .catch((error) => alive && setState({ data: null, error, loading: false }))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, ...deps])

  return state
}
