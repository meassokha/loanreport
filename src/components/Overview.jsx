import { useMemo, useState } from 'react'
import { OUTCOMES, fmt, groupBy, pct, periodLabel, timeline, totalApproved, usd } from '../lib/analyze.js'
import { BarList, Card, Chart, Legend, Segmented } from './charts.jsx'

function Kpi({ label, value, sub }) {
  return (
    <div className="kpi">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{sub}</small>
    </div>
  )
}

export default function Overview({ records, stats, rate }) {
  const [unit, setUnit] = useState(null)
  const days = stats.min == null ? 0 : (stats.max - stats.min) / 86400000
  const grain = unit ?? (days > 150 ? 'month' : days > 45 ? 'week' : 'day')
  const trend = useMemo(() => timeline(records, grain, rate).map((g) => ({
    ...g,
    label: periodLabel(g.key),
    title: grain === 'week' ? `Week of ${periodLabel(g.key)} ${g.key.slice(0, 4)}` : `${periodLabel(g.key)}${grain === 'day' ? ` ${g.key.slice(0, 4)}` : ''}`,
    approvalRate: (totalApproved(g) / g.apps) * 100,
    takeUp: totalApproved(g) ? (g.disbursed / totalApproved(g)) * 100 : 0,
  })), [records, grain, rate])
  const hours = useMemo(() => {
    const found = new Map(groupBy(records, (r) => (r.applied == null ? null : new Date(r.applied).getUTCHours()), rate).map((g) => [g.key, g.apps]))
    return Array.from({ length: 24 }, (_, h) => ({ key: h, label: `${String(h).padStart(2, '0')}h`, apps: found.get(h) || 0 }))
  }, [records, rate])
  const weekdays = useMemo(() => {
    const found = new Map(groupBy(records, (r) => (r.applied == null ? null : new Date(r.applied).getUTCDay()), rate).map((g) => [g.key, g]))
    return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label, i) => ({ key: label, label, apps: found.get((i + 1) % 7)?.apps || 0 }))
  }, [records, rate])

  const approved = totalApproved(stats)
  const present = OUTCOMES.filter((o) => stats[o.key])
  const funnel = [
    { label: 'Applications', value: stats.apps },
    { label: 'Approved', value: approved },
    { label: 'Disbursed', value: stats.disbursed },
  ]

  return (
    <>
      <div className="kpis">
        <Kpi label="Applications" value={fmt(stats.apps)} sub={`${fmt(stats.customers)} unique customers (CIF)`} />
        <Kpi label="Approval rate" value={pct(approved, stats.apps)} sub={`${fmt(approved)} approved · ${fmt(stats.rejected)} rejected`} />
        <Kpi label="Take-up rate" value={pct(stats.disbursed, approved)} sub={`${fmt(stats.disbursed)} disbursed of approved`} />
        <Kpi label="Disbursed amount" value={usd(stats.disbursedUsd)} sub={stats.disbursed ? `Average ${usd(stats.disbursedUsd / stats.disbursed)} per loan` : 'No disbursements'} />
        <Kpi label="Requested amount" value={usd(stats.requestedUsd)} sub={stats.apps ? `Average ${usd(stats.requestedUsd / stats.apps)} per application` : ''} />
        <Kpi label="Fees on disbursed loans" value={usd(stats.feesUsd)} sub={stats.disbursedUsd ? `${pct(stats.feesUsd, stats.disbursedUsd, 2)} of disbursed amount` : ''} />
      </div>
      <div className="cards">
        <Card title="Application funnel" note="Share of all applications">
          <BarList items={funnel} detail={(i) => pct(i.value, stats.apps)} />
          <p className="callout"><b>{fmt(stats.approved)}</b> approved applications ({pct(stats.approved, approved)} of approvals) were never disbursed.</p>
        </Card>
        <Card title="Outcome mix" note="Where applications ended up">
          <BarList items={present.map((o) => ({ label: o.label, value: stats[o.key] }))} detail={(i) => pct(i.value, stats.apps)} />
        </Card>
        <Card wide title="Applications over time" note="By application date, split by outcome"
          actions={<Segmented value={grain} onChange={setUnit} options={[['day', 'Day'], ['week', 'Week'], ['month', 'Month']]} />}>
          <Legend items={present} />
          <Chart data={trend} series={present} height={260} tooltipExtra={(d) => `${fmt(d.apps)} applications · ${usd(d.disbursedUsd)} disbursed`} />
        </Card>
        <Card title="Approval rate trend" note="Approved ÷ applications, %">
          <Chart type="line" data={trend} series={[{ key: 'approvalRate', label: 'Approval rate', color: 'var(--series-1)' }]} format={(v) => `${v.toFixed(v % 1 ? 1 : 0)}%`} />
        </Card>
        <Card title="Disbursed amount trend" note="USD equivalent, by application date">
          <Chart data={trend} series={[{ key: 'disbursedUsd', label: 'Disbursed', color: 'var(--series-1)' }]} format={usd} />
        </Card>
        <Card title="Applications by hour of day">
          <Chart data={hours} series={[{ key: 'apps', label: 'Applications', color: 'var(--series-1)' }]} height={200} />
        </Card>
        <Card title="Applications by weekday">
          <Chart data={weekdays} series={[{ key: 'apps', label: 'Applications', color: 'var(--series-1)' }]} height={200} />
        </Card>
        <Card wide title="Applications per customer" note="How many customers applied once or repeatedly (counted by CIF)">
          <BarList items={stats.repeat.filter((b) => b.value)} detail={(i) => pct(i.value, stats.customers)} />
        </Card>
      </div>
    </>
  )
}
