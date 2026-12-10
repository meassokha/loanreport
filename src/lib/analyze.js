export const OUTCOMES = [
  { key: 'active', label: 'Active (open)', color: 'var(--series-1)' },
  { key: 'closed', label: 'Paid off (closed)', color: 'var(--series-3)' },
  { key: 'rejected', label: 'Rejected', color: 'var(--series-2)' },
]
export const outcomeLabel = Object.fromEntries(OUTCOMES.map((o) => [o.key, o.label]))

export const FEES = [
  { key: 'upfrontUsd', field: 'upfrontFee', label: 'Upfront fee', color: 'var(--series-1)' },
  { key: 'disburseUsd', field: 'disburseFee', label: 'Disbursement fee', color: 'var(--series-3)' },
  { key: 'processingUsd', field: 'processingFee', label: 'Processing fee', color: 'var(--series-2)' },
]

export const isDisbursed = (r) => r.outcome === 'active' || r.outcome === 'closed'
export const passedDecision = (r) => r.appStatus === 'APPROVED'
// The export has no salaried flag, so it is read from the occupation.
export const SALARIED_OCCUPATIONS = ['Employee', 'Worker', 'Government officer', 'Professor', 'Management staff']
const salaried = new Set(SALARIED_OCCUPATIONS)

const int = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
export const fmt = (n) => int.format(n)
export const short = (n) => (Math.abs(n) < 10000 ? int.format(n) : compact.format(n))
export const usd = (n) => `$${short(n)}`
export const pct = (part, whole, digits = 1) => (whole ? `${((part / whole) * 100).toFixed(digits)}%` : '–')

export const toUsd = (r, amount, rate) => (r.currency === 'KHR' ? amount / rate : amount)

export const isoDay = (ms) => (ms == null ? '' : new Date(ms).toISOString().slice(0, 10))
export const dateTime = (ms) => (ms == null ? '' : new Date(ms).toISOString().slice(0, 16).replace('T', ' '))

// Overlapping exports repeat applications; the most recently generated file wins,
// so an application that moved from pending to open takes its newer status.
export function mergeFiles(files) {
  const active = files.filter((f) => f.active).sort((a, b) => a.meta.generatedAt - b.meta.generatedAt)
  const byId = new Map()
  let total = 0
  for (const file of active) {
    for (const r of file.records) { byId.set(r.id, r); total++ }
  }
  const unique = [...byId.values()]
  const records = analysable(unique)
  return { records, duplicates: total - unique.length, excluded: unique.length - records.length }
}

export const analysable = (records) => records.filter((r) => r.outcome !== 'excluded')

export const EMPTY_FILTERS = { from: '', to: '', currency: '', channel: '', whitelist: '', industry: '', segment: '', province: '', occupation: '', outcome: '' }
const EXACT = Object.keys(EMPTY_FILTERS).filter((k) => k !== 'from' && k !== 'to')

// "approved" is not a status of its own: it covers every disbursed loan, open or closed.
const matches = (r, key, wanted) => (key === 'outcome' && wanted === 'approved' ? isDisbursed(r) : r[key] === wanted)

export function applyFilters(records, filters) {
  const from = filters.from ? Date.parse(`${filters.from}T00:00:00Z`) : null
  const to = filters.to ? Date.parse(`${filters.to}T00:00:00Z`) + 86400000 : null
  const exact = EXACT.filter((k) => filters[k])
  if (from == null && to == null && !exact.length) return records
  return records.filter((r) => {
    if (from != null && !(r.applied >= from)) return false
    if (to != null && !(r.applied < to)) return false
    return exact.every((k) => matches(r, k, filters[k]))
  })
}

const emptyStats = () => ({
  apps: 0, salaried: 0, active: 0, closed: 0, rejected: 0, disbursed: 0, passed: 0, passedRejected: 0,
  requestedUsd: 0, disbursedUsd: 0, upfrontUsd: 0, disburseUsd: 0, processingUsd: 0, revenueUsd: 0,
})

function add(s, r, rate) {
  s.apps++
  if (salaried.has(r.occupation)) s.salaried++
  s[r.outcome]++
  s.requestedUsd += toUsd(r, r.requested, rate)
  if (passedDecision(r)) {
    s.passed++
    if (r.outcome === 'rejected') s.passedRejected++
  }
  if (!isDisbursed(r)) return
  s.disbursed++
  s.disbursedUsd += toUsd(r, r.disbursed, rate)
  // Revenue is fees only; interest is not counted.
  for (const fee of FEES) {
    const amount = toUsd(r, r[fee.field], rate)
    s[fee.key] += amount
    s.revenueUsd += amount
  }
}

export const approvalRate = (s) => (s.apps ? (s.disbursed / s.apps) * 100 : 0)

export function summarize(records, rate) {
  const s = emptyStats()
  const customers = new Map()
  let min = Infinity
  let max = -Infinity
  for (const r of records) {
    add(s, r, rate)
    if (r.cif) customers.set(r.cif, (customers.get(r.cif) || 0) + 1)
    if (r.applied != null) {
      if (r.applied < min) min = r.applied
      if (r.applied > max) max = r.applied
    }
  }
  const repeat = [['1 application', 1, 1], ['2', 2, 2], ['3–5', 3, 5], ['6–10', 6, 10], ['More than 10', 11, Infinity]]
    .map(([label, low, high]) => ({ label, value: 0, low, high }))
  for (const n of customers.values()) repeat.find((b) => n >= b.low && n <= b.high).value++
  return { ...s, customers: customers.size, repeat, min: s.apps && min !== Infinity ? min : null, max: max === -Infinity ? null : max }
}

export function groupBy(records, keyOf, rate) {
  const groups = new Map()
  for (const r of records) {
    const key = keyOf(r)
    if (key == null) continue
    let g = groups.get(key)
    if (!g) groups.set(key, (g = { key, ...emptyStats() }))
    add(g, r, rate)
  }
  return [...groups.values()]
}

export const periodKey = {
  day: (r) => (r.applied == null ? null : isoDay(r.applied)),
  week: (r) => {
    if (r.applied == null) return null
    const day = Math.floor(r.applied / 86400000)
    return isoDay((day - ((day + 3) % 7)) * 86400000)
  },
  month: (r) => (r.applied == null ? null : isoDay(r.applied).slice(0, 7)),
}

export const timeline = (records, unit, rate) =>
  groupBy(records, periodKey[unit], rate).sort((a, b) => a.key.localeCompare(b.key))

const band = (value, edges, prefix = '') => {
  if (!value) return 'Not recorded'
  let low = 0
  for (const edge of edges) {
    if (value <= edge) return `${prefix}${fmt(low)}–${fmt(edge)}`
    low = edge
  }
  return `Over ${prefix}${fmt(low)}`
}
const AMOUNT_EDGES = [50, 100, 200, 500, 1000, 2000, 5000]
const bandOrder = (label) => (label === 'Not recorded' ? Infinity : label.startsWith('Over') ? 1e12 : Number(label.replace(/[$,]/g, '').split('–')[0]))

// Score bands from low to high, then CBC exclusion codes, then everything without a score.
const cbcOrder = (label) => {
  const number = Number(/\d+/.exec(label)?.[0] ?? 0)
  if (label.startsWith('Score')) return label.includes('or less') ? 0 : number
  if (label.startsWith('SE')) return 10000 + number
  return label === 'No CBC score' ? 30000 : 20000
}

export const DIMENSIONS = [
  { id: 'term', label: 'Loan term (months)', of: (r) => r.term, order: (k) => Number(k) || 1e9, name: (k) => (k === 'Not recorded' ? k : `${k} month${k === '1' ? '' : 's'}`) },
  { id: 'cbc', label: 'CBC score', of: (r) => r.cbc, order: cbcOrder, unknown: (k) => !/^(Score|SE)/.test(k) },
  { id: 'occupation', label: 'Occupation', of: (r) => r.occupation },
  { id: 'whitelist', label: 'Whitelist program', of: (r) => r.whitelist },
  { id: 'industry', label: 'Industry', of: (r) => r.industry },
  { id: 'province', label: 'Province', of: (r) => r.province },
  { id: 'segment', label: 'Customer segment', of: (r) => r.segment },
  { id: 'amount', label: 'Requested amount (USD)', of: (r, rate) => band(toUsd(r, r.requested, rate), AMOUNT_EDGES, '$'), order: bandOrder },
  { id: 'currency', label: 'Currency', of: (r) => r.currency },
  { id: 'channel', label: 'Application channel', of: (r) => r.channel },
  { id: 'branch', label: 'Booking branch', of: (r) => r.branch },
  { id: 'employer', label: 'Employer', of: (r) => r.employer },
  { id: 'officer', label: 'Loan officer', of: (r) => r.officer },
  { id: 'agent', label: 'Wing agent (WCX)', of: (r) => r.agent },
  { id: 'product', label: 'Product', of: (r) => r.product },
  { id: 'custStatus', label: 'Customer status', of: (r) => ({ N: 'New', E: 'Existing' })[r.custStatus] ?? r.custStatus },
]
export const dimensionById = (id) => DIMENSIONS.find((d) => d.id === id)

// Groups come back in the dimension's natural order, or by volume when it has none.
export function breakdown(records, dimension, rate) {
  const rows = groupBy(records, (r) => dimension.of(r, rate) || 'Not recorded', rate)
  for (const g of rows) g.name = dimension.name?.(g.key) ?? g.key
  return rows.sort((a, b) => (dimension.order ? dimension.order(a.key) - dimension.order(b.key) : b.apps - a.apps))
}

export const isUnknown = (dimension, key) => dimension.unknown?.(key) ?? key === 'Not recorded'

export function median(values) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

export function distinct(records, key) {
  const set = new Set()
  for (const r of records) if (r[key]) set.add(r[key])
  return [...set].sort()
}

const CSV_COLUMNS = [
  ['App_Id', (r) => r.id], ['Applied', (r) => dateTime(r.applied)], ['Customer', (r) => r.name], ['CIF', (r) => r.cif],
  ['Phone', (r) => r.phone], ['App_Status', (r) => r.appStatus], ['Loan_Status', (r) => r.loanStatus],
  ['Outcome', (r) => outcomeLabel[r.outcome]], ['Currency', (r) => r.currency], ['Requested', (r) => r.requested],
  ['Disbursed', (r) => r.disbursed], ['Upfront_Fee', (r) => r.upfrontFee], ['Disburse_Fee', (r) => r.disburseFee],
  ['Processing_Fee', (r) => r.processingFee], ['Term', (r) => r.term], ['Whitelist_Program', (r) => r.whitelist],
  ['Industry', (r) => r.industry], ['Segment', (r) => r.segment],
  ['Occupation', (r) => r.occupation], ['Province', (r) => r.province], ['Employer', (r) => r.employer],
  ['Monthly_Income', (r) => r.income], ['CBC', (r) => r.cbc], ['Reason', (r) => r.reasonRaw],
]

function csvCell(v) {
  let s = String(v ?? '')
  // Stop spreadsheet apps from running report text as a formula.
  if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = `'${s}`
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function downloadCsv(filename, header, rows) {
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(','))
  const url = URL.createObjectURL(new Blob(['﻿', lines.join('\r\n')], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const downloadListing = (records) =>
  downloadCsv('loan-listing.csv', CSV_COLUMNS.map(([h]) => h), records.map((r) => CSV_COLUMNS.map(([, get]) => get(r))))

const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const periodLabel = (key) => {
  const [y, m, d] = key.split('-')
  return d ? `${Number(d)} ${MONTH[m - 1]}` : `${MONTH[m - 1]} ${y}`
}
