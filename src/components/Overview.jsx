import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { Activity, BadgeCheck, Banknote, CircleCheckBig, FileText, Receipt } from 'lucide-react'
import { OUTCOMES, approvalRate, fmt, groupBy, pct, periodLabel, timeline, usd } from '../lib/analyze.js'
import { stagger } from '../lib/motion.js'
import { BarList, Card, Chart, Legend, Segmented } from './charts.jsx'
import { Kpi } from './Widgets.jsx'

const percent = (v) => `${v.toFixed(2)}%`
const money = (v) => usd(Math.round(v))
// The trend shows the decision only: approved is open and closed loans together.
const DECISIONS = [
  { key: 'disbursed', label: 'Approved', color: 'var(--series-1)' },
  { key: 'rejected', label: 'Rejected', color: 'var(--series-2)' },
]

export default function Overview({ records, stats, rate }) {
  const [unit, setUnit] = useState(null)
  const days = stats.min == null ? 0 : (stats.max - stats.min) / 86400000
  const grain = unit ?? (days > 150 ? 'month' : days > 45 ? 'week' : 'day')
  const trend = useMemo(() => timeline(records, grain, rate).map((g) => ({
    ...g,
    label: periodLabel(g.key),
    title: grain === 'week' ? `Week of ${periodLabel(g.key)} ${g.key.slice(0, 4)}` : `${periodLabel(g.key)}${grain === 'day' ? ` ${g.key.slice(0, 4)}` : ''}`,
    approvalRate: approvalRate(g),
  })), [records, grain, rate])
  const monthly = useMemo(() => timeline(records, 'month', rate).map((g) => ({ ...g, label: periodLabel(g.key) })), [records, rate])
  const hours = useMemo(() => {
    const found = new Map(groupBy(records, (r) => (r.applied == null ? null : new Date(r.applied).getUTCHours()), rate).map((g) => [g.key, g.apps]))
    return Array.from({ length: 24 }, (_, h) => ({ key: h, label: `${String(h).padStart(2, '0')}h`, apps: found.get(h) || 0 }))
  }, [records, rate])
  const weekdays = useMemo(() => {
    const found = new Map(groupBy(records, (r) => (r.applied == null ? null : new Date(r.applied).getUTCDay()), rate).map((g) => [g.key, g]))
    return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label, i) => ({ key: label, label, apps: found.get((i + 1) % 7)?.apps || 0 }))
  }, [records, rate])

  const present = OUTCOMES.filter((o) => stats[o.key])
  const decisions = DECISIONS.filter((d) => stats[d.key])
  const funnel = [
    { label: 'Applications', value: stats.apps },
    { label: 'Passed app decision', value: stats.passed },
    { label: 'Approved & disbursed', value: stats.disbursed },
  ]

  return (
    <>
      <motion.div className="kpis" initial="hidden" animate="show" variants={stagger}>
        <Kpi label="Applications" icon={FileText} value={stats.apps} format={fmt} sub={`${fmt(stats.customers)} unique customers (CIF)`} />
        <Kpi label="Approval rate" icon={BadgeCheck} tone={3} value={approvalRate(stats)} format={percent}
          sub={`${fmt(stats.disbursed)} disbursed · ${fmt(stats.rejected)} rejected`} />
        <Kpi label="Active loans" icon={Activity} value={stats.active} format={fmt} sub={`${pct(stats.active, stats.disbursed)} of disbursed loans`} />
        <Kpi label="Paid off loans" icon={CircleCheckBig} tone={3} value={stats.closed} format={fmt} sub={`${pct(stats.closed, stats.disbursed)} of disbursed loans`} />
        <Kpi label="Disbursed amount" icon={Banknote} value={stats.disbursedUsd} format={usd}
          sub={stats.disbursed ? `Average ${usd(stats.disbursedUsd / stats.disbursed)} per loan` : 'No disbursements'} />
        <Kpi label="Fee revenue" icon={Receipt} tone={2} value={stats.revenueUsd} format={money}
          sub={stats.disbursedUsd ? `${pct(stats.revenueUsd, stats.disbursedUsd, 2)} of disbursed amount, excluding interest` : 'Fees only, excluding interest'} />
      </motion.div>
      <div className="cards">
        <Card title="Application funnel" note="Share of all applications. Passed app decision = App_Status APPROVED; the final result is Loan_Status.">
          <BarList items={funnel} detail={(i) => pct(i.value, stats.apps, 2)} />
          <p className="callout"><b>{fmt(stats.passedRejected)}</b> applications passed the app decision but ended as rejected ({pct(stats.passedRejected, stats.passed)} of those that passed).</p>
        </Card>
        <Card title="Loan status" note="Final result by Loan_Status">
          <BarList items={present.map((o) => ({ label: o.label, value: stats[o.key] }))} detail={(i) => pct(i.value, stats.apps, 2)} />
        </Card>
        <Card wide title="Applications over time" note="By application date. Approved = Loan_Status open + closed."
          actions={<Segmented value={grain} onChange={setUnit} options={[['day', 'Day'], ['week', 'Week'], ['month', 'Month']]} />}>
          <Legend items={decisions} />
          <Chart data={trend} series={decisions} height={260} tooltipExtra={(d) => `${fmt(d.apps)} applications · ${usd(d.disbursedUsd)} disbursed`} />
        </Card>
        <Card wide title="Approved applications by month" note={`${fmt(stats.disbursed)} approved (Loan_Status open + closed), by application date`}>
          <Chart data={monthly} series={DECISIONS.slice(0, 1)} height={220}
            tooltipExtra={(d) => `${percent(approvalRate(d))} of ${fmt(d.apps)} applications · ${usd(d.disbursedUsd)} disbursed`} />
          <ul className="month-totals">
            {monthly.map((m) => <li key={m.key}><span>{m.label}</span><b>{fmt(m.disbursed)}</b><small>{percent(approvalRate(m))} of {fmt(m.apps)}</small></li>)}
          </ul>
        </Card>
        <Card title="Approval rate trend" note="Disbursed (open + closed) ÷ applications, %">
          <Chart type="line" data={trend} series={[{ key: 'approvalRate', label: 'Approval rate', color: 'var(--series-1)' }]} format={(v) => `${Number(v.toFixed(2))}%`} />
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
