import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { EMPTY_FILTERS, OUTCOMES, applyFilters, distinct, fmt, isoDay, mergeFiles, summarize } from './lib/analyze.js'
import { Segmented } from './components/charts.jsx'
import FileManager from './components/FileManager.jsx'
import Listing from './components/Listing.jsx'
import Overview from './components/Overview.jsx'
import Periods from './components/Periods.jsx'
import Rejections from './components/Rejections.jsx'
import Segments from './components/Segments.jsx'

const TABS = [['overview', 'Overview'], ['rejections', 'Rejections & take-up'], ['segments', 'Segments'], ['periods', 'Compare periods'], ['listing', 'Loan listing']]
const SELECTS = [['currency', 'Currency'], ['channel', 'Channel'], ['segment', 'Segment'], ['province', 'Province'], ['occupation', 'Occupation']]

export default function App() {
  const [files, setFiles] = useState([])
  const [loading, setLoading] = useState([])
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [rate, setRate] = useState('4000')
  const [tab, setTab] = useState('overview')
  const workers = useRef(new Map())
  const queue = useRef(Promise.resolve())

  const patch = (key, change) => setLoading((list) => list.map((l) => (l.key === key ? { ...l, ...change } : l)))

  // Files are parsed one at a time to keep memory use in check on large exports.
  function addFiles(list) {
    for (const file of list) {
      const key = `${file.name}|${file.size}|${file.lastModified}`
      if (workers.current.has(key) || files.some((f) => f.key === key)) continue
      workers.current.set(key, null)
      setLoading((l) => [...l.filter((x) => x.key !== key), { key, name: file.name, rows: 0 }])
      queue.current = queue.current.then(() => new Promise((resolve) => {
        if (!workers.current.has(key)) return resolve()
        const worker = new Worker(new URL('./lib/parse.worker.js', import.meta.url), { type: 'module' })
        const finish = () => { worker.terminate(); workers.current.delete(key); resolve() }
        workers.current.set(key, { stop: finish })
        worker.onmessage = ({ data }) => {
          if (data.type === 'progress') return patch(key, { rows: data.rows })
          if (data.type === 'error') patch(key, { error: data.message })
          else {
            setFiles((f) => [...f, { key, name: file.name, active: true, records: data.records, meta: data.meta }])
            setLoading((l) => l.filter((x) => x.key !== key))
          }
          finish()
        }
        worker.onerror = (e) => { patch(key, { error: e.message || 'Could not read this file' }); finish() }
        worker.postMessage(file)
      }))
    }
  }

  function removeFile(key) {
    const job = workers.current.get(key)
    workers.current.delete(key)
    job?.stop()
    setFiles((f) => f.filter((x) => x.key !== key))
    setLoading((l) => l.filter((x) => x.key !== key))
  }

  const usdRate = Number(rate) > 0 ? Number(rate) : 4000
  const merged = useMemo(() => mergeFiles(files), [files])
  const applied = useDeferredValue(filters)
  const records = useMemo(() => applyFilters(merged.records, applied), [merged, applied])
  const stats = useMemo(() => summarize(records, usdRate), [records, usdRate])
  const options = useMemo(() => Object.fromEntries(SELECTS.map(([k]) => [k, distinct(merged.records, k)])), [merged])
  const range = useMemo(() => summarize(merged.records, usdRate), [merged, usdRate])
  const set = (key, value) => setFilters((f) => ({ ...f, [key]: value }))
  const filtered = Object.values(filters).some(Boolean)

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>Loan Application Dashboard</h1>
          <p>
            {merged.records.length
              ? `${isoDay(range.min)} to ${isoDay(range.max)} · ${fmt(merged.records.length)} applications${merged.duplicates ? ` · ${fmt(merged.duplicates)} duplicate App IDs across files counted once` : ''}`
              : 'Analyse LMS loan listings across any number of time frames.'}
          </p>
        </div>
        <label className="rate">KHR per USD
          <input type="number" min="1" value={rate} onChange={(e) => setRate(e.target.value)} />
        </label>
      </header>

      <FileManager files={files} loading={loading} onAdd={addFiles} onRemove={removeFile}
        onToggle={(key) => setFiles((f) => f.map((x) => (x.key === key ? { ...x, active: !x.active } : x)))} />

      {merged.records.length > 0 && (
        <>
          <div className="filters">
            <label>From<input type="date" value={filters.from} onChange={(e) => set('from', e.target.value)} /></label>
            <label>To<input type="date" value={filters.to} onChange={(e) => set('to', e.target.value)} /></label>
            {SELECTS.map(([key, label]) => (
              <label key={key}>{label}
                <select value={filters[key]} onChange={(e) => set(key, e.target.value)}>
                  <option value="">All</option>
                  {options[key].map((o) => <option key={o}>{o}</option>)}
                </select>
              </label>
            ))}
            <label>Outcome
              <select value={filters.outcome} onChange={(e) => set('outcome', e.target.value)}>
                <option value="">All</option>
                {OUTCOMES.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
              </select>
            </label>
            <button onClick={() => setFilters(EMPTY_FILTERS)} disabled={!filtered}>Clear filters</button>
          </div>
          <nav className="tabs"><Segmented options={TABS} value={tab} onChange={setTab} /></nav>
          {records.length === 0 ? <p className="empty">No applications match these filters.</p> : (
            <main>
              {tab === 'overview' && <Overview records={records} stats={stats} rate={usdRate} />}
              {tab === 'rejections' && <Rejections records={records} rate={usdRate} />}
              {tab === 'segments' && <Segments records={records} stats={stats} rate={usdRate} />}
              {tab === 'periods' && <Periods files={files} records={records} filters={applied} rate={usdRate} />}
              {tab === 'listing' && <Listing records={records} />}
            </main>
          )}
        </>
      )}
    </div>
  )
}
