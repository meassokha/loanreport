import { parseLoanReport } from './loanReport.js'

self.onmessage = async ({ data: file }) => {
  try {
    const result = await parseLoanReport(file, (rows) => self.postMessage({ type: 'progress', rows }))
    self.postMessage({ type: 'done', ...result })
  } catch (error) {
    self.postMessage({ type: 'error', message: error.message || String(error) })
  }
}
