import { readXlsxRows } from './xlsx.js'
import { statsFromRow } from './summaryReport.js'

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 }

// Report times have no zone, so they are stored and read back as UTC.
export function parseDate(v) {
  if (!v) return null
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]m)?)?/i.exec(v)
  if (m) {
    let hour = Number(m[4] || 0)
    if (m[7]) hour = (hour % 12) + (m[7].toLowerCase() === 'pm' ? 12 : 0)
    return Date.UTC(Number(m[3]), MONTHS[m[2].toLowerCase()], Number(m[1]), hour, Number(m[5] || 0), Number(m[6] || 0))
  }
  const serial = Number(v)
  if (serial > 20000 && serial < 80000) return Math.round((serial - 25569) * 86400000)
  return null
}

const BLANK = new Set(['', '-', '~', 'NA', 'N/A'])
const text = (v) => {
  const s = (v ?? '').replace(/\s+/g, ' ').trim()
  return BLANK.has(s) ? '' : s
}
const num = (v) => {
  const n = Number(String(v ?? '').replace(/,/g, ''))
  return Number.isFinite(n) ? n : 0
}

// "5. Collars (white & Blue)" and "5. Collars (White & Blue)" are the same segment.
const segmentName = (v) =>
  text(v).replace(/^\d+\.\s*/, '').replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace('Coperate', 'Corporate')

export function reasonCategory(raw) {
  const s = text(raw)
  if (!s) return 'No reason recorded'
  if (/due to dscr/i.test(s)) return 'Rejected due to DSCR'
  if (/less than min loan limit/i.test(s)) return 'Eligible amount below minimum loan limit'
  if (/^dscr\s*:/i.test(s)) return 'Score details only (no reason text)'
  if (/^SE\d+\s*-/.test(s)) return s.replace(/\d+\+? days/g, 'N days')
  if (/^B2B/i.test(s)) {
    const message = s.replace(/^B2B\w*\s+(\d+\s+)?/i, '').replace(/\s*\[[^\]]*\]/g, '').replace(/position\s*\d+/i, 'position')
    return `CBC data error: ${message}`
  }
  if (/^[\d.]+$/.test(s)) return 'Numeric code only'
  return s
}

export function cbcScore(raw) {
  const s = text(raw)
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null
}

export function cbcGroup(raw) {
  const s = text(raw)
  if (!s) return 'No CBC score'
  if (/^SE\d+$/i.test(s)) return s.toUpperCase()
  if (/^B2B/i.test(s)) return 'CBC data error'
  const n = cbcScore(s)
  if (n == null) return 'Other'
  if (n <= 100) return 'Score 100 or less'
  if (n < 400) return 'Score 101–399'
  if (n >= 1000) return 'Score 1000+'
  const low = Math.floor(n / 100) * 100
  return `Score ${low}–${low + 99}`
}

// Loan_Status decides the result. App_Status APPROVED only means the application passed the app decision.
// Pending, pending disbursement and any other status are left out of the analysis.
export function outcomeOf(loanStatus) {
  const s = text(loanStatus).toUpperCase()
  if (s.startsWith('OPEN')) return 'active'
  if (s.startsWith('CLOSE')) return 'closed'
  if (s.startsWith('REJECT')) return 'rejected'
  return 'excluded'
}

const OCCUPATIONS = {
  EMP: 'Employee', WORKER: 'Worker', SELFEMP: 'Self-employed', OTHER: 'Other', FARMER: 'Farmer',
  GOV_OFF: 'Government officer', STUDENT: 'Student', HOUSE_WIFE: 'Housewife', PROFESSOR: 'Professor',
  UNEMP: 'Unemployed', EMPR: 'Employer', MONK: 'Monk', JEWELLER: 'Jeweller', MONEY: 'Money business',
  PAWNSHP: 'Pawnshop', TVLAGENT: 'Travel agent', CASINO: 'Casino', BROKER: 'Broker', PEP: 'Politically exposed person',
  MNGM_STAFF: 'Management staff',
}
const occupationName = (v) => {
  const code = text(v).replace(/^OCC_/, '')
  return OCCUPATIONS[code] ?? code
}

const COLUMNS = {
  id: 'app_id', appStatus: 'app_status', loanStatus: 'loan_status', channel: 'app_channel',
  account: 'loan_account', branch: 'branch', loanId: 'loan_id', cif: 'cif', name: 'cust_name',
  phone: 'phone_number', segment: 'customer_segment', cbc: 'cbc_score', officer: 'loan_officer_id',
  product: 'product_description', loanType: 'loan_type', applied: 'applied_date', disbursedOn: 'disb_date',
  maturity: 'maturity_date', currency: 'currency', requested: 'requested_amount', disbursed: 'amount_disbursed',
  cycle: 'loan_cycle', term: 'loan_term', rate: 'int_rate', upfrontFee: 'upfront_fee',
  disburseFee: 'disburse_fee', processingFee: 'processing_fee', agent: 'wcx_name', province: 'province',
  whitelist: 'whitelist_program', industry: 'industry',
  employer: 'company_name', occupation: 'occupation', income: 'monthly_income', reason: 'rejected_reason',
  custStatus: 'cust_status',
}

const normalize = (h) => (h ?? '').replace(/\s+/g, ' ').trim().toLowerCase()

function toRecord(row, at) {
  const get = (k) => (at[k] === undefined ? undefined : row[at[k]])
  const appStatus = text(get('appStatus')).toUpperCase()
  const loanStatus = text(get('loanStatus')).toUpperCase()
  const account = text(get('account'))
  return {
    id: text(get('id')) || text(get('loanId')),
    loanId: text(get('loanId')),
    appStatus,
    loanStatus,
    outcome: outcomeOf(loanStatus),
    channel: text(get('channel')),
    account,
    branch: text(get('branch')),
    cif: text(get('cif')),
    name: text(get('name')),
    phone: text(get('phone')),
    segment: segmentName(get('segment')),
    cbc: cbcGroup(get('cbc')),
    cbcScore: cbcScore(get('cbc')),
    officer: text(get('officer')),
    product: text(get('product')),
    loanType: text(get('loanType')),
    applied: parseDate(get('applied')),
    disbursedOn: parseDate(get('disbursedOn')),
    maturity: parseDate(get('maturity')),
    currency: text(get('currency')).toUpperCase(),
    requested: num(get('requested')),
    disbursed: num(get('disbursed')),
    cycle: text(get('cycle')),
    term: text(get('term')),
    rate: text(get('rate')),
    upfrontFee: num(get('upfrontFee')),
    disburseFee: num(get('disburseFee')),
    processingFee: num(get('processingFee')),
    whitelist: text(get('whitelist')) || 'Not recorded',
    industry: text(get('industry')) || 'Not recorded',
    agent: text(get('agent')),
    province: text(get('province')),
    employer: text(get('employer')),
    occupation: occupationName(get('occupation')),
    income: num(get('income')),
    reason: reasonCategory(get('reason')),
    reasonRaw: text(get('reason')),
    custStatus: text(get('custStatus')),
  }
}

export async function parseLoanReport(file, onProgress) {
  const records = []
  const summary = { months: [], groups: [] }
  const meta = { period: '', generated: '', generatedAt: 0 }
  let at = null
  let sheet = ''
  let mode = null
  let headers = []
  await readXlsxRows(file, (row, name) => {
    if (name !== sheet) { sheet = name; at = null; mode = null }
    if (!mode) {
      headers = Array.from(row, normalize)
      if (headers.includes('app_status') && headers.includes('loan_status')) {
        mode = 'raw'
        at = {}
        // First match wins: Province appears twice (living address, then working address).
        for (const [key, header] of Object.entries(COLUMNS)) {
          const i = headers.indexOf(header)
          if (i >= 0) at[key] = i
        }
        return
      }
      // Tables exported by the dashboard's own summary workbook.
      if (headers[0] === 'month' && headers.includes('applications')) { mode = 'monthly'; return }
      if (headers[0] === 'dimension' && headers[1] === 'group') { mode = 'groups'; return }
      const key = headers[0]
      if (key === 'period') meta.period = text(row[1])
      if (key === 'generated') { meta.generated = text(row[1]); meta.generatedAt = Date.parse(meta.generated) || 0 }
      for (const cell of row) {
        if (!cell) continue
        if (/^from\s*:/i.test(cell)) meta.period = cell.trim()
        const g = /generated by\s*:.*?\bon\s+(.+)$/i.exec(cell)
        if (g) { meta.generated = g[1].trim(); meta.generatedAt = parseDate(meta.generated) ?? 0 }
      }
      return
    }
    if (mode === 'monthly') {
      if (/^\d{4}-\d{2}$/.test(text(row[0]))) summary.months.push({ key: text(row[0]), ...statsFromRow(headers, row) })
      return
    }
    if (mode === 'groups') {
      if (row[0] && row[1]) summary.groups.push({ dimension: text(row[0]), group: text(row[1]), ...statsFromRow(headers, row) })
      return
    }
    if (!row[at.appStatus] && !row[at.loanStatus]) return
    records.push(toRecord(row, at))
    if (records.length % 5000 === 0) onProgress?.(records.length)
  })
  if (!records.length && summary.months.length) return { kind: 'summary', records, summary, meta }
  if (!records.length) throw new Error('Not a recognised report. Expected an "LMS Loan Application DWH" export, or a summary workbook exported from this dashboard.')
  return { kind: 'raw', records, meta }
}
