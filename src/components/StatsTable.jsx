import { useState } from 'react'
import { Download } from 'lucide-react'
import { approvalRate, downloadCsv, fmt, usd } from '../lib/analyze.js'
import { Button } from './Widgets.jsx'

const percent = (v) => `${v.toFixed(1)}%`
const money = (v) => usd(Math.round(v))

const STAT_COLUMNS = [
  { id: 'apps', label: 'Applications', get: (g) => g.apps, format: fmt },
  { id: 'disbursed', label: 'Disbursed', get: (g) => g.disbursed, format: fmt },
  { id: 'approvalRate', label: 'Approval rate', get: approvalRate, format: percent, bar: true },
  { id: 'active', label: 'Active', get: (g) => g.active, format: fmt },
  { id: 'closed', label: 'Paid off', get: (g) => g.closed, format: fmt },
  { id: 'rejected', label: 'Rejected', get: (g) => g.rejected, format: fmt },
  { id: 'disbursedUsd', label: 'Disbursed USD', get: (g) => g.disbursedUsd, format: usd },
  { id: 'revenueUsd', label: 'Fee revenue', get: (g) => g.revenueUsd, format: money },
  { id: 'avgRequested', label: 'Avg requested', get: (g) => (g.apps ? g.requestedUsd / g.apps : 0), format: usd },
]

export default function StatsTable({ rows, nameLabel, order, filename, limit = 50 }) {
  const [sort, setSort] = useState(null)
  const [all, setAll] = useState(false)
  const column = sort && STAT_COLUMNS.find((c) => c.id === sort.id)
  const sorted = [...rows]
  if (column) sorted.sort((a, b) => (column.get(a) - column.get(b)) * sort.dir)
  else if (sort?.id === 'key') sorted.sort((a, b) => String(a.key).localeCompare(String(b.key), undefined, { numeric: true }) * sort.dir)
  else if (order) sorted.sort((a, b) => order(a.key) - order(b.key))
  const toggle = (id) => setSort((s) => (s?.id === id ? { id, dir: -s.dir } : { id, dir: id === 'key' ? 1 : -1 }))
  const arrow = (id) => (sort?.id === id ? (sort.dir > 0 ? ' ↑' : ' ↓') : '')
  const shown = all ? sorted : sorted.slice(0, limit)
  const exportCsv = () => downloadCsv(filename, [nameLabel, ...STAT_COLUMNS.map((c) => c.label)],
    sorted.map((g) => [g.name ?? g.key, ...STAT_COLUMNS.map((c) => Math.round(c.get(g) * 100) / 100)]))

  return (
    <>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th><button onClick={() => toggle('key')}>{nameLabel}{arrow('key')}</button></th>
              {STAT_COLUMNS.map((c) => <th key={c.id} className="num"><button onClick={() => toggle(c.id)}>{c.label}{arrow(c.id)}</button></th>)}
            </tr>
          </thead>
          <tbody>
            {shown.map((g) => (
              <tr key={g.key}>
                <td>{g.name ?? g.key}</td>
                {STAT_COLUMNS.map((c) => (
                  <td key={c.id} className="num">
                    {c.bar && <span className="meter"><span style={{ width: `${c.get(g)}%` }} /></span>}
                    {c.format(c.get(g))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="table-foot">
        {sorted.length > limit && <Button onClick={() => setAll(!all)}>{all ? `Show top ${limit}` : `Show all ${fmt(sorted.length)} rows`}</Button>}
        <Button onClick={exportCsv}><Download size={15} aria-hidden /> Export CSV</Button>
      </div>
    </>
  )
}
