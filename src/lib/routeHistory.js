const isNoteHash = (hash) => String(hash || '').startsWith('#nota/')

// El historial general representa cambios de pantalla. Las lecturas consecutivas
// pertenecen a una sola pantalla de nota y se recorren aparte con Ctrl+←/→.
export function rememberGeneralRoute(back, forward, currentHash, nextHash, limit = 200) {
  forward.length = 0
  if (!currentHash || currentHash === nextHash) return false
  if (isNoteHash(currentHash) && isNoteHash(nextHash)) return false
  if (back[back.length - 1] !== currentHash) back.push(currentHash)
  if (back.length > limit) back.splice(0, back.length - limit)
  return true
}
