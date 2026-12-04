import { useMemo, useState } from 'react'
import { DIMENSIONS, breakdown, pct, usd } from '../lib/analyze.js'
import { BarList, Card } from './charts.jsx'
import StatsTable from './StatsTable.jsx'

export default function Segments({ records, stats, rate }) {
  const [dim, setDim] = useState('province')
  const dimension = DIMENSIONS.find((d) => d.id === dim)
  const rows = useMemo(() => breakdown(records, dimension, rate).sort((a, b) => b.apps - a.apps), [records, dimension, rate])
  const known = rows.filter((g) => g.key !== 'Not recorded')
  const top = (field) => [...known].sort((a, b) => b[field] - a[field]).slice(0, 10).filter((g) => g[field]).map((g) => ({ label: g.key, value: g[field] }))

  return (
    <>
      <div className="toolbar">
        <label>Analyse by
          <select value={dim} onChange={(e) => setDim(e.target.value)}>
            {DIMENSIONS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
        </label>
      </div>
      <div className="cards">
        <Card title="Top 10 by applications" note={dimension.label}>
          <BarList items={top('apps')} detail={(i) => pct(i.value, stats.apps)} />
        </Card>
        <Card title="Top 10 by disbursed amount" note="USD equivalent">
          <BarList items={top('disbursedUsd')} format={usd} detail={(i) => pct(i.value, stats.disbursedUsd)} />
        </Card>
        <Card wide title={`${dimension.label} performance`} note="Click a column heading to sort">
          <StatsTable key={dim} rows={rows} nameLabel={dimension.label} order={dimension.order} filename={`by-${dim}.csv`} />
        </Card>
      </div>
    </>
  )
}
