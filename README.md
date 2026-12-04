# Loan Application Dashboard

Analyses "LMS Loan Application DWH" Excel exports. Attach one or more `.xlsx` files (different time frames) in the browser.

```
npm install
npm run dev
```

- Files are parsed locally in a web worker; nothing is uploaded or saved, so reattach after a page reload.
- Applications that appear in more than one file (same `App_Id`) are counted once, taking the most recently generated report.
- Outcomes: **Disbursed** (has a loan account or disbursed amount), **Approved, not disbursed**, **Rejected**, **Pending / other**.
- KHR amounts are converted to USD with the rate shown at the top (default 4000). Monthly income is shown as reported.
- Exports contain customer data. `*.xlsx` and `*.csv` are git-ignored.
