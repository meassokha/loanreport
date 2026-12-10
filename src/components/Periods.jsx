import { useMemo } from 'react'
import { analysable, applyFilters, approvalRate, fmt, periodLabel, summarize, timeline, usd } from '../lib/analyze.js'
import { Card } from './charts.jsx'
import StatsTable from './StatsTable.jsx'

function Change({ now, before, unit = '%' }) {
  if (before == null || (unit === '%' && !before)) return null
  const delta = unit === '%' ? ((now - before) / before) * 100 : now - before
  const direction = delta > 0.05 ? 'up' : delta < -0.05 ? 'down' : 'flat'
  return <small className={`change ${direction}`}>{{ up: '▲', down: '▼', flat: '•' }[direction]} {Math.abs(delta).toFixed(1)}{unit === '%' ? '%' : ' pts'}</small>
}

export default function Periods({ files, records, filters, rate }) {
  const perFile = useMemo(() => files
    .filter((f) => f.active && f.kind !== 'summary')
    .map((f) => {
      const s = summarize(applyFilters(analysable(f.records), filters), rate)
      return { ...s, key: f.key, name: `${f.meta.period.replace(/^From:\s*/i, '') || f.name}`, start: s.min ?? 0 }
    })
    .sort((a, b) => a.start - b.start), [files, filters, rate])
  const months = useMemo(() => timeline(records, 'month', rate), [records, rate])

  const metrics = [
    ['Applications', (m) => m.apps, fmt],
    ['Approval rate', approvalRate, (v) => `${v.toFixed(2)}%`, 'pts'],
    ['Disbursed loans', (m) => m.disbursed, fmt],
    ['Active loans', (m) => m.active, fmt],
    ['Paid off loans', (m) => m.closed, fmt],
    ['Rejected', (m) => m.rejected, fmt],
    ['Disbursed USD', (m) => m.disbursedUsd, usd],
    ['Fee revenue USD', (m) => m.revenueUsd, usd],
    ['Requested USD', (m) => m.requestedUsd, usd],
  ]

  return (
    <div className="cards">
      <Card wide title="Compare attached reports" note="One row per file, with the current filters applied">
        <StatsTable rows={perFile} nameLabel="Report period" order={null} filename="by-report.csv" />
        {perFile.length < 2 && <p className="note">Attach another report to compare time frames side by side.</p>}
      </Card>
      <Card wide title="Month-on-month" note="Change is against the previous month shown. A partly covered month will look lower.">
        <div className="scroll">
          <table>
            <thead><tr><th>Metric</th>{months.map((m) => <th key={m.key} className="num">{periodLabel(m.key)}</th>)}</tr></thead>
            <tbody>
              {metrics.map(([label, get, format, unit]) => (
                <tr key={label}>
                  <td>{label}</td>
                  {months.map((m, i) => <td key={m.key} className="num">{format(get(m))}<Change now={get(m)} before={i ? get(months[i - 1]) : null} unit={unit} /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
