import { useState } from 'react'
import { downloadCsv, fmt, totalApproved, usd } from '../lib/analyze.js'

const ratio = (a, b) => (b ? (a / b) * 100 : 0)
const percent = (v) => `${v.toFixed(1)}%`

const STAT_COLUMNS = [
  { id: 'apps', label: 'Applications', get: (g) => g.apps, format: fmt },
  { id: 'approvedAll', label: 'Approved', get: totalApproved, format: fmt },
  { id: 'approvalRate', label: 'Approval rate', get: (g) => ratio(totalApproved(g), g.apps), format: percent, bar: true },
  { id: 'rejected', label: 'Rejected', get: (g) => g.rejected, format: fmt },
  { id: 'disbursed', label: 'Disbursed', get: (g) => g.disbursed, format: fmt },
  { id: 'takeUp', label: 'Take-up', get: (g) => ratio(g.disbursed, totalApproved(g)), format: percent },
  { id: 'disbursedUsd', label: 'Disbursed USD', get: (g) => g.disbursedUsd, format: usd },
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
        {sorted.length > limit && <button onClick={() => setAll(!all)}>{all ? `Show top ${limit}` : `Show all ${fmt(sorted.length)} rows`}</button>}
        <button onClick={exportCsv}>Export CSV</button>
      </div>
    </>
  )
}
