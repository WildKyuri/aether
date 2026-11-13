import Page from '../components/Page'
import Banner from '../components/Banner'

// Vista vacía para los módulos que aún no tienen pantalla propia.
export default function Placeholder({ module }) {
  const Icon = module.icon
  return (
    <Page>
      <Banner module={module} title={module.title ?? module.label} />
      <div className="glass mt-5 grid place-items-center gap-3 rounded-2xl p-16 text-center">
        <Icon size={28} className="text-accent" />
        <p className="font-display text-lg font-bold">Esta sección aún no tiene vista</p>
        <p className="max-w-md text-sm text-white/55">
          Crea un archivo en <code className="text-white/80">src/screens</code> y asígnalo a este módulo con el campo{' '}
          <code className="text-white/80">screen</code> en <code className="text-white/80">src/modules.js</code>.
        </p>
      </div>
    </Page>
  )
}
