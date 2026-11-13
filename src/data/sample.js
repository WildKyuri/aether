import { addDays, toISO } from '../lib/date'

// Datos de ejemplo. Más adelante se sustituyen por lo que se lea del vault.

export const makeSampleTasks = (today = new Date()) => {
  const due = (n) => toISO(addDays(today, n))
  return [
    { id: 1, text: 'Grabar el vídeo de ejemplo para la comunidad', area: 'Contenido', prio: 'normal', due: due(-2), done: false },
    { id: 2, text: 'Dar el visto bueno a la copia de seguridad del proyecto', area: 'Personal', prio: 'normal', due: due(-1), done: false },
    { id: 3, text: 'Grabar el bruto y editar el vídeo semanal', area: 'Contenido', prio: 'normal', due: due(0), done: false },
    { id: 4, text: 'Leer en voz alta el guion y preparar los enlaces', area: 'Contenido', prio: 'normal', due: due(0), done: false },
    { id: 5, text: 'Revisar los cargos de la cuenta del mes', area: 'Finanzas', prio: 'normal', due: due(0), done: false },
    { id: 6, text: 'Documentar los endpoints de la herramienta y su ayuda', area: 'Ventas', prio: 'normal', due: due(1), done: false },
    { id: 7, text: 'Crear una clave de solo lectura para el panel de pagos', area: 'Finanzas', prio: 'normal', due: due(1), done: false },
    { id: 8, text: 'Hacer la factura del segundo pago de formación', area: 'Finanzas', prio: 'normal', due: due(1), done: false },
    { id: 9, text: 'Descargar los CSV mensuales del banco y archivarlos', area: 'Finanzas', prio: 'normal', due: due(1), done: false },
    { id: 10, text: 'Preparar la sesión 1 a 1 de la semana', area: 'Formación', prio: 'normal', due: due(2), done: false },
    { id: 11, text: 'Planificar el calendario de contenido del próximo mes', area: 'Contenido', prio: 'normal', due: due(4), done: false },
  ]
}

export const videos = [
  { id: 1, mult: 110.2, title: 'Probé 4 agentes de IA en 9 tareas reales. Este es el ganador', channel: 'Canal de ejemplo A', views: 214911, score: '24/10', status: 'util' },
  { id: 2, mult: 52.8, title: 'Lo nuevo de la herramienta que todos usan (aprende en 17 minutos)', channel: 'Canal de ejemplo B', views: 691478, score: '28/10', status: 'util' },
  { id: 3, mult: 26.5, title: 'El mayor robo de criptomonedas de la historia', channel: 'Canal de ejemplo C', views: 320559, score: '25/10', status: null },
  { id: 4, mult: 7.7, title: 'Un modelo nuevo dejó a todos sin palabras', channel: 'Canal de ejemplo D', views: 176569, score: '28/10', status: 'descartado' },
]

export const searches = {
  term: 'Término de ejemplo',
  en: [
    { title: 'Everything new explained in one video', channel: 'Canal EN uno', views: 711548, score: '25/10', useful: true },
    { title: 'Master it in 17 minutes (full tutorial)', channel: 'Canal EN dos', views: 691478, score: '28/10', useful: true },
    { title: 'Huge update: what changed this week', channel: 'Canal EN tres', views: 320559, score: '25/10', useful: false },
    { title: 'The new way to use it for real work', channel: 'Canal EN cuatro', views: 176569, score: '22/10', useful: false },
  ],
  es: [
    { title: 'La nueva app: ¿mejor que la anterior?', channel: 'Canal ES uno', views: 35255, score: '26/10', useful: false },
    { title: 'Editar vídeos automáticamente con IA', channel: 'Canal ES dos', views: 26676, score: '27/10', useful: true },
    { title: 'Dame 15 minutos y te doy 730 días de conocimiento', channel: 'Canal ES tres', views: 20684, score: '25/10', useful: false },
    { title: 'Aprende todo en 15 minutos (guía completa)', channel: 'Canal ES cuatro', views: 17200, score: '24/10', useful: false },
  ],
}
