// Summary workbook: what the dashboard exports, and what it reads back in place of raw listings.
import { DIMENSIONS, approvalRate, breakdown, isoDay, summarize, timeline } from './analyze.js'
import { buildWorkbook, downloadBlob } from './xlsxWrite.js'

// [column header, stats key, style]. Import finds columns by header, so order is free.
export const STAT_COLUMNS = [
  ['Applications', 'apps', 'int'], ['Passed app decision', 'passed', 'int'], ['Approved', 'disbursed', 'int'],
  ['Active', 'active', 'int'], ['Paid off', 'closed', 'int'], ['Rejected', 'rejected', 'int'],
  ['Passed but rejected', 'passedRejected', 'int'], ['Requested USD', 'requestedUsd', 'usd'],
  ['Disbursed USD', 'disbursedUsd', 'usd'], ['Upfront fee USD', 'upfrontUsd', 'usd'],
  ['Disbursement fee USD', 'disburseUsd', 'usd'], ['Processing fee USD', 'processingUsd', 'usd'],
  ['Fee revenue USD', 'revenueUsd', 'usd'], ['Self-declared salary earners', 'salaried', 'int'],
]
const GROUP_IDS = ['term', 'cbc', 'occupation', 'whitelist', 'industry', 'province', 'segment', 'amount', 'currency', 'channel', 'custStatus']

const head = (cells) => cells.map((v) => ({ v, s: 'head' }))
const statCells = (s) => [
  ...STAT_COLUMNS.map(([, key, style]) => ({ v: Math.round(s[key] * 100) / 100, s: style })),
  { v: approvalRate(s) / 100, s: 'pct' },
]
const STAT_HEAD = [...STAT_COLUMNS.map(([h]) => h), 'Approval rate']

export function exportSummary(records, rate, filters) {
  const s = summarize(records, rate)
  const period = s.min == null ? '' : `${isoDay(s.min)} to ${isoDay(s.max)}`
  const applied = Object.entries(filters).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('; ') || 'None'
  const kpi = (label, v, style = 'int') => [label, { v, s: style }]

  const summary = [
    [{ v: 'Loan Application Summary', s: 'title' }],
    ['Period', period],
    ['Generated', new Date().toISOString()],
    ['Exchange rate (KHR per USD)', rate],
    ['Filters applied', applied],
    [],
    head(['Measure', 'Value']),
    kpi('Applications', s.apps), kpi('Self-declared salary earner applications', s.salaried), kpi('Unique customers', s.customers), kpi('Passed app decision', s.passed),
    kpi('Approved & disbursed', s.disbursed), kpi('Active (open)', s.active), kpi('Paid off (closed)', s.closed),
    kpi('Rejected', s.rejected), kpi('Passed app decision but rejected', s.passedRejected),
    kpi('Approval rate', approvalRate(s) / 100, 'pct'), kpi('Requested USD', Math.round(s.requestedUsd), 'usd'),
    kpi('Disbursed USD', Math.round(s.disbursedUsd), 'usd'), kpi('Upfront fee USD', Math.round(s.upfrontUsd), 'usd'),
    kpi('Disbursement fee USD', Math.round(s.disburseUsd), 'usd'), kpi('Processing fee USD', Math.round(s.processingUsd), 'usd'),
    kpi('Fee revenue USD (no interest)', Math.round(s.revenueUsd), 'usd'),
  ]

  const monthly = [head(['Month', ...STAT_HEAD]), ...timeline(records, 'month', rate).map((m) => [m.key, ...statCells(m)])]

  const groups = [head(['Dimension', 'Group', ...STAT_HEAD])]
  for (const id of GROUP_IDS) {
    const d = DIMENSIONS.find((x) => x.id === id)
    for (const g of breakdown(records, d, rate)) groups.push([d.label, g.name, ...statCells(g)])
  }

  const reasons = new Map()
  for (const r of records) {
    if (r.outcome !== 'rejected') continue
    const stage = r.appStatus === 'APPROVED' ? 'Passed app decision' : 'Failed app decision'
    const key = `${stage}\n${r.reason || 'Not recorded'}`
    reasons.set(key, (reasons.get(key) || 0) + 1)
  }
  const reasonRows = [...reasons].sort((a, b) => b[1] - a[1]).map(([k, n]) => [...k.split('\n').reverse(), { v: n, s: 'int' }])

  const blob = buildWorkbook([
    { name: 'Summary', rows: summary, widths: [34, 30] },
    { name: 'Monthly', rows: monthly, widths: [11, ...STAT_HEAD.map(() => 16)], freeze: true },
    { name: 'Breakdown', rows: groups, widths: [26, 30, ...STAT_HEAD.map(() => 16)], freeze: true },
    { name: 'Rejection reasons', rows: [head(['Reason', 'Stage', 'Applications']), ...reasonRows], widths: [40, 24, 14], freeze: true },
  ])
  downloadBlob(`loan-summary-${(period.slice(0, 10) || 'all')}${period ? `_to_${period.slice(-10)}` : ''}.xlsx`, blob)
}

const num = (v) => Number(String(v ?? '').replace(/,/g, '')) || 0

// Reads one table row back into stats, matching columns by header.
export function statsFromRow(headers, row) {
  const s = {}
  for (const [header, key] of STAT_COLUMNS) {
    let i = headers.indexOf(header.toLowerCase())
    // Earlier exports called this column "Salary earners".
    if (i < 0 && key === 'salaried') i = headers.indexOf('salary earners')
    s[key] = i >= 0 ? num(row[i]) : 0
  }
  return s
}
