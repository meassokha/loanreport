// Month-by-month projection from historical monthly stats.
import { buildWorkbook, downloadBlob } from './xlsxWrite.js'

export const SCENARIOS = [
  { id: 'base', label: 'Base', color: 'var(--series-1)' },
  { id: 'up', label: 'Optimistic', color: 'var(--series-3)' },
  { id: 'down', label: 'Pessimistic', color: 'var(--series-2)' },
]

// One field per input the user can change; `unit` drives the label and step.
export const FIELDS = [
  { id: 'growth', label: 'Monthly application growth', unit: '%', step: 0.5, hint: 'Change in applications each month' },
  { id: 'salaried', label: 'Self-declared as salary earner', unit: '% of applications', step: 0.5, hint: 'Employee, worker, government officer, professor or management staff' },
  // manual: the reports hold no history for it, so the user types it in.
  { id: 'valida', label: 'Found in Valida', unit: '% of self-declared salary earners', step: 0.5, hint: 'Not in the reports, enter your own figure', manual: true },
  { id: 'approval', label: 'Approval rate', unit: '%', step: 0.1, hint: 'Applications approved and disbursed' },
  { id: 'avgLoan', label: 'Average disbursed amount', unit: 'USD', step: 10, hint: 'Per approved loan' },
  { id: 'payoff', label: 'Open loans paid off per month', unit: '%', step: 0.5, hint: 'Share of the open portfolio that closes' },
  { id: 'fee', label: 'Fee revenue', unit: '% of disbursed', step: 0.05, hint: 'Upfront + disbursement + processing fees, no interest' },
]

const sum = (rows, key) => rows.reduce((n, r) => n + (r[key] || 0), 0)
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const round = (v, digits = 2) => Math.round(v * 10 ** digits) / 10 ** digits

export const addMonths = (key, n) => {
  const [y, m] = key.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

// Slope of ln(applications) over the months, as a monthly growth percentage.
function trend(history) {
  const pts = history.filter((m) => m.apps > 0)
  if (pts.length < 3) return 0
  const n = pts.length
  const xs = pts.map((_, i) => i)
  const ys = pts.map((m) => Math.log(m.apps))
  const mx = sum(xs.map((x) => ({ v: x })), 'v') / n
  const my = sum(ys.map((y) => ({ v: y })), 'v') / n
  let num = 0
  let den = 0
  for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2 }
  return clamp((Math.exp(num / den) - 1) * 100, -20, 20)
}

// What the history says: the starting point for every scenario.
export function deriveDefaults(history, window) {
  const recent = history.slice(-window)
  const apps = sum(recent, 'apps')
  const disbursed = sum(recent, 'disbursed')
  const disbursedUsd = sum(recent, 'disbursedUsd')
  // Summaries exported before salary earners were counted have none, so those months are skipped.
  const counted = (rows) => rows.filter((m) => m.salaried > 0)
  const withSalary = counted(recent).length ? counted(recent) : counted(history)
  const withSalaryApps = sum(withSalary, 'apps')
  // Closed loans per loan-month of exposure: cumulative loans disbursed at the end of each month.
  let cumulative = 0
  let exposure = 0
  for (const m of history) { cumulative += m.disbursed; exposure += cumulative }
  const base = {
    growth: round(trend(history), 1),
    salaried: withSalaryApps ? round((sum(withSalary, 'salaried') / withSalaryApps) * 100, 2) : 0,
    valida: '',
    approval: apps ? round((disbursed / apps) * 100, 2) : 0,
    avgLoan: disbursed ? round(disbursedUsd / disbursed, 0) : 0,
    payoff: exposure ? round(clamp((sum(history, 'closed') / exposure) * 100, 0, 50), 1) : 0,
    fee: disbursedUsd ? round((sum(recent, 'revenueUsd') / disbursedUsd) * 100, 2) : 0,
  }
  return {
    startApps: recent.length ? apps / recent.length : 0,
    openLoans: sum(history, 'active'),
    scenarios: {
      base,
      up: { ...base, growth: round(base.growth + 2, 1), approval: round(Math.min(100, base.approval * 1.15), 2) },
      down: { ...base, growth: round(base.growth - 2, 1), approval: round(base.approval * 0.85, 2) },
    },
  }
}

export function project(input, { startApps, openLoans, lastMonth, horizon }) {
  const rows = []
  let open = openLoans
  for (let t = 1; t <= horizon; t++) {
    const apps = startApps * (1 + input.growth / 100) ** t
    const approved = (apps * input.approval) / 100
    const disbursedUsd = approved * input.avgLoan
    const paidOff = (open * input.payoff) / 100
    open = open - paidOff + approved
    rows.push({ key: addMonths(lastMonth, t), apps, salaried: (apps * input.salaried) / 100, valida: (apps * input.salaried * input.valida) / 10000, approved, disbursedUsd, paidOff, open, revenueUsd: (disbursedUsd * input.fee) / 100 })
  }
  return rows
}

export const totals = (rows) => ({
  apps: sum(rows, 'apps'), salaried: sum(rows, 'salaried'), valida: sum(rows, 'valida'), approved: sum(rows, 'approved'), disbursedUsd: sum(rows, 'disbursedUsd'),
  revenueUsd: sum(rows, 'revenueUsd'), open: rows.length ? rows[rows.length - 1].open : 0,
})

export function exportProjection({ inputs, runs, history, context }) {
  const head = (cells) => cells.map((v) => ({ v, s: 'head' }))
  const n = (v, s = 'int') => ({ v: round(v, 2), s })
  const assumptions = [
    [{ v: 'Loan Application Projection', s: 'title' }],
    ['Generated', new Date().toISOString()],
    ['History', context.history],
    ['Months projected', context.horizon],
    ['Baseline window (months)', context.window],
    ['Starting applications per month', n(context.startApps)],
    ['Open loans at start', n(context.openLoans)],
    [],
    head(['Input', ...SCENARIOS.map((s) => s.label)]),
    ...FIELDS.map((f) => [`${f.label} (${f.unit})`, ...SCENARIOS.map((s) => n(inputs[s.id][f.id], 'text'))]),
    [],
    head(['Total over projection', ...SCENARIOS.map((s) => s.label)]),
    ...[['Applications', 'apps', 'int'], ['Self-declared salary earners', 'salaried', 'int'], ['Found in Valida', 'valida', 'int'], ['Approved loans', 'approved', 'int'], ['Disbursed USD', 'disbursedUsd', 'usd'], ['Fee revenue USD', 'revenueUsd', 'usd'], ['Open loans at end', 'open', 'int']]
      .map(([label, key, style]) => [label, ...SCENARIOS.map((s) => n(totals(runs[s.id])[key], style))]),
  ]
  const monthHead = head(['Month', 'Applications', 'Self-declared salary earners', 'Found in Valida', 'Approved loans', 'Disbursed USD', 'Fee revenue USD', 'Paid off', 'Open loans'])
  const sheet = (id) => [monthHead, ...runs[id].map((r) => [r.key, n(r.apps), n(r.salaried), n(r.valida), n(r.approved), n(r.disbursedUsd, 'usd'), n(r.revenueUsd, 'usd'), n(r.paidOff), n(r.open)])]
  const past = [head(['Month', 'Applications', 'Self-declared salary earners', 'Approved loans', 'Disbursed USD', 'Fee revenue USD', 'Active', 'Paid off', 'Rejected']),
    ...history.map((m) => [m.key, n(m.apps), n(m.salaried), n(m.disbursed), n(m.disbursedUsd, 'usd'), n(m.revenueUsd, 'usd'), n(m.active), n(m.closed), n(m.rejected)])]
  const widths = [28, 28, 18, 16, 16, 16, 16, 14, 14]
  const blob = buildWorkbook([
    { name: 'Assumptions', rows: assumptions, widths: [40, 16, 16, 16] },
    ...SCENARIOS.map((s) => ({ name: s.label, rows: sheet(s.id), widths, freeze: true })),
    { name: 'History', rows: past, widths, freeze: true },
  ])
  downloadBlob('loan-projection.xlsx', blob)
}
