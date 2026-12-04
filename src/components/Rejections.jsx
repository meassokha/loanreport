import { useMemo, useState } from 'react'
import { DIMENSIONS, breakdown, fmt, periodLabel, groupBy, pct, periodKey } from '../lib/analyze.js'
import { BarList, Card, Segmented } from './charts.jsx'

function reasons(records, rate) {
  return groupBy(records, (r) => r.reason, rate)
    .map((g) => ({ label: g.key, value: g.apps }))
    .sort((a, b) => b.value - a.value)
}

export default function Rejections({ records, rate }) {
  const [dim, setDim] = useState('amount')
  const rejected = useMemo(() => records.filter((r) => r.outcome === 'rejected'), [records])
  const idle = useMemo(() => records.filter((r) => r.outcome === 'approved'), [records])
  const rejectedReasons = useMemo(() => reasons(rejected, rate), [rejected, rate])
  const idleReasons = useMemo(() => reasons(idle, rate), [idle, rate])
  const monthly = useMemo(() => {
    const top = rejectedReasons.slice(0, 6).map((r) => r.label)
    const months = new Map()
    for (const r of rejected) {
      const month = periodKey.month(r)
      if (!month) continue
      let m = months.get(month)
      if (!m) months.set(month, (m = { total: 0, counts: {} }))
      m.total++
      m.counts[r.reason] = (m.counts[r.reason] || 0) + 1
    }
    return { top, months: [...months].sort(([a], [b]) => a.localeCompare(b)) }
  }, [rejected, rejectedReasons])
  const dimension = DIMENSIONS.find((d) => d.id === dim)
  const byDim = useMemo(() => {
    const rows = breakdown(records, dimension, rate)
    if (dimension.order) rows.sort((a, b) => dimension.order(a.key) - dimension.order(b.key))
    else rows.sort((a, b) => b.apps - a.apps)
    return rows.slice(0, 15)
  }, [records, dimension, rate])

  return (
    <div className="cards">
      <Card title="Why applications are rejected" note={`${fmt(rejected.length)} rejected applications`}>
        <BarList color="var(--series-2)" items={rejectedReasons.slice(0, 12)} detail={(i) => pct(i.value, rejected.length)} />
        {rejectedReasons.length > 12 && <p className="note">{rejectedReasons.length - 12} less common reasons not shown.</p>}
      </Card>
      <Card title="Approved but not disbursed" note={`${fmt(idle.length)} applications, by the note recorded on them`}>
        <BarList color="var(--series-3)" items={idleReasons.slice(0, 12)} detail={(i) => pct(i.value, idle.length)} />
      </Card>
      <Card wide title="Rejection and take-up rates by group" note="Which groups are rejected most, and which approvals go unused"
        actions={
          <Segmented value={dim} onChange={setDim}
            options={[['amount', 'Amount'], ['income', 'Income'], ['term', 'Term'], ['cbc', 'CBC score'], ['segment', 'Segment'], ['occupation', 'Occupation']]} />
        }>
        <div className="split">
          <div>
            <h3>Rejection rate</h3>
            <BarList color="var(--series-2)" items={byDim.map((g) => ({ label: g.key, value: (g.rejected / g.apps) * 100, apps: g.apps }))}
              format={(v) => `${v.toFixed(1)}%`} detail={(i) => `of ${fmt(i.apps)}`} />
          </div>
          <div>
            <h3>Take-up rate (disbursed ÷ approved)</h3>
            <BarList items={byDim.map((g) => ({ label: g.key, value: g.approved + g.disbursed ? (g.disbursed / (g.approved + g.disbursed)) * 100 : 0, apps: g.approved + g.disbursed }))}
              format={(v) => `${v.toFixed(1)}%`} detail={(i) => `of ${fmt(i.apps)}`} />
          </div>
        </div>
      </Card>
      <Card wide title="Top rejection reasons by month" note="Count and share of that month’s rejections">
        <div className="scroll">
          <table>
            <thead><tr><th>Reason</th>{monthly.months.map(([m]) => <th key={m} className="num">{periodLabel(m)}</th>)}</tr></thead>
            <tbody>
              {monthly.top.map((reason) => (
                <tr key={reason}>
                  <td>{reason}</td>
                  {monthly.months.map(([key, m]) => <td key={key} className="num">{fmt(m.counts[reason] || 0)}<small>{pct(m.counts[reason] || 0, m.total)}</small></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
