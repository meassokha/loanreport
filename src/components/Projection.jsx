import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { BadgeCheck, Banknote, Briefcase, Download, Landmark, Receipt, RotateCcw, Users } from 'lucide-react'
import { breakdown, dimensionById, fmt, periodLabel, usd } from '../lib/analyze.js'
import { FIELDS, SCENARIOS, deriveDefaults, exportProjection, project, totals } from '../lib/projection.js'
import { stagger } from '../lib/motion.js'
import { Card, Chart, Legend, Segmented } from './charts.jsx'
import { Button, Kpi } from './Widgets.jsx'

const money = (v) => usd(Math.round(v))
const METRICS = {
  apps: { label: 'Applications', past: 'apps', future: 'apps', format: fmt },
  approved: { label: 'Approved loans', past: 'disbursed', future: 'approved', format: fmt },
  disbursedUsd: { label: 'Disbursed', past: 'disbursedUsd', future: 'disbursedUsd', format: money },
  revenueUsd: { label: 'Fee revenue', past: 'revenueUsd', future: 'revenueUsd', format: money },
  open: { label: 'Open loans', past: null, future: 'open', format: fmt },
}
const WHATIF = ['cbc', 'term', 'occupation']

function NumberInput({ value, step, onChange, label, placeholder }) {
  return <input className="cell-input" type="number" step={step} value={value} placeholder={placeholder} aria-label={label} onChange={(e) => onChange(e.target.value)} />
}

function WhatIf({ records, rate, onUse }) {
  const [dim, setDim] = useState('cbc')
  const [edits, setEdits] = useState({})
  const dimension = dimensionById(dim)
  const groups = useMemo(() => breakdown(records, dimension, rate).filter((g) => g.apps > 0).sort((a, b) => b.apps - a.apps), [records, dimension, rate])
  const total = groups.reduce((n, g) => n + g.apps, 0)
  const histRate = (g) => (g.apps ? (g.disbursed / g.apps) * 100 : 0)
  const rateOf = (g) => {
    const v = edits[dim]?.[g.key]
    return v == null || v === '' ? histRate(g) : Number(v) || 0
  }
  const blended = total ? groups.reduce((n, g) => n + (g.apps * rateOf(g)) / total, 0) : 0
  const original = total ? groups.reduce((n, g) => n + g.disbursed, 0) / total * 100 : 0
  const changed = groups.some((g) => edits[dim]?.[g.key] != null && edits[dim][g.key] !== '')
  const shown = groups.slice(0, 15)

  return (
    <Card wide title="Policy what-if" note="Change the approval rate of a group, such as a CBC band, and see the blended rate. Uses all attached raw listings."
      actions={<Segmented value={dim} onChange={setDim} options={WHATIF.map((id) => [id, { cbc: 'CBC score', term: 'Loan term', occupation: 'Occupation' }[id]])} />}>
      <div className="scroll">
        <table>
          <thead><tr><th>{dimension.label}</th><th className="num">Share of applications</th><th className="num">Historical approval</th><th className="num">Your approval rate (%)</th></tr></thead>
          <tbody>
            {shown.map((g) => (
              <tr key={g.key}>
                <td>{g.name ?? g.key}</td>
                <td className="num">{((g.apps / total) * 100).toFixed(1)}%</td>
                <td className="num">{histRate(g).toFixed(1)}%</td>
                <td className="num">
                  <NumberInput label={`Approval rate for ${g.name ?? g.key}`} step={1} value={edits[dim]?.[g.key] ?? ''}
                    onChange={(v) => setEdits((e) => ({ ...e, [dim]: { ...e[dim], [g.key]: v } }))} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="table-foot">
        <span className="note">{groups.length > shown.length ? `Top ${shown.length} of ${groups.length} groups editable; the rest keep their historical rate. ` : ''}Blended approval rate <b>{blended.toFixed(2)}%</b> (history {original.toFixed(2)}%)</span>
        <Button onClick={() => setEdits({})} disabled={!changed}><RotateCcw size={15} aria-hidden /> Reset</Button>
        <Button variant="primary" onClick={() => onUse(Math.round(blended * 100) / 100)} disabled={!changed}>Use as Base approval rate</Button>
      </div>
    </Card>
  )
}

// history: [{ key: 'YYYY-MM', apps, ..., partial? }]; records: raw rows, when any are attached.
export default function Projection({ history, records, rate }) {
  const [horizon, setHorizon] = useState(12)
  const [months, setMonths] = useState(12)
  const [partialMode, setPartialMode] = useState('skip')
  const [edits, setEdits] = useState({})
  const [metric, setMetric] = useState('disbursedUsd')
  const [view, setView] = useState('base')

  const last = history[history.length - 1]
  const partial = last.partial
  // A month that is only partly covered is either left out or scaled up to a full month.
  const used = useMemo(() => {
    if (!partial) return history
    if (partialMode === 'skip' && history.length > 1) return history.slice(0, -1)
    const factor = partial.of / partial.days
    const scaled = Object.fromEntries(Object.entries(last).map(([k, v]) => [k, typeof v === 'number' ? v * factor : v]))
    return [...history.slice(0, -1), scaled]
  }, [history, last, partial, partialMode])
  const defaults = useMemo(() => deriveDefaults(used, months), [used, months])
  const lastMonth = used[used.length - 1].key
  const inputs = useMemo(() => Object.fromEntries(SCENARIOS.map((s) => [s.id, Object.fromEntries(FIELDS.map((f) => {
    // A typed-in field with nothing entered for a scenario follows the Base figure.
    const own = edits[s.id]?.[f.id]
    const v = f.manual && (own == null || own === '') ? edits.base?.[f.id] : own
    if (v != null && v !== '') return [f.id, Number(v) || 0]
    return [f.id, f.manual ? 0 : defaults.scenarios[s.id][f.id]]
  }))])), [edits, defaults])
  const startApps = Number(edits.startApps) > 0 ? Number(edits.startApps) : defaults.startApps
  const openLoans = Number(edits.openLoans) >= 0 && edits.openLoans != null && edits.openLoans !== '' ? Number(edits.openLoans) : defaults.openLoans
  const context = { startApps, openLoans, lastMonth, horizon, window: months, history: `${history[0].key} to ${last.key}` }
  const runs = useMemo(() => Object.fromEntries(SCENARIOS.map((s) => [s.id, project(inputs[s.id], context)])), [inputs, startApps, openLoans, lastMonth, horizon]) // eslint-disable-line react-hooks/exhaustive-deps
  const sums = Object.fromEntries(SCENARIOS.map((s) => [s.id, totals(runs[s.id])]))

  const setEdit = (scenario, field, value) => setEdits((e) => ({ ...e, [scenario]: { ...e[scenario], [field]: value } }))
  const m = METRICS[metric]
  const chart = useMemo(() => {
    const rows = used.slice(-12).map((h) => ({ key: h.key, label: periodLabel(h.key), history: m.past ? h[m.past] : null }))
    if (m.past && rows.length) for (const s of SCENARIOS) rows[rows.length - 1][s.id] = rows[rows.length - 1].history
    for (let i = 0; i < horizon; i++) {
      const row = { key: runs.base[i].key, label: periodLabel(runs.base[i].key) }
      for (const s of SCENARIOS) row[s.id] = runs[s.id][i][m.future]
      rows.push(row)
    }
    return rows
  }, [used, runs, m, horizon])
  const series = [
    ...(m.past ? [{ key: 'history', label: 'History', color: 'var(--ink-2)' }] : []),
    ...SCENARIOS.map((s) => ({ key: s.id, label: s.label, color: s.color, dashed: true })),
  ]
  const edited = Object.keys(edits).length > 0
  const base = sums.base
  const hasValida = SCENARIOS.some((s) => edits[s.id]?.valida)
  const validaBase = edits.base?.valida
  const shown = runs[view]

  return (
    <>
      <motion.div className="kpis four" initial="hidden" animate="show" variants={stagger}>
        <Kpi label={`Applications · ${horizon} months`} icon={Users} value={base.apps} format={fmt} sub={`Base scenario · ${fmt(defaults.startApps)} a month to start`} />
        <Kpi label="Self-declared salary earners" icon={Briefcase} tone={2} value={base.salaried} format={fmt} sub={`${inputs.base.salaried.toFixed(2)}% of applications`} />
        <Kpi label="Found in Valida" icon={BadgeCheck} tone={3} value={validaBase ? base.valida : 'Not entered'} format={fmt}
          sub={validaBase ? `${inputs.base.valida.toFixed(2)}% of self-declared salary earners` : 'Enter the % under Assumptions'} />
        <Kpi label="Approved loans" icon={Landmark} tone={3} value={base.approved} format={fmt} sub={`${inputs.base.approval.toFixed(2)}% approval`} />
        <Kpi label="Disbursed" icon={Banknote} value={base.disbursedUsd} format={money} sub={`Optimistic ${money(sums.up.disbursedUsd)} · Pessimistic ${money(sums.down.disbursedUsd)}`} />
        <Kpi label="Fee revenue" icon={Receipt} tone={2} value={base.revenueUsd} format={money} sub={`Optimistic ${money(sums.up.revenueUsd)} · Pessimistic ${money(sums.down.revenueUsd)}`} />
      </motion.div>

      <div className="cards">
        <Card wide title="Assumptions" note={`History: ${periodLabel(history[0].key)} to ${periodLabel(last.key)} (${history.length} months). Starting values come from history; change any of them.`}
          actions={<Button onClick={() => setEdits({})} disabled={!edited}><RotateCcw size={15} aria-hidden /> Reset to history</Button>}>
          <div className="assume">
            <label>Months to project
              <select value={horizon} onChange={(e) => setHorizon(Number(e.target.value))}>{[3, 6, 12, 24].map((n) => <option key={n}>{n}</option>)}</select>
            </label>
            <label>Baseline from the last
              <select value={months} onChange={(e) => setMonths(Number(e.target.value))}>{[1, 3, 6, 12].map((n) => <option key={n} value={n}>{n} month{n > 1 ? 's' : ''}</option>)}</select>
            </label>
            <label>Starting applications a month
              <input type="number" min="0" value={edits.startApps ?? Math.round(defaults.startApps)} onChange={(e) => setEdits((x) => ({ ...x, startApps: e.target.value }))} />
            </label>
            <label>Open loans at start
              <input type="number" min="0" value={edits.openLoans ?? Math.round(defaults.openLoans)} onChange={(e) => setEdits((x) => ({ ...x, openLoans: e.target.value }))} />
            </label>
            {partial && (
              <label>{periodLabel(last.key)} covers {partial.days} of {partial.of} days
                <select value={history.length > 1 ? partialMode : 'scale'} disabled={history.length < 2} onChange={(e) => setPartialMode(e.target.value)}>
                  <option value="skip">Leave it out</option>
                  <option value="scale">Scale up to a full month</option>
                </select>
              </label>
            )}
          </div>
          <div className="scroll">
            <table>
              <thead><tr><th>Input</th>{SCENARIOS.map((s) => <th key={s.id} className="num">{s.label}</th>)}</tr></thead>
              <tbody>
                {FIELDS.map((f) => (
                  <tr key={f.id}>
                    <td>{f.label} <small className="note">({f.unit}) · {f.hint}</small></td>
                    {SCENARIOS.map((s) => (
                      <td key={s.id} className="num">
                        <NumberInput label={`${f.label}, ${s.label}`} step={f.step} value={edits[s.id]?.[f.id] ?? defaults.scenarios[s.id][f.id]}
                          placeholder={f.manual ? (s.id !== 'base' && validaBase) || 'Enter %' : undefined} onChange={(v) => setEdit(s.id, f.id, v)} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card wide title="Projection" note="Dashed lines are projected; the grey line is history"
          actions={<Segmented value={metric} onChange={setMetric} options={Object.entries(METRICS).map(([id, x]) => [id, x.label])} />}>
          <Legend items={series} />
          <Chart type="line" data={chart} series={series} height={280} format={m.format} />
        </Card>

        <Card wide title="Scenario comparison" note={`Totals over the next ${horizon} months`}>
          <div className="scroll">
            <table>
              <thead><tr><th>Measure</th>{SCENARIOS.map((s) => <th key={s.id} className="num">{s.label}</th>)}</tr></thead>
              <tbody>
                {[['Applications', 'apps', fmt], ['Self-declared salary earners', 'salaried', fmt], ...(hasValida ? [['Found in Valida', 'valida', fmt]] : []), ['Approved loans', 'approved', fmt], ['Disbursed', 'disbursedUsd', money], ['Fee revenue', 'revenueUsd', money], ['Open loans at end', 'open', fmt]].map(([label, key, f]) => (
                  <tr key={key}><td>{label}</td>{SCENARIOS.map((s) => <td key={s.id} className="num">{f(sums[s.id][key])}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card wide title="Projected months" actions={<Segmented value={view} onChange={setView} options={SCENARIOS.map((s) => [s.id, s.label])} />}>
          <div className="scroll">
            <table>
              <thead><tr><th>Month</th><th className="num">Applications</th><th className="num">Self-declared salary earners</th><th className="num">Found in Valida</th><th className="num">Approved loans</th><th className="num">Disbursed</th><th className="num">Fee revenue</th><th className="num">Paid off</th><th className="num">Open loans</th></tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.key}><td>{periodLabel(r.key)}</td><td className="num">{fmt(r.apps)}</td><td className="num">{fmt(r.salaried)}</td><td className="num">{hasValida ? fmt(r.valida) : '–'}</td><td className="num">{fmt(r.approved)}</td>
                    <td className="num">{money(r.disbursedUsd)}</td><td className="num">{money(r.revenueUsd)}</td><td className="num">{fmt(r.paidOff)}</td><td className="num">{fmt(r.open)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="table-foot">
            <Button onClick={() => exportProjection({ inputs, runs, history: used, context })}><Download size={15} aria-hidden /> Export to Excel</Button>
          </div>
        </Card>

        {records.length > 0 && <WhatIf records={records} rate={rate} onUse={(v) => setEdit('base', 'approval', String(v))} />}
      </div>
    </>
  )
}
