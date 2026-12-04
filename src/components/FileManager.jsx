import { useRef, useState } from 'react'
import { fmt } from '../lib/analyze.js'

export default function FileManager({ files, loading, onAdd, onToggle, onRemove }) {
  const input = useRef(null)
  const [over, setOver] = useState(false)
  const drop = (e) => {
    e.preventDefault()
    setOver(false)
    onAdd([...e.dataTransfer.files])
  }
  return (
    <div className="files">
      <div
        className={`dropzone${over ? ' over' : ''}${files.length ? ' compact' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
      >
        <div>
          <strong>{files.length ? 'Add more reports' : 'Attach loan application reports'}</strong>
          <p>Drop one or more “LMS Loan Application DWH” .xlsx files here. Files are read in your browser and are not uploaded anywhere.</p>
        </div>
        <button className="primary" onClick={() => input.current.click()}>Choose files</button>
        <input ref={input} type="file" accept=".xlsx" multiple hidden onChange={(e) => { onAdd([...e.target.files]); e.target.value = '' }} />
      </div>
      {(files.length > 0 || loading.length > 0) && (
        <ul className="filelist">
          {files.map((f) => (
            <li key={f.key} className={f.active ? '' : 'off'}>
              <input type="checkbox" checked={f.active} onChange={() => onToggle(f.key)} aria-label={`Include ${f.name}`} />
              <div>
                <b>{f.meta.period.replace(/^From:\s*/i, '') || f.name}</b>
                <small title={f.name}>{fmt(f.records.length)} rows · {f.name}</small>
              </div>
              <button onClick={() => onRemove(f.key)} aria-label={`Remove ${f.name}`}>×</button>
            </li>
          ))}
          {loading.map((l) => (
            <li key={l.key} className={l.error ? 'failed' : 'busy'}>
              <div>
                <b title={l.name}>{l.name}</b>
                <small>{l.error ?? (l.rows ? `Reading… ${fmt(l.rows)} rows` : 'Opening file…')}</small>
              </div>
              <button onClick={() => onRemove(l.key)} aria-label={`Dismiss ${l.name}`}>×</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
