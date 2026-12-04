import { useDeferredValue, useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import { dateTime, downloadListing, fmt, outcomeLabel } from '../lib/analyze.js'
import { Card } from './charts.jsx'
import { Button } from './Widgets.jsx'

const PAGE = 50
const COLUMNS = [
  ['applied', 'Applied', (r) => dateTime(r.applied)],
  ['id', 'App ID', (r) => r.id],
  ['name', 'Customer', (r) => r.name],
  ['cif', 'CIF', (r) => r.cif],
  ['phone', 'Phone', (r) => r.phone],
  ['outcome', 'Outcome', (r) => <span className={`badge ${r.outcome}`}>{outcomeLabel[r.outcome]}</span>],
  ['appStatus', 'App status', (r) => r.appStatus],
  ['loanStatus', 'Loan status', (r) => r.loanStatus],
  ['currency', 'Ccy', (r) => r.currency],
  ['requested', 'Requested', (r) => fmt(r.requested), true],
  ['disbursed', 'Disbursed', (r) => (r.disbursed ? fmt(r.disbursed) : ''), true],
  ['term', 'Term', (r) => r.term, true],
  ['whitelist', 'Whitelist', (r) => r.whitelist],
  ['industry', 'Industry', (r) => r.industry],
  ['occupation', 'Occupation', (r) => r.occupation],
  ['segment', 'Segment', (r) => r.segment],
  ['province', 'Province', (r) => r.province],
  ['reason', 'Reason / note', (r) => r.reason],
]

export default function Listing({ records }) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState({ key: 'applied', dir: -1 })
  const [page, setPage] = useState(0)
  const search = useDeferredValue(query.trim().toLowerCase())
  const rows = useMemo(() => {
    const found = search
      ? records.filter((r) => [r.id, r.loanId, r.name, r.cif, r.phone, r.account, r.employer].some((v) => v.toLowerCase().includes(search)))
      : [...records]
    const { key, dir } = sort
    return found.sort((a, b) => {
      const x = a[key] ?? ''
      const y = b[key] ?? ''
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })) * dir
    })
  }, [records, search, sort])
  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const current = Math.min(page, pages - 1)

  return (
    <div className="cards">
      <Card wide title="Loan listing" note={`${fmt(rows.length)} applications. Contains customer data — handle exports accordingly.`}
        actions={
          <div className="toolbar">
            <input type="search" placeholder="Search name, ID, CIF, phone, employer" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0) }} />
            <Button onClick={() => downloadListing(rows)} disabled={!rows.length}><Download size={15} aria-hidden /> Export CSV</Button>
          </div>
        }>
        <div className="scroll">
          <table className="listing">
            <thead>
              <tr>
                {COLUMNS.map(([key, label, , numeric]) => (
                  <th key={key} className={numeric ? 'num' : ''}>
                    <button onClick={() => { setSort((s) => ({ key, dir: s.key === key ? -s.dir : 1 })); setPage(0) }}>
                      {label}{sort.key === key ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(current * PAGE, (current + 1) * PAGE).map((r) => (
                <tr key={r.id}>
                  {COLUMNS.map(([key, , render, numeric]) => <td key={key} className={numeric ? 'num' : ''} title={key === 'reason' ? r.reasonRaw : undefined}>{render(r)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-foot">
          <Button disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</Button>
          <span>Page {fmt(current + 1)} of {fmt(pages)}</span>
          <Button disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</Button>
        </div>
      </Card>
    </div>
  )
}
