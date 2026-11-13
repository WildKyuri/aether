const LOCALE = 'es-MX'

export const addDays = (d, n) => {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const pad = (n) => String(n).padStart(2, '0')

// Fechas como 'YYYY-MM-DD' en hora local
export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const fromISO = (s) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
export const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / 86400000)

// 31/10
export const dayShort = (d) => `${d.getDate()}/${d.getMonth() + 1}`
// nov
export const monthShort = (d) => d.toLocaleDateString(LOCALE, { month: 'short' }).replace('.', '')
// Domingo, 1 de noviembre
export const headerDate = (d) =>
  cap(d.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }))
// domingo, 1 de noviembre de 2026
export const longDate = (d) =>
  d.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
export const weekdayLong = (d) => cap(d.toLocaleDateString(LOCALE, { weekday: 'long' }))
export const weekdayShort = (d) => d.toLocaleDateString(LOCALE, { weekday: 'short' }).replace('.', '')

// 4 nov 2026
export const shortDate = (d) =>
  `${d.getDate()} ${monthShort(d)} ${String(d.getFullYear()).slice(2)}`

export function relativeTime(ms) {
  if (!ms) return ''
  const diff = Date.now() - ms
  if (diff < 60_000) return 'ahora'
  const min = Math.round(diff / 60_000)
  if (min < 60) return `hace ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `hace ${h} h`
  const d = Math.round(h / 24)
  if (d === 1) return 'ayer'
  if (d < 30) return `hace ${d} días`
  return shortDate(new Date(ms))
}

export function fmtTime(d = new Date()) {
  return d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: false })
}
