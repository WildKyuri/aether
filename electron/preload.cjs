const { contextBridge, ipcRenderer, shell } = require('electron')

// Puente seguro entre la interfaz y el vault. Nada de fs en el renderer.
const vault = {
  root: () => ipcRenderer.invoke('vault:root'),
  overview: (sections) => ipcRenderer.invoke('vault:overview', sections),
  list: (rel, deep) => ipcRenderer.invoke('vault:list', rel, deep),
  note: (rel) => ipcRenderer.invoke('vault:note', rel),
  textSearch: (q) => ipcRenderer.invoke('vault:search-text', q),
  replacePreview: (q, replacement) => ipcRenderer.invoke('vault:replace-preview', q, replacement),
  replaceText: (q, replacement, selected) =>
    ipcRenderer.invoke('vault:replace-text', q, replacement, selected),
  paths: (q) => ipcRenderer.invoke('vault:paths', q),
  notePaths: (q) => ipcRenderer.invoke('vault:note-paths', q),
  tasks: () => ipcRenderer.invoke('vault:tasks'),
  addTask: (task) => ipcRenderer.invoke('vault:add-task', task),
  toggleTask: (line, done, expect) => ipcRenderer.invoke('vault:toggle-task', line, done, expect),
  updateTask: (line, patch) => ipcRenderer.invoke('vault:update-task', line, patch),
  inbox: () => ipcRenderer.invoke('vault:inbox'),
  covers: () => ipcRenderer.invoke('vault:covers'),
  assets: () => ipcRenderer.invoke('vault:assets'),
  save: (rel, content) => ipcRenderer.invoke('vault:save', rel, content),
  plantuml: (source) => ipcRenderer.invoke('vault:plantuml', source),
  reveal: (rel) => ipcRenderer.invoke('vault:reveal', rel),
  openFile: (rel) => ipcRenderer.invoke('vault:open-file', rel),
  refresh: () => ipcRenderer.invoke('vault:refresh'),
  chooseVault: () => ipcRenderer.invoke('vault:choose'),
  assetUrl: (rel) => `vault://asset/${String(rel).split('/').map(encodeURIComponent).join('/')}`,
  onChange: (callback) => {
    const handler = (_event, filename) => callback(filename)
    ipcRenderer.on('vault:changed', handler)
    return () => ipcRenderer.removeListener('vault:changed', handler)
  },
  openExternal: (url) => shell.openExternal(url),
}

contextBridge.exposeInMainWorld('aether', {
  platform: process.platform,
  vault,
  terminal: {
    config: () => ipcRenderer.invoke('terminal:config'),
    start: (opts) => ipcRenderer.invoke('terminal:start', opts),
    // Las teclas van por `send`: no hace falta esperar respuesta en cada pulsación.
    write: (key, data) => ipcRenderer.send('terminal:write', key, data),
    resize: (key, cols, rows) => ipcRenderer.send('terminal:resize', key, cols, rows),
    stop: (key) => ipcRenderer.invoke('terminal:stop', key),
    onData: (callback) => {
      const handler = (_event, payload) => callback(payload)
      ipcRenderer.on('terminal:data', handler)
      return () => ipcRenderer.removeListener('terminal:data', handler)
    },
    onExit: (callback) => {
      const handler = (_event, payload) => callback(payload)
      ipcRenderer.on('terminal:exit', handler)
      return () => ipcRenderer.removeListener('terminal:exit', handler)
    },
  },
  commands: {
    exportPdf: (rel, options) => ipcRenderer.invoke('commands:export-pdf', rel, options),
    listFolders: (query) => ipcRenderer.invoke('commands:list-folders', query),
    listDeletable: (query) => ipcRenderer.invoke('commands:list-deletable', query),
    createNote: (folder, name) => ipcRenderer.invoke('commands:create-note', folder, name),
    trashFile: (rel) => ipcRenderer.invoke('commands:trash-file', rel),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    setShortcuts: (shortcuts) => ipcRenderer.invoke('settings:set-shortcuts', shortcuts),
    setTerminal: (prefs) => ipcRenderer.invoke('settings:set-terminal', prefs),
    setAppearance: (prefs) => ipcRenderer.invoke('settings:set-appearance', prefs),
    setBookmarks: (bookmarks) => ipcRenderer.invoke('settings:set-bookmarks', bookmarks),
  },
})
