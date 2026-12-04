import { useMemo } from 'react'
import { motion } from 'motion/react'
import { BadgeCheck, Banknote, FileText, Receipt } from 'lucide-react'
import { approvalRate, breakdown, dimensionById, fmt, isDisbursed, isUnknown, median, pct, usd } from '../lib/analyze.js'
import { stagger } from '../lib/motion.js'
import { BarList, Card } from './charts.jsx'
import StatsTable from './StatsTable.jsx'
import { Kpi } from './Widgets.jsx'

const money = (v) => usd(Math.round(v))
const percent = (v) => `${v.toFixed(2)}%`
const average = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null)

// A rate from a handful of applications says little, so small groups can't win "highest approval rate".
const MIN_GROUP = 100

const best = (rows, score) => rows.reduce((top, g) => (score(g) > (top ? score(top) : 0) ? g : top), null)

// What the typical disbursed and rejected applicant looks like, for the measures that are numbers.
const COMPARE = {
  term: { title: 'Typical loan term', note: 'Median months requested', value: (r) => Number(r.term) || null, summary: median, format: (v) => `${fmt(v)} months` },
  cbc: { title: 'Average CBC score', note: 'Applications with a numeric score only; SE codes and missing scores are not averaged', value: (r) => r.cbcScore, summary: average, format: fmt },
}

function Comparison({ spec, records }) {
  const rows = [['Disbursed (open + closed)', isDisbursed], ['Rejected', (r) => r.outcome === 'rejected'], ['All applications', () => true]]
    .map(([label, test]) => {
      const values = []
      for (const r of records) {
        if (!test(r)) continue
        const v = spec.value(r)
        if (v != null) values.push(v)
      }
      return { label, value: spec.summary(values), count: values.length }
    })
    .filter((row) => row.value != null)
  return (
    <Card wide title={spec.title} note={spec.note}>
      <BarList items={rows} format={spec.format} detail={(i) => `from ${fmt(i.count)}`} />
    </Card>
  )
}

export default function Analysis({ id, records, stats, rate }) {
  const dimension = dimensionById(id)
  const rows = useMemo(() => breakdown(records, dimension, rate), [records, dimension, rate])
  const known = rows.filter((g) => !isUnknown(dimension, g.key))
  const popular = best(known, (g) => g.apps)
  const booked = best(known, (g) => g.disbursed)
  const likely = best(known.filter((g) => g.apps >= MIN_GROUP), approvalRate)
  const earner = best(known, (g) => g.revenueUsd)
  const items = (value) => rows.map((g) => ({ label: g.name, value: value(g) }))

  return (
    <>
      <motion.div className="kpis four" initial="hidden" animate="show" variants={stagger}>
        <Kpi label="Most popular (applications)" icon={FileText} value={popular?.name ?? '–'}
          sub={popular ? `${fmt(popular.apps)} applications · ${pct(popular.apps, stats.apps)} of all` : 'No data'} />
        <Kpi label="Most disbursed" icon={Banknote} tone={3} value={booked?.name ?? '–'}
          sub={booked ? `${fmt(booked.disbursed)} loans · ${pct(booked.disbursed, stats.disbursed)} of disbursed` : 'No disbursed loans'} />
        <Kpi label="Highest approval rate" icon={BadgeCheck} tone={3} value={likely?.name ?? '–'}
          sub={likely ? `${percent(approvalRate(likely))} of ${fmt(likely.apps)} applications` : `Needs a group with ${MIN_GROUP}+ applications and a disbursement`} />
        <Kpi label="Most fee revenue" icon={Receipt} tone={2} value={earner?.name ?? '–'}
          sub={earner ? `${money(earner.revenueUsd)} · ${pct(earner.revenueUsd, stats.revenueUsd)} of revenue` : 'No fee revenue'} />
      </motion.div>
      <div className="cards">
        <Card title="Applications" note={dimension.label}>
          <BarList items={items((g) => g.apps)} detail={(i) => pct(i.value, stats.apps)} />
        </Card>
        <Card title="Disbursed loans" note="Open + closed">
          <BarList color="var(--series-3)" items={items((g) => g.disbursed)} detail={(i) => pct(i.value, stats.disbursed)} />
        </Card>
        <Card title="Approval rate" note="Disbursed ÷ applications in each group">
          <BarList items={rows.map((g) => ({ label: g.name, value: approvalRate(g), apps: g.apps }))} format={percent} detail={(i) => `of ${fmt(i.apps)}`} />
        </Card>
        <Card title="Fee revenue" note="Upfront + disbursement + processing fees, USD">
          <BarList color="var(--series-2)" items={items((g) => g.revenueUsd)} format={money} detail={(i) => pct(i.value, stats.revenueUsd)} />
        </Card>
        {COMPARE[id] && <Comparison spec={COMPARE[id]} records={records} />}
        <Card wide title={`${dimension.label} performance`} note="Click a column heading to sort">
          <StatsTable rows={rows} nameLabel={dimension.label} order={dimension.order} filename={`by-${id}.csv`} />
        </Card>
      </div>
    </>
  )
}
