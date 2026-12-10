import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { FileSpreadsheet, LoaderCircle, TriangleAlert, Upload, X } from 'lucide-react'
import { fmt } from '../lib/analyze.js'
import { hover, spring } from '../lib/motion.js'
import { Button } from './Widgets.jsx'

const item = {
  initial: { opacity: 0, scale: 0.9 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.9, transition: { duration: 0.12 } },
  whileHover: hover.panel,
  transition: spring.snappy,
}

// compact: only the files being read, for pages other than Reports.
export default function FileManager({ files, loading, compact, onAdd, onToggle, onRemove }) {
  const input = useRef(null)
  const [over, setOver] = useState(false)
  const drop = (e) => {
    e.preventDefault()
    setOver(false)
    onAdd([...e.dataTransfer.files])
  }
  return (
    <div className="files">
      {!compact && (
        <motion.div className={`card dropzone${over ? ' over' : ''}`} whileHover={hover.panel} transition={spring.snappy}
          onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={drop}>
          <motion.span className="drop-icon" animate={over ? { scale: 1.2, y: -4 } : { scale: 1, y: 0 }} transition={spring.bouncy}>
            <Upload size={28} aria-hidden />
          </motion.span>
          <h2>{files.length ? 'Add more reports' : 'Attach loan application reports'}</h2>
          <p>Drop raw “LMS Loan Application DWH” .xlsx files, or summary workbooks exported from this dashboard. Files are read in your browser and are not uploaded anywhere.</p>
          <Button variant="primary" onClick={() => input.current.click()}>Choose files</Button>
          <input ref={input} type="file" accept=".xlsx" multiple hidden onChange={(e) => { onAdd([...e.target.files]); e.target.value = '' }} />
        </motion.div>
      )}
      <ul className="filelist">
        <AnimatePresence>
          {!compact && files.map((f) => (
            <motion.li key={f.key} {...item} className={`card${f.active ? '' : ' off'}`}>
              <span className="file-icon"><FileSpreadsheet size={20} aria-hidden /></span>
              <div>
                <b>{f.meta.period.replace(/^From:\s*/i, '') || f.name}</b>
                <small title={f.name}>{f.kind === 'summary' ? `Summary · ${fmt(f.summary.months.length)} months` : `${fmt(f.records.length)} rows`} · {f.name}</small>
              </div>
              <input type="checkbox" role="switch" className="switch" checked={f.active} onChange={() => onToggle(f.key)} aria-label={`Include ${f.name}`} />
              <Button className="btn-icon" onClick={() => onRemove(f.key)} aria-label={`Remove ${f.name}`}><X size={17} aria-hidden /></Button>
            </motion.li>
          ))}
          {loading.map((l) => (
            <motion.li key={l.key} {...item} className={`card${l.error ? ' failed' : ''}`} aria-live="polite">
              <span className="file-icon">{l.error ? <TriangleAlert size={20} aria-hidden /> : <LoaderCircle size={20} className="spin" aria-hidden />}</span>
              <div>
                <b title={l.name}>{l.name}</b>
                <small>{l.error ?? (l.rows ? `Reading… ${fmt(l.rows)} rows` : 'Opening file…')}</small>
              </div>
              <Button className="btn-icon" onClick={() => onRemove(l.key)} aria-label={`Dismiss ${l.name}`}><X size={17} aria-hidden /></Button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  )
}
