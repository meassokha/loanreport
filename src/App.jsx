import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { Briefcase, CalendarClock, FileSpreadsheet, Gauge, GitCompareArrows, LayoutDashboard, PieChart, Receipt, RotateCcw, ShieldX, Table2, Upload } from 'lucide-react'
import { EMPTY_FILTERS, OUTCOMES, applyFilters, distinct, fmt, isoDay, mergeFiles, summarize } from './lib/analyze.js'
import { useTheme } from './lib/hooks.js'
import { easeOut } from './lib/motion.js'
import Analysis from './components/Analysis.jsx'
import AppShell from './components/AppShell.jsx'
import FileManager from './components/FileManager.jsx'
import Listing from './components/Listing.jsx'
import Overview from './components/Overview.jsx'
import Periods from './components/Periods.jsx'
import Rejections from './components/Rejections.jsx'
import Revenue from './components/Revenue.jsx'
import Segments from './components/Segments.jsx'
import { Button, ThemeToggle } from './components/Widgets.jsx'

const PERFORMANCE = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, title: 'Overview' },
  { id: 'revenue', label: 'Revenue', icon: Receipt, title: 'Fee revenue' },
  { id: 'rejections', label: 'Rejections', icon: ShieldX, title: 'Rejections' },
]
const BORROWERS = [
  { id: 'term', label: 'Loan term', icon: CalendarClock, title: 'Loan term analysis' },
  { id: 'cbc', label: 'CBC score', icon: Gauge, title: 'CBC score analysis' },
  { id: 'occupation', label: 'Occupation', icon: Briefcase, title: 'Occupation analysis' },
  { id: 'segments', label: 'Segments', icon: PieChart, title: 'Segments' },
]
const RECORDS = [
  { id: 'periods', label: 'Compare periods', icon: GitCompareArrows, title: 'Compare periods' },
  { id: 'listing', label: 'Loan listing', icon: Table2, title: 'Loan listing' },
]
const PAGES = [...PERFORMANCE, ...BORROWERS, ...RECORDS]
const ANALYSES = ['term', 'cbc', 'occupation']
const REPORTS = { id: 'reports', label: 'Reports', icon: FileSpreadsheet, title: 'Attached reports' }
const SELECTS = [['whitelist', 'Whitelist program'], ['industry', 'Industry'], ['currency', 'Currency'], ['channel', 'Channel'], ['segment', 'Segment'], ['province', 'Province'], ['occupation', 'Occupation']]

export default function App() {
  const [files, setFiles] = useState([])
  const [loading, setLoading] = useState([])
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [rate, setRate] = useState('4000')
  const [page, setPage] = useState('overview')
  const [theme, setTheme] = useTheme()
  const picker = useRef(null)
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

  const hasData = merged.records.length > 0
  // With nothing to analyse, the Reports page is the only useful place to be.
  const current = hasData ? page : 'reports'
  const title = [...PAGES, REPORTS].find((p) => p.id === current).title
  const groups = [
    ...(hasData ? [{ title: 'Performance', items: PERFORMANCE }, { title: 'Borrowers & loans', items: BORROWERS }, { title: 'Records', items: RECORDS }] : []),
    { title: 'Data', items: [{ ...REPORTS, badge: files.length }] },
  ]
  const subtitle = hasData
    ? [
      `${isoDay(range.min)} to ${isoDay(range.max)}`,
      `${fmt(merged.records.length)} applications`,
      merged.duplicates && `${fmt(merged.duplicates)} duplicate App IDs counted once`,
      merged.excluded && `${fmt(merged.excluded)} pending or other-status applications left out`,
    ].filter(Boolean).join(' · ')
    : 'Analyse LMS loan listings across any number of time frames.'

  const actions = (
    <>
      <label className="rate"><span>KHR per USD</span>
        <input type="number" min="1" value={rate} onChange={(e) => setRate(e.target.value)} />
      </label>
      <ThemeToggle theme={theme} onChange={setTheme} />
      <Button variant="primary" onClick={() => picker.current.click()} aria-label="Add reports"><Upload size={17} aria-hidden /> <span>Add reports</span></Button>
      <input ref={picker} type="file" accept=".xlsx" multiple hidden onChange={(e) => { addFiles([...e.target.files]); e.target.value = '' }} />
    </>
  )

  return (
    <MotionConfig reducedMotion="user">
      <AppShell groups={groups} activeId={current} onSelect={setPage} actions={actions}>
        <div className="page-head">
          <h1>{hasData || files.length ? title : 'Loan Application Dashboard'}</h1>
          <p>{subtitle}</p>
        </div>

        {(current === 'reports' || loading.length > 0) && (
          <FileManager files={files} loading={loading} compact={current !== 'reports'} onAdd={addFiles} onRemove={removeFile}
            onToggle={(key) => setFiles((f) => f.map((x) => (x.key === key ? { ...x, active: !x.active } : x)))} />
        )}

        {hasData && current !== 'reports' && (
          <>
            <div className="card filters" role="group" aria-label="Filters">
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
                  <option value="approved">Approved (open + closed)</option>
                  {OUTCOMES.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                </select>
              </label>
              <Button onClick={() => setFilters(EMPTY_FILTERS)} disabled={!filtered}><RotateCcw size={15} aria-hidden /> Clear</Button>
            </div>
            {records.length === 0 ? <p className="empty">No applications match these filters.</p> : (
              <AnimatePresence mode="wait">
                <motion.div key={current} className="page" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.22, ease: easeOut } }} exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }}>
                  {current === 'overview' && <Overview records={records} stats={stats} rate={usdRate} />}
                  {current === 'revenue' && <Revenue records={records} stats={stats} rate={usdRate} />}
                  {current === 'rejections' && <Rejections records={records} rate={usdRate} />}
                  {ANALYSES.includes(current) && <Analysis id={current} records={records} stats={stats} rate={usdRate} />}
                  {current === 'segments' && <Segments records={records} stats={stats} rate={usdRate} />}
                  {current === 'periods' && <Periods files={files} records={records} filters={applied} rate={usdRate} />}
                  {current === 'listing' && <Listing records={records} />}
                </motion.div>
              </AnimatePresence>
            )}
          </>
        )}
      </AppShell>
    </MotionConfig>
  )
}
