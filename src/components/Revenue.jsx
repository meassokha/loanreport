import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { Calculator, FileCheck2, HandCoins, Receipt } from 'lucide-react'
import { DIMENSIONS, FEES, breakdown, dimensionById, fmt, pct, periodLabel, timeline, usd } from '../lib/analyze.js'
import { stagger } from '../lib/motion.js'
import { BarList, Card, Chart, Legend, Segmented } from './charts.jsx'
import StatsTable from './StatsTable.jsx'
import { Kpi } from './Widgets.jsx'

const money = (v) => usd(Math.round(v))

export default function Revenue({ records, stats, rate }) {
  const [grain, setGrain] = useState('month')
  const [dim, setDim] = useState('term')
  const dimension = dimensionById(dim)
  const trend = useMemo(() => timeline(records, grain, rate).map((g) => ({
    ...g,
    label: periodLabel(g.key),
    title: grain === 'week' ? `Week of ${periodLabel(g.key)}` : periodLabel(g.key),
  })), [records, grain, rate])
  const rows = useMemo(() => breakdown(records, dimension, rate), [records, dimension, rate])
  const top = rows.filter((g) => g.revenueUsd > 0).sort((a, b) => b.revenueUsd - a.revenueUsd).slice(0, 12)

  return (
    <>
      <motion.div className="kpis four" initial="hidden" animate="show" variants={stagger}>
        <Kpi label="Total fee revenue" icon={Receipt} tone={2} value={stats.revenueUsd} format={money} sub="Interest earned is not included" />
        <Kpi label="Loans earning fees" icon={FileCheck2} value={stats.disbursed} format={fmt} sub={`${fmt(stats.active)} active · ${fmt(stats.closed)} paid off`} />
        <Kpi label="Average per loan" icon={Calculator} tone={3} value={stats.disbursed ? stats.revenueUsd / stats.disbursed : 0} format={(v) => `$${v.toFixed(2)}`} sub="Fee revenue ÷ disbursed loans" />
        <Kpi label="Fee yield" icon={HandCoins} value={stats.disbursedUsd ? (stats.revenueUsd / stats.disbursedUsd) * 100 : 0} format={(v) => `${v.toFixed(2)}%`} sub={`On ${usd(stats.disbursedUsd)} disbursed`} />
      </motion.div>
      <div className="cards">
        <Card title="Revenue by fee type" note="USD equivalent">
          <BarList color="var(--series-2)" items={FEES.map((f) => ({ label: f.label, value: stats[f.key] }))} format={money} detail={(i) => pct(i.value, stats.revenueUsd)} />
        </Card>
        <Card title="Revenue by loan status" note="Fees from loans still open and loans paid off">
          <RevenueByStatus records={records} rate={rate} total={stats.revenueUsd} />
        </Card>
        <Card wide title="Revenue over time" note="By application date"
          actions={<Segmented value={grain} onChange={setGrain} options={[['day', 'Day'], ['week', 'Week'], ['month', 'Month']]} />}>
          <Legend items={FEES} />
          <Chart data={trend} series={FEES} height={260} format={money} tooltipExtra={(d) => `Total ${money(d.revenueUsd)} from ${fmt(d.disbursed)} loans`} />
        </Card>
        <Card wide title="Where revenue comes from" note={`Top groups by ${dimension.label.toLowerCase()}`}
          actions={
            <label>Break down by
              <select value={dim} onChange={(e) => setDim(e.target.value)}>
                {DIMENSIONS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
              </select>
            </label>
          }>
          <BarList color="var(--series-2)" items={top.map((g) => ({ label: g.name, value: g.revenueUsd }))} format={money} detail={(i) => pct(i.value, stats.revenueUsd)} />
          <StatsTable key={dim} rows={rows} nameLabel={dimension.label} order={dimension.order} filename={`revenue-by-${dim}.csv`} limit={20} />
        </Card>
      </div>
    </>
  )
}

function RevenueByStatus({ records, rate, total }) {
  const rows = breakdown(records, { of: (r) => r.outcome }, rate)
  const items = [['active', 'Active (open)'], ['closed', 'Paid off (closed)']]
    .map(([key, label]) => ({ label, value: rows.find((g) => g.key === key)?.revenueUsd ?? 0 }))
  return <BarList color="var(--series-3)" items={items} format={money} detail={(i) => pct(i.value, total)} />
}
