import { useMemo, useState } from 'react'
import { breakdown, dimensionById, fmt, groupBy, passedDecision, pct, periodKey, periodLabel } from '../lib/analyze.js'
import { BarList, Card, Segmented } from './charts.jsx'

function reasons(records, rate) {
  return groupBy(records, (r) => r.reason, rate)
    .map((g) => ({ label: g.key, value: g.apps }))
    .sort((a, b) => b.value - a.value)
}

function ReasonCard({ title, note, list, total }) {
  return (
    <Card title={title} note={`${fmt(total)} ${note}`}>
      <BarList color="var(--series-2)" items={list.slice(0, 12)} detail={(i) => pct(i.value, total)} />
      {list.length > 12 && <p className="note">{list.length - 12} less common reasons not shown.</p>}
    </Card>
  )
}

export default function Rejections({ records, rate }) {
  const [dim, setDim] = useState('amount')
  const rejected = useMemo(() => records.filter((r) => r.outcome === 'rejected'), [records])
  const atDecision = useMemo(() => rejected.filter((r) => !passedDecision(r)), [rejected])
  const afterDecision = useMemo(() => rejected.filter(passedDecision), [rejected])
  const allReasons = useMemo(() => reasons(rejected, rate), [rejected, rate])
  const monthly = useMemo(() => {
    const top = allReasons.slice(0, 6).map((r) => r.label)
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
  }, [rejected, allReasons])
  const dimension = dimensionById(dim)
  const byDim = useMemo(() => {
    const rows = breakdown(records, dimension, rate)
    return rows.slice(0, 15)
  }, [records, dimension, rate])

  return (
    <div className="cards">
      <ReasonCard title="Rejected at app decision" note="applications with App_Status REJECTED" list={reasons(atDecision, rate)} total={atDecision.length} />
      <ReasonCard title="Passed app decision, then rejected" note="applications with App_Status APPROVED but Loan_Status rejected" list={reasons(afterDecision, rate)} total={afterDecision.length} />
      <Card wide title="Rejection rate by group" note="Rejected ÷ applications in each group"
        actions={
          <Segmented value={dim} onChange={setDim}
            options={[['amount', 'Amount'], ['term', 'Term'], ['cbc', 'CBC score'], ['segment', 'Segment'], ['occupation', 'Occupation']]} />
        }>
        <BarList color="var(--series-2)" items={byDim.map((g) => ({ label: g.name, value: (g.rejected / g.apps) * 100, apps: g.apps }))}
          format={(v) => `${v.toFixed(2)}%`} detail={(i) => `of ${fmt(i.apps)}`} />
        {dim === 'occupation' && <p className="note">The 15 largest groups.</p>}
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
