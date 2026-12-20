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
  removeTaskMateria: (materia) => ipcRenderer.invoke('vault:remove-task-materia', materia),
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
  git: {
    catalog: () => ipcRenderer.invoke('git:catalog'),
    chooseRoot: () => ipcRenderer.invoke('git:choose-root'),
    chooseRepository: () => ipcRenderer.invoke('git:choose-repository'),
    refreshRoot: (root) => ipcRenderer.invoke('git:refresh-root', root),
    setActive: (id) => ipcRenderer.invoke('git:set-active', id),
    status: (id) => ipcRenderer.invoke('git:status', id),
    history: (id, limit, options) => ipcRenderer.invoke('git:history', id, limit, options),
    branches: (id) => ipcRenderer.invoke('git:branches', id),
    changes: (id, commit) => ipcRenderer.invoke('git:changes', id, commit),
    commit: (id, commit) => ipcRenderer.invoke('git:commit', id, commit),
    compare: (id, base, target, file, previousFile) =>
      ipcRenderer.invoke('git:compare', id, base, target, file, previousFile),
    diff: (id, options) => ipcRenderer.invoke('git:diff', id, options),
    linksForNote: (rel) => ipcRenderer.invoke('git:links-for-note', rel),
    setLink: (id, rel, linked) => ipcRenderer.invoke('git:set-link', id, rel, linked),
    setLinks: (id, add, remove) => ipcRenderer.invoke('git:set-links', id, add, remove),
    linkStatus: (notes) => ipcRenderer.invoke('git:link-status', notes),
    setFolders: (id, add, remove) => ipcRenderer.invoke('git:set-folders', id, add, remove),
    folderNotes: (folders) => ipcRenderer.invoke('git:folder-notes', folders),
    folderStatus: (folders) => ipcRenderer.invoke('git:folder-status', folders),
  },
  github: {
    authStatus: (force) => ipcRenderer.invoke('github:auth-status', force),
    loginWeb: () => ipcRenderer.invoke('github:login-web'),
    refreshAuth: () => ipcRenderer.invoke('github:refresh-auth'),
    cancelAuth: () => ipcRenderer.invoke('github:cancel-auth'),
    switchAccount: (login) => ipcRenderer.invoke('github:switch-account', login),
    catalog: () => ipcRenderer.invoke('github:catalog'),
    refresh: () => ipcRenderer.invoke('github:refresh'),
    branches: (fullName, refresh) => ipcRenderer.invoke('github:branches', fullName, refresh),
    history: (fullName, ref, limit, refresh, skip) =>
      ipcRenderer.invoke('github:history', fullName, ref, limit, refresh, skip),
    tags: (fullName, refresh) => ipcRenderer.invoke('github:tags', fullName, refresh),
    changes: (fullName, commit, refresh) =>
      ipcRenderer.invoke('github:changes', fullName, commit, refresh),
    commit: (fullName, commit, refresh) =>
      ipcRenderer.invoke('github:commit', fullName, commit, refresh),
    compare: (fullName, base, target, file, refresh) =>
      ipcRenderer.invoke('github:compare', fullName, base, target, file, refresh),
    diff: (fullName, commit, file, refresh) =>
      ipcRenderer.invoke('github:diff', fullName, commit, file, refresh),
    setLink: (fullName, rel, linked) =>
      ipcRenderer.invoke('github:set-link', fullName, rel, linked),
  },
  commands: {
    exportPdf: (rel, options) => ipcRenderer.invoke('commands:export-pdf', rel, options),
    listFolders: (query, moving) => ipcRenderer.invoke('commands:list-folders', query, moving),
    listRelocatable: (query) => ipcRenderer.invoke('commands:list-relocatable', query),
    relocateEntry: (rel, options) => ipcRenderer.invoke('commands:relocate-entry', rel, options),
    listDeletable: (query) => ipcRenderer.invoke('commands:list-deletable', query),
    createNote: (folder, name) => ipcRenderer.invoke('commands:create-note', folder, name),
    trashFile: (rel) => ipcRenderer.invoke('commands:trash-file', rel),
  },
  pdf: {
    currentPage: () => ipcRenderer.invoke('pdf:current-page'),
    setDark: (enabled) => ipcRenderer.invoke('pdf:set-dark', enabled),
  },
  manuals: {
    list: (defaults) => ipcRenderer.invoke('manuals:list', defaults),
    save: (draft) => ipcRenderer.invoke('manuals:save', draft),
    trash: (id, revision) => ipcRenderer.invoke('manuals:trash', id, revision),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    setShortcuts: (shortcuts) => ipcRenderer.invoke('settings:set-shortcuts', shortcuts),
    setTerminal: (prefs) => ipcRenderer.invoke('settings:set-terminal', prefs),
    setAppearance: (prefs) => ipcRenderer.invoke('settings:set-appearance', prefs),
    setBookmarks: (bookmarks) => ipcRenderer.invoke('settings:set-bookmarks', bookmarks),
  },
})
