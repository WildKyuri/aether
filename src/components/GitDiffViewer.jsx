import { useMemo, useState } from 'react'
import { Columns2, Rows3 } from 'lucide-react'
import { parseGitDiff, unifiedRows } from '../lib/gitDiff'

const tone = {
  add: 'bg-emerald-400/[0.08] text-emerald-100/80',
  delete: 'bg-red-400/[0.08] text-red-100/75',
  change: 'bg-amber-300/[0.05] text-white/70',
  context: 'text-white/62',
  hunk: 'bg-sky-300/[0.06] text-sky-200/75',
  meta: 'text-white/35',
  file: 'bg-accent/[0.07] text-accent/75',
}

const fileStatus = {
  added: 'Añadido',
  deleted: 'Eliminado',
  removed: 'Eliminado',
  renamed: 'Renombrado',
  modified: 'Modificado',
}

function LineNumber({ value }) {
  return <span className="select-none border-r border-white/[0.06] px-2 text-right text-white/22">{value ?? ''}</span>
}

export default function GitDiffViewer({
  text,
  emptyText = 'No hay diferencias para mostrar.',
  context = '',
  onFileSelect,
}) {
  const [mode, setMode] = useState('split')
  const files = useMemo(() => parseGitDiff(text), [text])
  const unified = useMemo(() => unifiedRows(files), [files])

  if (!text) {
    return <div className="grid min-h-[360px] place-items-center px-6 text-center text-[11px] text-white/35">{emptyText}</div>
  }

  const parsed = files.some((file) => file.rows.length || file.binary || file.status === 'renamed')
  return (
    <div className="min-h-full">
      <div className="sticky top-0 z-10 flex items-center justify-end gap-1 border-b border-white/8 bg-[#11151a]/95 p-1.5 backdrop-blur">
        {context && <span className="mr-auto truncate px-2 font-mono text-[8.5px] text-white/35">{context}</span>}
        <button type="button" onClick={() => setMode('split')} className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[9.5px] ${mode === 'split' ? 'bg-white/10 text-white' : 'text-white/40 hover:text-white/70'}`}>
          <Columns2 size={11} /> Lado a lado
        </button>
        <button type="button" onClick={() => setMode('unified')} className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[9.5px] ${mode === 'unified' ? 'bg-white/10 text-white' : 'text-white/40 hover:text-white/70'}`}>
          <Rows3 size={11} /> Unificado
        </button>
      </div>
      {files.truncated && (
        <div className="border-b border-amber-300/10 bg-amber-300/[0.06] px-3 py-2 text-[9px] text-amber-100/65">
          Vista limitada a 3 MB y 4.000 filas para mantener fluida la interfaz. Selecciona un archivo para consultar su diff individual.
        </div>
      )}
      {!parsed ? (
        <pre className="whitespace-pre-wrap break-words p-4 font-mono text-[11px] leading-relaxed text-white/60" style={{ userSelect: 'text' }}>{text}</pre>
      ) : mode === 'unified' ? (
        <div className="min-w-[620px] font-mono text-[10.5px] leading-[1.65]" style={{ userSelect: 'text' }}>
          {unified.map((row, index) =>
            row.type === 'file' ? (
              <div
                key={`file-${index}`}
                onClick={
                  onFileSelect
                    ? () =>
                        onFileSelect({
                          file: row.path,
                          previousFile: row.status === 'renamed' ? row.oldPath : '',
                        })
                    : undefined
                }
                title={onFileSelect ? 'Ver solo este archivo' : undefined}
                className={`sticky top-[43px] z-[5] flex items-center gap-2 border-y border-white/8 bg-[#151a20] px-3 py-1.5 text-[9.5px] text-accent/70 ${
                  onFileSelect ? 'cursor-pointer hover:bg-[#1a2028]' : ''
                }`}
              >
                <span className="min-w-0 truncate">{row.path || '/dev/null'}</span>
                <span className="shrink-0 rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[8px] text-white/40">
                  {row.binary ? 'Binario' : fileStatus[row.status] || 'Modificado'}
                </span>
              </div>
            ) : (
              <div key={`${index}-${row.text?.slice(0, 18)}`} className={`grid grid-cols-[48px_48px_minmax(0,1fr)] ${tone[row.type] || tone.context}`}>
                <LineNumber value={row.oldLine} />
                <LineNumber value={row.newLine} />
                <span className="whitespace-pre-wrap break-all px-2">{row.type === 'add' ? '+' : row.type === 'delete' ? '-' : ' '}{row.text || ' '}</span>
              </div>
            ),
          )}
        </div>
      ) : (
        <div className="min-w-[760px] font-mono text-[10px] leading-[1.65]" style={{ userSelect: 'text' }}>
          {files.map((file, fileIndex) => (
            <div key={`${file.newPath}-${fileIndex}`}>
              <div
                onClick={
                  onFileSelect
                    ? () =>
                        onFileSelect({
                          file: file.newPath || file.oldPath,
                          previousFile: file.status === 'renamed' ? file.oldPath : '',
                        })
                    : undefined
                }
                title={onFileSelect ? 'Ver solo este archivo' : undefined}
                className={`sticky top-[43px] z-[5] flex items-center gap-2 border-y border-white/8 bg-[#151a20] px-3 py-1.5 text-[9.5px] text-accent/70 ${
                  onFileSelect ? 'cursor-pointer hover:bg-[#1a2028]' : ''
                }`}
              >
                <span className="min-w-0 truncate">{file.oldPath || '/dev/null'} → {file.newPath || '/dev/null'}</span>
                <span className="shrink-0 rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[8px] text-white/40">
                  {file.binary ? 'Binario' : fileStatus[file.status] || 'Modificado'}
                </span>
                <span className="ml-auto shrink-0 font-mono text-[8px] text-white/25">
                  +{file.rows.filter((row) => row.type === 'add' || row.type === 'change').length}{' '}
                  −{file.rows.filter((row) => row.type === 'delete' || row.type === 'change').length}
                </span>
              </div>
              {file.rows.map((row, index) =>
                row.type === 'hunk' || row.type === 'meta' ? (
                  <div key={index} className={`px-3 py-0.5 ${tone[row.type]}`}>{row.newText}</div>
                ) : (
                  <div key={index} className="grid grid-cols-2 border-b border-white/[0.025]">
                    <div className={`grid grid-cols-[48px_minmax(0,1fr)] border-r border-white/[0.07] ${row.type === 'delete' || row.type === 'change' ? tone.delete : tone.context}`}>
                      <LineNumber value={row.oldLine} />
                      <span className="whitespace-pre-wrap break-all px-2">{row.oldText || ' '}</span>
                    </div>
                    <div className={`grid grid-cols-[48px_minmax(0,1fr)] ${row.type === 'add' || row.type === 'change' ? tone.add : tone.context}`}>
                      <LineNumber value={row.newLine} />
                      <span className="whitespace-pre-wrap break-all px-2">{row.newText || ' '}</span>
                    </div>
                  </div>
                ),
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
