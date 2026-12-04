# Loan Application Dashboard

Analyses "LMS Loan Application DWH" Excel exports. Attach one or more `.xlsx` files (different time frames) in the browser.

```
npm install
npm run dev
```

- Files are parsed locally in a web worker; nothing is uploaded or saved, so reattach after a page reload.
- Applications that appear in more than one file (same `App_Id`) are counted once, taking the most recently generated report.
- The result comes from `Loan_Status`: **Active** (open), **Paid off** (closed) and **Rejected**. Pending, pending disbursement and any other status are left out.
- `App_Status` = APPROVED only means the application passed the app decision.
- The **Outcome** filter option **Approved** covers open and closed loans together.
- **Approval rate** = (open + closed) ÷ analysed applications.
- **Revenue** = upfront fee + disbursement fee + processing fee on open and closed loans. Interest is not counted.
- KHR amounts are converted to USD with the rate shown at the top (default 4000).
- Exports contain customer data. `*.xlsx` and `*.csv` are git-ignored.
